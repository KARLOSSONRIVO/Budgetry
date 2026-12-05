import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, EmptyState, Field, MenuRow, Screen, Section, Status, Surface } from '../components/ui';
import { useLedger } from '../local/ledger';
import type { Category } from '../local/model';
import { space } from '../theme/tokens';

export default function Categories() {
  const router = useRouter();
  const { categories, saveCategory, setCategoryArchived } = useLedger();
  const [editor, setEditor] = useState<{ category?: Category }>();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const editing = editor?.category;
  const active = categories.filter(item => !item.archived);
  const archived = categories.filter(item => item.archived);

  function open(category?: Category) {
    setName(category?.label ?? '');
    setError('');
    setEditor({ category });
  }

  async function change(action: () => Promise<unknown>) {
    if (running.current) return;
    setBusy(true);
    running.current = true;
    setError('');
    try {
      await action();
      setEditor(undefined);
    } catch {
      setError('The category couldn’t be saved. Try again.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return <Screen title="Categories" subroute form limit={680}>
    {editor ? <Section title={editing ? 'Edit category' : 'New category'}>
      <Field label="Category name" value={name} onChangeText={setName} maxLength={50} editable={!busy} />
      {error !== '' && <Status icon="alert-circle" error>{error}</Status>}
      <Button label={busy ? 'Saving…' : 'Save category'} disabled={busy} onPress={() => {
        if (!name.trim()) { setError('Enter a category name.'); return; }
        void change(() => saveCategory(name, editing?.id));
      }} />
      {editing && <Button kind="secondary" label={editing.archived ? 'Reactivate category' : 'Archive category'} disabled={busy}
        onPress={() => change(() => setCategoryArchived(editing.id, !editing.archived))} />}
      {editing && !editing.archived && <Status icon="info">Archived categories stay on past expenses.</Status>}
      <Button kind="secondary" label="Cancel" disabled={busy} onPress={() => setEditor(undefined)} />
    </Section> : <>
      {active.length ? <Section title="Active categories">
        <Surface padded={false}>{active.map((item, index) => <MenuRow key={item.id} first={index === 0}
          icon="tag" title={item.label} onPress={() => open(item)} />)}</Surface>
      </Section> : <EmptyState icon="tag" title="No active categories" message="Create a category to group your expenses." />}
      {archived.length > 0 && <Section title="Archived categories">
        <Surface padded={false}>{archived.map((item, index) => <MenuRow key={item.id} first={index === 0}
          icon="archive" title={item.label} onPress={() => open(item)} />)}</Surface>
      </Section>}
      <View style={{ gap: space.sm }}>
        <Button label="Add category" icon="plus" onPress={() => open()} />
        {router.canGoBack() && <Button label="Done" kind="secondary" onPress={() => router.back()} />}
      </View>
    </>}
  </Screen>;
}
