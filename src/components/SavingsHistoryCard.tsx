import { useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { dateRangeLabel, dateText, money, type Cadence, type DateRange } from '../local/model';
import { useLedger } from '../local/ledger';
import { savingsHistory, savingsMonths, type SavingsRow } from '../local/savingsHistory';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { Dropdown } from './Dropdown';
import { Action, AppText, Button, Divider, Icon, Surface, styles, type IconName } from './ui';

const cadences = [
  { value: 'Weekly', label: 'Weekly', icon: 'columns' },
  { value: 'Monthly', label: 'Monthly', icon: 'calendar' },
  { value: 'Yearly', label: 'Yearly', icon: 'grid' },
] as const;
const hasResult = (row: SavingsRow) => ['Saved', 'Overspent', 'On budget', 'Budget left'].includes(row.status);
const resultIcon = (row: SavingsRow): IconName => row.status === 'Overspent' ? 'alert-triangle'
  : row.ongoing ? 'clock' : row.status === 'Saved' || row.status === 'On budget' ? 'check' : 'minus';

export function SavingsHistoryCard({ onSelect, onSetBudget, selected }: {
  onSelect: (range: DateRange) => void; onSetBudget: () => void; selected?: DateRange;
}) {
  const { palette } = useTheme();
  const { expenses, rules, today, weekStart } = useLedger();
  const { width, fontScale } = useWindowDimensions();
  const [cadence, setCadence] = useState<Cadence>('Monthly');
  const [chosenMonth, setMonth] = useState<string>();
  const [chosenYear, setYear] = useState<string>();
  const months = useMemo(() => savingsMonths(expenses, rules, today), [expenses, rules, today]);
  const years = [...new Set(months.map(month => month.slice(0, 4)))];
  const month = months.includes(chosenMonth ?? '') ? chosenMonth! : months[0];
  const year = years.includes(chosenYear ?? '') ? chosenYear! : today.slice(0, 4);
  const rows = useMemo(() => savingsHistory(expenses, rules, today, weekStart, cadence,
    cadence === 'Weekly' ? month : year + '-01-01').filter(row => row.spent > 0), [expenses, rules, today, weekStart, cadence, month, year]);
  const completed = rows.filter(row => hasResult(row) && !row.ongoing);
  const ongoing = rows.filter(row => hasResult(row) && row.ongoing);
  const net = completed.reduce((sum, row) => sum + row.balance!, 0);
  const live = ongoing.reduce((sum, row) => sum + row.balance!, 0);
  const figure = completed.length ? net : ongoing.length ? live : null;
  const saved = completed.filter(row => row.balance! > 0).length;
  const overspent = rows.filter(row => hasResult(row) && row.balance! < 0).length;
  const onBudget = completed.filter(row => row.balance === 0).length;
  const summary = [saved > 0 && `${saved} saved`, overspent > 0 && `${overspent} overspent`,
    onBudget > 0 && `${onBudget} on budget`, ongoing.length > 0 && `${ongoing.length} ongoing`].filter(Boolean).join(' · ');
  const options = cadence === 'Weekly' ? months.map(value => ({ value, label: dateText(value, { month: 'long', year: 'numeric' }), icon: 'calendar' as const }))
    : years.map(value => ({ value, label: value, icon: 'calendar' as const }));
  const scope = cadence === 'Weekly' ? month : year;
  const scopeIndex = options.findIndex(option => option.value === scope);
  const chooseScope = cadence === 'Weekly' ? setMonth : setYear;
  const maximum = Math.max(1, ...rows.filter(hasResult).map(row => Math.abs(row.balance!)));
  const stacked = fontScale > 1.4 || width < 350;
  const compact = cadence === 'Monthly' && !stacked;
  const figureTone = figure === null ? 'muted' : figure < 0 ? 'danger' : 'accent';

  return <Surface style={local.card}>
    <View style={styles.between}>
      <AppText variant="heading" accessibilityRole="header" style={styles.flex}>Savings history</AppText>
      <Dropdown label="Savings history frequency" options={cadences} value={cadence} onChoose={setCadence} compact />
    </View>
    {cadence === 'Yearly' ? <AppText variant="strong">All years with data</AppText> : <View style={styles.between}>
      <View style={styles.flex}><Dropdown label={cadence === 'Weekly' ? 'Savings month' : 'Savings year'} options={options}
        value={scope} onChoose={chooseScope} inlineLabel={options[scopeIndex]?.label} /></View>
      <View style={styles.inline}>
        {(['older', 'newer'] as const).map(direction => {
          const index = scopeIndex + (direction === 'older' ? 1 : -1);
          const disabled = index < 0 || index >= options.length;
          return <Action key={direction} accessibilityLabel={`${direction === 'older' ? 'Previous' : 'Next'} ${cadence === 'Weekly' ? 'month' : 'year'}`}
            accessibilityState={{ disabled }} disabled={disabled} onPress={() => chooseScope(options[index].value)}
            style={[local.arrow, { backgroundColor: palette.field, opacity: disabled ? 0.35 : 1 }]}>
            <Icon name={direction === 'older' ? 'chevron-left' : 'chevron-right'} size={18} color={palette.muted} />
          </Action>;
        })}
      </View>
    </View>}
    <View style={styles.between}>
      <View style={styles.flex}>
        <AppText variant="meta" tone="muted">{completed.length ? (net < 0 ? 'Net overspent · completed periods' : 'Net saved · completed periods')
          : ongoing.length ? (live < 0 ? 'Overspent · in progress' : 'Budget left · in progress') : 'No completed results'}</AppText>
        <AppText variant={stacked ? 'amount' : 'entry'} tone={figureTone} numberOfLines={1}
          adjustsFontSizeToFit minimumFontScale={0.5}>{figure === null ? '—' : money(Math.abs(figure))}</AppText>
      </View>
      {figure !== null && !stacked && <View style={[local.seal, { backgroundColor: figure < 0 ? palette.dangerSurface : palette.savingsBadgeSurface }]}>
        <Icon name={figure < 0 ? 'alert-triangle' : 'check'} color={figure < 0 ? palette.danger : palette.savingsBadgeInk} />
      </View>}
    </View>
    {summary !== '' && <AppText variant="meta" tone="muted" accessibilityLiveRegion="polite">{summary}</AppText>}
    {rows.some(hasResult) && <>
      <Divider />
      <View style={local.timeline} accessible accessibilityLabel="Balance comparison. Saved amounts are above the line; overspent amounts are below. Exact amounts follow in the period rows.">
        {rows.map(row => {
          const value = hasResult(row) ? row.balance! : 0;
          const height = Math.max(2, Math.abs(value) / maximum * 22);
          const color = value < 0 ? palette.danger : palette.accent;
          return <View key={row.start} style={styles.flex}>
            <View style={local.halfBar}>{value > 0 && <View style={[local.bar, { height, backgroundColor: color }]} />}</View>
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: palette.control }} />
            <View style={local.lowerBar}>{value < 0 && <View style={[local.bar, { height, backgroundColor: color }]} />}</View>
          </View>;
        })}
      </View>
    </>}
    {rows.length ? <View>{rows.map(row => {
      const result = hasResult(row);
      const tone = !result ? 'muted' : row.balance! < 0 ? 'danger' : 'accent';
      const active = selected?.start === row.start && selected.end === row.end;
      const disabled = row.status === 'Upcoming';
      return <View key={row.start}>
        <Divider />
        <Action disabled={disabled} accessibilityState={{ disabled, selected: active }}
          accessibilityLabel={`${row.label}, ${dateRangeLabel(row.start, row.end)}, ${row.status}${result ? ', ' + money(Math.abs(row.balance!)) : ''}, spent ${money(row.spent)}${row.limit === null ? '' : `, ${row.estimated ? 'estimated ' : ''}budget ${money(row.limit)}`}`}
          accessibilityHint="Shows the spending report for this period" onPress={() => onSelect({ start: row.start, end: row.end })}
          style={[local.row, compact && local.compactRow, stacked && local.stacked, active && { backgroundColor: palette.selected }]}>
          <View style={[local.identity, stacked ? local.stackedIdentity : styles.flex]}>
            <View style={[local.tile, compact && local.smallTile, { backgroundColor: palette.savingsBadgeSurface }]}>
              <AppText variant={compact ? 'supporting' : 'strong'} style={{ color: palette.savingsBadgeInk }}>{row.label}</AppText>
            </View>
            {!compact && row.detail !== '' && <AppText variant="meta" tone="muted">{row.detail}</AppText>}
            {!compact && result && <View style={[local.rowTrack, { backgroundColor: palette.field }]}>
              <View style={[local.rowFill, { width: `${Math.abs(row.balance!) / maximum * 100}%`, backgroundColor: palette[tone] }]} />
            </View>}
          </View>
          <View style={[local.result, stacked && local.stackedResult]}>
            {result && <AppText variant={compact ? 'supporting' : 'strong'} tone={tone} style={local.amount}>{money(Math.abs(row.balance!))}</AppText>}
            <View style={[styles.inline, { gap: space.xxs }]}>
              <Icon name={resultIcon(row)} size={12} color={palette[tone]} />
              <AppText variant="meta" tone={tone}>{row.status}</AppText>
            </View>
          </View>
        </Action>
      </View>;
    })}</View> : <AppText tone="muted">{cadence === 'Yearly' ? 'Years appear here once you record an expense.'
      : `No expenses recorded in this ${cadence === 'Weekly' ? 'month' : 'year'}.`}</AppText>}
    {!rules.length && <Button label="Set budget" kind="secondary" onPress={onSetBudget} />}
    <AppText variant="meta" tone="muted">Savings is unused budget. Only completed periods count as saved. Partial periods use estimated limits; missing budget history is excluded.</AppText>
    {rows.length > 0 && <AppText variant="meta" tone="muted">Tap a period to inspect its spending report below.</AppText>}
  </Surface>;
}

