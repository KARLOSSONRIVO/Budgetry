import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Dropdown, type DropdownOption } from '../components/Dropdown';
import { SelectionSheet, Sheet } from '../components/SelectionSheet';
import { AppText, Button, MenuRow, Screen, Section, Status, Surface } from '../components/ui';
import { useLedger } from '../local/ledger';
import { budgetAt, dateRangeLabel, dateText, money, previousDay, type ThemeChoice } from '../local/model';
import { useTheme, type Point } from '../theme/ThemeProvider';
import { space } from '../theme/tokens';

const themes: DropdownOption<ThemeChoice>[] = [
  { value: 'Light', label: 'Light', icon: 'sun' },
  { value: 'Dark', label: 'Dark', icon: 'moon' },
  { value: 'System', label: 'System', icon: 'smartphone' },
];
const weekStarts = ['Monday', 'Sunday'] as const;

export default function Settings() {
  const router = useRouter();
  const { choice, choose } = useTheme();
  const { budget, nextBudgetDate, hasRecoveryCopy, rules, weekStart, setWeekStart, saveTheme } = useLedger();
  const [sheet, setSheet] = useState<'week' | 'history' | null>(null);
  const [historyLimit, setHistoryLimit] = useState(12);
  const [themeError, setThemeError] = useState(false);
  const [weekError, setWeekError] = useState(false);
  const themeRequest = useRef(0);
  const nextBudget = budget?.next;
  const history = [];
  let historical = budget ? budgetAt(rules, previousDay(budget.period.start)) : null;
  while (sheet === 'history' && historical && history.length < historyLimit) {
    history.push(historical);
    historical = budgetAt(rules, previousDay(historical.period.start));
  }

  async function changeTheme(value: ThemeChoice, origin: Point) {
    const request = ++themeRequest.current;
    setThemeError(false);
    try {
      await saveTheme(value);
      if (request === themeRequest.current) choose(value, origin);
    } catch {
      if (request === themeRequest.current) setThemeError(true);
    }
  }

  return <Screen title="Settings" icon="settings" limit={680}>
    <Section title="Appearance">
      <Surface style={{ gap: space.sm }}>
        <Dropdown label="Appearance" options={themes} value={choice} onChoose={changeTheme} />
        {themeError && <Status icon="alert-circle" error>Appearance couldn’t be saved. Choose an appearance to try again.</Status>}
      </Surface>
    </Section>
    <Section title="Budget">
      <Surface padded={false}>
        <MenuRow first icon="edit-2" title={budget ? 'Edit budget' : 'Set budget'}
          detail={budget ? money(budget.rule.limit) + ' · ' + budget.rule.cadence : undefined}
          onPress={() => router.push('/budget-edit')} />
        <MenuRow icon="calendar" title="Week starts on" detail={weekStart} onPress={() => setSheet('week')} />
        <MenuRow icon="globe" title="Timezone" detail="Asia/Manila (fixed)" />
        <MenuRow icon="tag" title="Categories" onPress={() => router.push('/categories')} />
        {budget && <MenuRow icon="clock" title="Budget history" onPress={() => setSheet('history')} />}
      </Surface>
      {weekError && <Status icon="alert-circle" error>The start of the week couldn’t be saved. Try again.</Status>}
      {nextBudget && nextBudgetDate && <AppText variant="supporting" tone="muted">
        {money(nextBudget.limit)} · {nextBudget.cadence} · {nextBudget.weekStart} week start begins {dateText(nextBudgetDate, { month: 'short', day: 'numeric', year: 'numeric' })}
      </AppText>}
    </Section>
    <Section title="Data on this device">
      <Surface padded={false}>
        <MenuRow first icon="upload" title="Export records" onPress={() => router.push({ pathname: '/recovery', params: { flow: 'export' } })} />
        <MenuRow icon="download" title="Restore from file" onPress={() => router.push({ pathname: '/recovery', params: { flow: 'restore' } })} />
        {hasRecoveryCopy && <MenuRow icon="rotate-ccw" title="Restore previous records"
          onPress={() => router.push({ pathname: '/recovery', params: { flow: 'previous' } })} />}
      </Surface>
    </Section>
    {sheet === 'week' && <SelectionSheet title="Start of the week" items={weekStarts} selected={nextBudget?.weekStart ?? weekStart}
      label={item => item} iconFor={() => 'calendar'} onSelect={value => {
        setWeekError(false);
        setWeekStart(value).catch(() => setWeekError(true));
      }} onClose={() => setSheet(null)} />}
    {sheet === 'history' && <Sheet title="Budget history" onClose={() => setSheet(null)}>
      {history.length === 0 && <AppText tone="muted">Completed budget periods will appear here.</AppText>}
      {history.map(({ rule, period }, index) => <MenuRow key={period.start} first={index === 0}
        title={dateRangeLabel(period.start, period.end)} detail={money(rule.limit) + ' · ' + rule.cadence} />)}
      {historical && <Button label="Show earlier periods" kind="secondary" onPress={() => setHistoryLimit(value => value + 12)} />}
    </Sheet>}
  </Screen>;
}
