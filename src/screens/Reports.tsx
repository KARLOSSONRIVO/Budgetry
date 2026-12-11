import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Dropdown } from '../components/Dropdown';
import { ReportDateSheet, type ReportDates } from '../components/ReportDateSheet';
import { SavingsHistoryCard } from '../components/SavingsHistoryCard';
import { CategoryShares, SpendingTrend } from '../components/SpendingCharts';
import { PeriodButton } from '../components/TrackerWidgets';
import { Action, AppText, Divider, Icon, Screen, Surface, styles } from '../components/ui';
import { dateRangeLabel, dateText, daysIn, inRange, money, monthPeriod, total, weekRange } from '../local/model';
import { useLedger } from '../local/ledger';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';

const modes = [
  { value: 'Week', label: 'Week', icon: 'columns' },
  { value: 'Month', label: 'Month', icon: 'calendar' },
  { value: 'Year', label: 'Year', icon: 'grid' },
  { value: 'Custom', label: 'Custom dates', icon: 'sliders' },
] as const;
type Mode = typeof modes[number]['value'];

export default function Reports() {
  const router = useRouter();
  const { palette } = useTheme();
  const { expenses, weekStart, periods, today } = useLedger();
  const { width, fontScale } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>('Month');
  const [selectedStart, setSelectedStart] = useState<string>();
  const [custom, setCustom] = useState<ReportDates>({ start: periods[0].start, end: today });
  const [editingDates, setEditingDates] = useState(false);
  const oldest = expenses.reduce((earliest, item) => item.date < earliest ? item.date : earliest, today);
  const earliestDate = monthPeriod(oldest).start;
  const month = periods.find(item => item.start === selectedStart) ?? periods[0];
  const year = today.slice(0, 4);
  const dates = mode === 'Week' ? weekRange(today, weekStart)
    : mode === 'Year' ? { start: year + '-01-01', end: year + '-12-31' } : mode === 'Custom' ? custom : month;
  const periodExpenses = inRange(expenses, dates.start, dates.end);
  const spent = total(periodExpenses);
  const span = daysIn(dates.start, dates.end);
  const elapsedEnd = dates.end < today ? dates.end : today;
  const elapsed = Math.max(0, daysIn(dates.start, elapsedEnd));
  const elapsedSpent = total(periodExpenses.filter(item => item.date <= elapsedEnd));
  const average = elapsed ? Math.round(elapsedSpent / elapsed) : 0;
  const projecting = elapsedEnd < dates.end;
  const wide = width >= 840 && fontScale <= 1.3;
  const dateLabel = dateRangeLabel(dates.start, dates.end);

  function pick(value: Mode) {
    if (value === 'Custom') setEditingDates(true);
    else setMode(value);
  }

  function apply(range: ReportDates) {
    setCustom(range);
    setEditingDates(false);
    setMode('Custom');
  }

  return <Screen title="Reports" icon="bar-chart-2">
    <SavingsHistoryCard onSelect={range => { setCustom(range); setMode('Custom'); }}
      selected={mode === 'Custom' ? custom : undefined} onSetBudget={() => router.push('/budget-edit')} />
    <View style={wide ? local.wideCards : local.cardStack}>
      <View style={wide && styles.flex}>
        <SpendingTrend expenses={periodExpenses} range={dates} summary={<>
          <View style={styles.between}>
            {mode === 'Month' ? <PeriodButton period={month} onChoose={setSelectedStart} inlineLabel={dateLabel} />
              : mode === 'Custom' ? <View style={styles.flex}>
                <Action accessibilityLabel={`Edit custom dates, ${dateLabel}`} onPress={() => pick('Custom')}
                  style={[styles.inline, local.dateAction]}>
                  <AppText variant="strong" style={local.dateText}>{dateLabel}</AppText>
                  <Icon name="chevron-down" color={palette.muted} size={18} />
                </Action>
              </View> : <AppText variant="strong" style={styles.flex}>{dateLabel}</AppText>}
            <Dropdown label="Report period" options={modes} value={mode} onChoose={pick} compact />
          </View>
          <Divider />
          <View style={local.summary}>
            <View style={styles.between}>
              <AppText variant="supporting" tone="muted" style={styles.flex}>Total spent</AppText>
            </View>
            <AppText variant="entry">{money(spent)}</AppText>
          </View>
        </>} />
      </View>
      <View style={wide ? styles.flex : undefined}>
        <CategoryShares expenses={periodExpenses}>
          {elapsedSpent > 0 && elapsed > 0 && <View style={local.pace}>
            <View style={styles.flex}>
              <AppText variant="meta" tone="muted">Daily average</AppText>
              <AppText variant="figure">{money(average)}</AppText>
              {projecting && <AppText variant="meta" tone="muted">{elapsed} elapsed {elapsed === 1 ? 'day' : 'days'}</AppText>}
            </View>
            <View style={[local.paceTrailing, { borderColor: palette.line }]}>
              <AppText variant="meta" tone="muted">{projecting ? `Projected by ${dateText(dates.end)}` : 'Report length'}</AppText>
              <AppText variant="figure">{projecting ? money(average * span) : `${span} ${span === 1 ? 'day' : 'days'}`}</AppText>
            </View>
          </View>}
        </CategoryShares>
      </View>
    </View>

    <Surface padded={false}>
      <Action accessibilityLabel="Export records, full backup"
        onPress={() => router.push({ pathname: '/recovery', params: { flow: 'export' } })} style={styles.menuRow}>
        <View style={[local.exportIcon, { backgroundColor: palette.selected }]}><Icon name="upload" size={18} /></View>
        <View style={styles.flex}>
          <AppText variant="strong">Export records</AppText>
          <AppText variant="meta" tone="muted">Full backup</AppText>
        </View>
        <Icon name="chevron-right" color={palette.muted} size={16} />
      </Action>
    </Surface>
    {editingDates && <ReportDateSheet dates={custom} earliest={earliestDate} today={today} weekStart={weekStart}
      onClose={() => setEditingDates(false)} onApply={apply} />}
  </Screen>;
}

const local = StyleSheet.create({
  cardStack: { gap: space.md },
  wideCards: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  dateAction: { minHeight: space.touch, alignSelf: 'flex-start', maxWidth: '100%' },
  dateText: { flexShrink: 1 },
  summary: { gap: space.xxs, paddingVertical: space.xxs },
  pace: { flexDirection: 'row', gap: space.sm },
  paceTrailing: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: space.sm },
  exportIcon: { width: 34, height: 34, borderRadius: radius.input, justifyContent: 'center', alignItems: 'center' },
});
