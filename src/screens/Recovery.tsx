import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { AppText, Button, EmptyState, Field, MenuRow, Screen, Section, Status, Surface } from '../components/ui';
import { decryptBackup, encryptBackup, maximumBackupBytes } from '../local/backup';
import { useLedger } from '../local/ledger';
import { manilaDate } from '../local/model';
import { loadRecords, loadRecoveryCopy } from '../local/repository';
import { useTheme } from '../theme/ThemeProvider';
import { space } from '../theme/tokens';

export default function Recovery() {
  const router = useRouter();
  const { flow } = useLocalSearchParams<{ flow?: string }>();
  const { restore } = useLedger();
  const { choose } = useTheme();
  const previous = flow === 'previous';
  const exporting = !previous && flow !== 'restore';
  const savesToFolder = Platform.OS === 'android';
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [selection, setSelection] = useState<{ uri: string; name: string }>();
  const [candidate, setCandidate] = useState<Awaited<ReturnType<typeof decryptBackup>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [restored, setRestored] = useState(false);
  const [exported, setExported] = useState(false);
  const running = useRef(false);
  const active = useRef(false);
  const back = () => router.canGoBack() ? router.back() : router.replace('/settings');

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function run(operation: () => Promise<void>, failure: string, showError = false) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (error) {
      setError(showError && error instanceof Error ? error.message : failure);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function exportRecords() {
    if (!password || password !== repeated) {
      setError(!password ? 'Enter a password for the backup.' : 'The passwords must match.');
      return;
    }
    void run(async () => {
      let folder: Directory | undefined;
      if (savesToFolder) {
        try {
          folder = await Directory.pickDirectoryAsync();
        } catch (error) {
          if (typeof error === 'object' && error && 'code' in error && error.code === 'ERR_PICKER_CANCELLED') return;
          throw error;
        }
      } else if (!await isAvailableAsync()) {
        setError('File sharing is unavailable on this device.');
        return;
      }
      setExported(false);
      const records = await loadRecords();
      const encrypted = await encryptBackup(records, password);
      if (!active.current) return;
      const fileName = 'budget-' + manilaDate() + '-' + Date.now() + '.backup.json';
      if (folder) {
        const output = folder.createFile(fileName, 'application/json');
        try {
          output.write(encrypted);
        } catch (error) {
          try { output.delete(); } catch {}
          throw error;
        }
        setExported(true);
        setPassword('');
        setRepeated('');
        return;
      }
      const file = new File(Paths.cache, fileName);
      try {
        file.create();
        file.write(encrypted);
        await shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save backup file' });
        setPassword('');
        setRepeated('');
      } finally {
        try { if (file.exists) file.delete(); } catch {}
      }
    }, 'The backup couldn’t be exported. Check your storage and try again.');
  }

  function pickFile() {
    void run(async () => {
      const result = await getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
      if (result.canceled) return;
      setSelection(result.assets[0]);
      setPassword('');
      setCandidate(undefined);
    }, 'The file couldn’t be opened. Choose it again.');
  }

  function reviewBackup() {
    if (!selection || !password) { setError('Choose a file and enter its password.'); return; }
    void run(async () => {
      const file = new File(selection.uri);
      if (!file.exists) { setError('The file is unavailable. Choose it again.'); return; }
      if (file.size > maximumBackupBytes) { setError('This backup file is too large.'); return; }
      const contents = await file.text();
      setCandidate(await decryptBackup(contents, password));
      setPassword('');
    }, 'The backup couldn’t be read. Try again.', true);
  }

  function reviewRecoveryCopy() {
    void run(async () => {
      const copy = await loadRecoveryCopy();
      if (copy) setCandidate(copy);
      else setError('A recovery copy is unavailable.');
    }, 'The recovery copy couldn’t be opened. Try again.');
  }

  function confirm() {
    if (!candidate) return;
    void run(async () => {
      await restore(candidate.records);
      choose(candidate.records.theme);
      setCandidate(undefined);
      setRestored(true);
    }, 'The backup couldn’t be restored. Your records are still on this device.');
  }

  return <Screen title={exporting ? 'Export records' : previous ? 'Restore previous records' : 'Restore from file'}
    icon={exporting ? 'upload' : previous ? 'rotate-ccw' : 'download'} subroute form limit={680}>
    {restored ? <EmptyState icon="check" title="Backup restored" message="Your restored records are saved on this device."
      action="Done" onPress={back} /> : exporting ? <Section title="Encrypted backup">
      <AppText tone="muted">This backup includes all expenses, categories, budgets, and preferences. Keep the file and its password somewhere private.</AppText>
      <Field label="Backup password" value={password} onChangeText={setPassword} secureTextEntry editable={!busy} maxLength={256} />
      <Field label="Confirm password" value={repeated} onChangeText={setRepeated} secureTextEntry editable={!busy} maxLength={256} />
      {error !== '' && <Status icon="alert-circle" error>{error}</Status>}
      {exported && <Status icon="check">Backup saved in the selected folder.</Status>}
      <Button label={busy ? 'Preparing backup…' : savesToFolder ? 'Save backup file' : 'Share backup file'}
        icon="upload" disabled={busy} onPress={exportRecords} />
    </Section> : candidate ? <Section title="Replace records on this device?">
      <Surface padded={false}>
        <MenuRow first title="Backup created" detail={new Date(candidate.createdAt).toLocaleDateString('en-PH', { dateStyle: 'long', timeZone: 'Asia/Manila' })} />
        <MenuRow title="Expenses" detail={String(candidate.records.expenses.length)} />
        <MenuRow title="Categories" detail={String(candidate.records.categories.length)} />
        <MenuRow title="Budget configurations" detail={String(candidate.records.rules.length)} />
      </Surface>
      <AppText tone="muted">Restoring replaces the records and preferences on this device. A recovery copy stays on this device.</AppText>
      {error !== '' && <Status icon="alert-circle" error>{error}</Status>}
      <Button label={busy ? 'Restoring…' : 'Replace local records'} kind="danger" disabled={busy} onPress={confirm} />
      <Button label="Cancel" kind="secondary" disabled={busy} onPress={() => { setCandidate(undefined); setError(''); }} />
    </Section> : previous ? <Section title="Recovery copy">
      <AppText tone="muted">Review the records kept before your last restore.</AppText>
      {error !== '' && <Status icon="alert-circle" error>{error}</Status>}
      <Button label={busy ? 'Opening recovery copy…' : 'Review recovery copy'} disabled={busy} onPress={reviewRecoveryCopy} />
    </Section> : <Section title="Open an encrypted backup">
      <Surface style={{ gap: space.sm }}>
        {selection && <AppText variant="supporting">{selection.name}</AppText>}
        <Button label={selection ? 'Choose a different file' : 'Choose backup file'} kind="secondary" icon="file" disabled={busy} onPress={pickFile} />
        {selection && <Field label="Backup password" secureTextEntry value={password} onChangeText={setPassword} editable={!busy} maxLength={256} />}
      </Surface>
      {error !== '' && <Status icon="alert-circle" error>{error}</Status>}
      {selection && <Button label={busy ? 'Checking backup…' : 'Review backup'} disabled={busy} onPress={reviewBackup} />}
    </Section>}
  </Screen>;
}