const local = StyleSheet.create({
  card: { borderRadius: radius.hero, borderWidth: 0, gap: space.sm, padding: space.md, overflow: 'hidden' },
  arrow: { width: space.touch, height: space.touch, borderRadius: radius.round, justifyContent: 'center', alignItems: 'center' },
  seal: { width: 44, height: 44, borderRadius: radius.round, alignItems: 'center', justifyContent: 'center' },
  timeline: { flexDirection: 'row', gap: space.xxs },
  halfBar: { height: 24, justifyContent: 'flex-end' },
  lowerBar: { height: 24, justifyContent: 'flex-start' },
  bar: { width: '100%', maxWidth: space.lg, alignSelf: 'center', borderRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.md,
    paddingHorizontal: space.xs, marginVertical: space.xxs, borderRadius: radius.card, overflow: 'hidden' },
  compactRow: { paddingVertical: space.xs, minHeight: space.control },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  stackedIdentity: { minWidth: 0 },
  identity: { alignItems: 'flex-start', gap: space.xs },
  tile: { minHeight: 44, minWidth: 112, maxWidth: '100%', paddingHorizontal: space.sm, paddingVertical: space.xxs,
    borderRadius: radius.input, justifyContent: 'center', alignItems: 'center' },
  smallTile: { minHeight: 36 },
  result: { alignItems: 'flex-end', maxWidth: '50%', gap: space.xxs },
  stackedResult: { maxWidth: '100%', alignSelf: 'flex-end' },
  amount: { fontVariant: ['tabular-nums'], textAlign: 'right' },
  rowTrack: { marginTop: space.xs, width: '80%', maxWidth: 100, height: 3, borderRadius: radius.round },
  rowFill: { height: 3, borderRadius: radius.round },
});
