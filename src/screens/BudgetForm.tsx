import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { Dropdown, type DropdownOption } from '../components/Dropdown';
import { useToast } from '../components/Toast';
import { AppText, Button, Divider, Screen, Section, Status, Surface, styles } from '../components/ui';
import { useLedger } from '../local/ledger';
import { cadenceRange, dateText, money, overviewBudget, parseAmount, type Cadence } from '../local/model';
import { useTheme } from '../theme/ThemeProvider';
import { space, type } from '../theme/tokens';

const cadences: readonly DropdownOption<Cadence>[] = [
  { value: 'Weekly', label: 'Week', icon: 'columns' },
  { value: 'Monthly', label: 'Month', icon: 'calendar' },
  { value: 'Yearly', label: 'Year', icon: 'grid' },
];
const starts = [
  { value: 'next', label: 'Next period', icon: 'calendar' },
  { value: 'current', label: 'This period', icon: 'clock' },
] as const;
const budgetAmount = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 });

export default function BudgetForm() {
  const router = useRouter();
  const showToast = useToast();
  const { palette } = useTheme();
  const { budget, nextBudgetDate, today, weekStart, saveBudget } = useLedger();
  const base = budget?.next ?? budget?.rule;
  const [limit, setLimit] = useState(base ? budgetAmount.format(base.limit / 100) : '');
  const [cadence, setCadence] = useState<Cadence>(base?.cadence ?? 'Monthly');
  const [start, setStart] = useState<typeof starts[number]['value']>('next');
  const [invalid, setInvalid] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitted = useRef(false);
  const value = parseAmount(/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(limit.trim()) ? limit.replaceAll(',', '') : limit);
  const sameCadence = cadence === budget?.rule.cadence;
  const applyNow = sameCadence && start === 'current';
  const effective = budget && applyNow ? budget.period.start : nextBudgetDate ?? cadenceRange(today, cadence, weekStart).start;
  const effectiveDate = dateText(effective, { month: 'short', day: 'numeric', year: 'numeric' });

  async function save() {
    if (submitted.current) return;
    if (!value) { setInvalid(true); return; }
    submitted.current = true;
    setSaving(true);
    setFailed(false);
    Keyboard.dismiss();
    try {
      await saveBudget({ limit: value, cadence }, applyNow, effective);
      if (router.canGoBack()) router.back();
      else router.replace('/settings');
      showToast({ title: budget ? 'Budget updated' : 'Budget saved',
        detail: `${money(value, true)} · Starts ${effectiveDate}` });
    } catch {
      setFailed(true);
    } finally {
      submitted.current = false;
      setSaving(false);
    }
  }

  return <Screen title={budget ? 'Edit budget' : 'Set budget'} subroute form>
    <Surface style={{ gap: space.sm, borderColor: invalid ? palette.danger : palette.line }}>
      <AppText variant="supporting" tone="muted">Budget amount</AppText>
      <View style={styles.inline}>
        <AppText variant="entry" tone="accent">₱</AppText>
        <TextInput accessibilityLabel="Budget amount in Philippine pesos" inputMode="decimal" value={limit} maxLength={14} editable={!saving}
          placeholder="0.00" placeholderTextColor={palette.muted} selectionColor={palette.accent}
          onChangeText={text => { setLimit(text); setInvalid(false); }}
          style={[type.entry, styles.flex, { color: palette.ink, padding: 0, minHeight: space.control }]} />
      </View>
      {invalid && <AppText variant="supporting" tone="danger" accessibilityLiveRegion="polite">Enter a valid budget amount greater than zero.</AppText>}
      <Divider />
      <View style={styles.between}>
        <AppText style={styles.flex}>Set per</AppText>
        <Dropdown compact label="Budget frequency" options={cadences} value={cadence} disabled={saving} onChoose={period => {
          setCadence(period);
          setStart('next');
        }} />
      </View>
    </Surface>
    <Section title="Calculated limits">
      {cadences.filter(option => option.value !== cadence).map(option => <View key={option.value}>
        <View style={[styles.between, local.estimate]}>
          <AppText variant="supporting" tone="muted" style={styles.flex}>{option.value} estimate</AppText>
          <AppText variant="strong" style={local.figure}>
            {value ? money(overviewBudget(today, weekStart, { cadence, limit: value }, option.value).limit) : '—'}
          </AppText>
        </View>
        <Divider />
      </View>)}
    </Section>
    {budget && <View style={{ gap: space.xs }}>
      <View style={styles.between}>
        <AppText style={styles.flex}>Apply changes</AppText>
        {sameCadence ? <Dropdown compact label="When budget changes apply" options={starts} value={start} disabled={saving} onChoose={setStart} />
          : <AppText variant="strong" tone="accent">Next period</AppText>}
      </View>
      <AppText variant="supporting" tone="muted">{applyNow ? 'Applies to the current period' : `Starts ${effectiveDate}`}</AppText>
    </View>}
    {failed && <Status icon="alert-circle" error>The budget couldn’t be saved. Review the start date and try again.</Status>}
    <Button label={saving ? 'Saving…' : 'Save budget'} disabled={saving} onPress={save} />
  </Screen>;
}

const local = StyleSheet.create({
  estimate: { minHeight: space.touch },
  figure: { maxWidth: '55%', textAlign: 'right', fontVariant: ['tabular-nums'] },
});
