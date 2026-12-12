import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { ReportDates } from '../components/ReportDateSheet';
import { ReportFilterButton, SpendingFilterSheet, type ReportMode, type SpendingFilters } from '../components/ReportFilters';
import { SavingsHistoryCard } from '../components/SavingsHistoryCard';
import { CategoryShares, SpendingTrend } from '../components/SpendingCharts';
import { Action, AppText, Divider, Icon, Screen, Surface, styles } from '../components/ui';
import { dateRangeLabel, dateText, dayMilliseconds, daysIn, inRange, money, monthPeriod, total, weekRange } from '../local/model';
import { useLedger } from '../local/ledger';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';

export default function Reports() {
  const router = useRouter();
  const { palette } = useTheme();
  const { expenses, weekStart, periods, today } = useLedger();
  const { width, fontScale } = useWindowDimensions();
  const [mode, setMode] = useState<ReportMode>('Month');
  const [selectedStart, setSelectedStart] = useState<string>();
  const [custom, setCustom] = useState<ReportDates>({ start: periods[0].start, end: today });
  const [historyWeek, setHistoryWeek] = useState<string>();
  const [filterPanel, setFilterPanel] = useState<'history' | 'spending'>();
  const scrollRef = useRef<ScrollView>(null);
  const reportY = useRef(0);
  const oldest = expenses.reduce((earliest, item) => item.date < earliest ? item.date : earliest, today);
  const earliestDate = monthPeriod(oldest).start;
  const month = periods.find(item => item.start === selectedStart) ?? periods[0];
  const year = today.slice(0, 4);
  const dates = mode === 'Week' ? weekRange(today, weekStart)
    : mode === 'Year' ? { start: year + '-01-01', end: year + '-12-31' }
      : mode === 'Custom' ? historyWeek ? weekRange(historyWeek, weekStart) : custom : month;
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

  function apply(filters: SpendingFilters) {
    setMode(filters.mode);
    setSelectedStart(filters.month);
    setCustom(filters.custom);
    setHistoryWeek(undefined);
    setFilterPanel(undefined);
  }

  return <Screen title="Reports" icon="bar-chart-2" scrollRef={scrollRef}>
    <SavingsHistoryCard onSelect={(range, cadence) => {
      setCustom(range); setMode('Custom');
      setHistoryWeek(cadence === 'Weekly' ? new Date(Date.parse(range.start) + 3 * dayMilliseconds).toISOString().slice(0, 10) : undefined);
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: reportY.current + space.lg, animated: true }));
    }} selected={dates} onSetBudget={() => router.push('/budget-edit')}
      filtersOpen={filterPanel === 'history'} onOpenFilters={() => setFilterPanel('history')}
      onCloseFilters={() => setFilterPanel(undefined)} />
    <View onLayout={event => { reportY.current = event.nativeEvent.layout.y; }} style={wide ? local.wideCards : local.cardStack}>
      <View style={wide && styles.flex}>
        <SpendingTrend expenses={periodExpenses} range={dates} summary={<>
          <ReportFilterButton label="Spending report filters" value={dateLabel}
            expanded={filterPanel === 'spending'} onPress={() => setFilterPanel('spending')} />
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
    {filterPanel === 'spending' && <SpendingFilterSheet value={{ mode, month: month.start, custom }} periods={periods}
      dates={dates} earliest={earliestDate} today={today} weekStart={weekStart}
      onClose={() => setFilterPanel(undefined)} onApply={apply} />}
  </Screen>;
}

const local = StyleSheet.create({
  cardStack: { gap: space.md },
  wideCards: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  summary: { gap: space.xxs, paddingVertical: space.xxs },
  pace: { flexDirection: 'row', gap: space.sm },
  paceTrailing: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: space.sm },
  exportIcon: { width: 34, height: 34, borderRadius: radius.input, justifyContent: 'center', alignItems: 'center' },
});
