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
const hasResult = (row: SavingsRow) => ['Under budget', 'Overspent', 'On budget', 'Budget left'].includes(row.status);
const resultIcon = (row: SavingsRow): IconName | undefined => row.status === 'Overspent' ? 'alert-triangle'
  : row.ongoing ? 'clock' : row.status === 'Under budget' || row.status === 'On budget' ? undefined : 'minus';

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
  const single = rows.length === 1 ? rows[0] : undefined;
  const comparable = rows.filter(hasResult);
  const net = completed.reduce((sum, row) => sum + row.balance!, 0);
  const live = ongoing.reduce((sum, row) => sum + row.balance!, 0);
  const figure = single ? (hasResult(single) ? single.balance : null) : completed.length ? net : ongoing.length ? live : null;
  const underBudget = completed.filter(row => row.balance! > 0).length;
  const overspent = rows.filter(row => hasResult(row) && row.balance! < 0).length;
  const onBudget = completed.filter(row => row.balance === 0).length;
  const summary = [underBudget > 0 && `${underBudget} under budget`, overspent > 0 && `${overspent} overspent`,
    onBudget > 0 && `${onBudget} on budget`, ongoing.length > 0 && `${ongoing.length} ongoing`].filter(Boolean).join(' · ');
  const options = cadence === 'Weekly' ? months.map(value => ({ value, label: dateText(value, { month: 'long', year: 'numeric' }), icon: 'calendar' as const }))
    : years.map(value => ({ value, label: value, icon: 'calendar' as const }));
  const scope = cadence === 'Weekly' ? month : year;
  const chooseScope = cadence === 'Weekly' ? setMonth : setYear;
  const maximum = Math.max(1, ...comparable.map(row => Math.abs(row.balance!)));
  const stacked = fontScale > 1.4 || width < 350;
  const figureTone = figure === null ? 'muted' : figure < 0 ? 'danger' : 'accent';

  return <Surface style={local.card}>
    <View style={styles.between}>
      <AppText variant="heading" accessibilityRole="header" style={styles.flex}>Budget history</AppText>
      <Dropdown label="Budget history frequency" options={cadences} value={cadence} onChoose={setCadence} compact pill />
    </View>
    {cadence === 'Yearly' ? <AppText variant="strong">All years with data</AppText> : <View style={styles.between}>
      <Dropdown label={cadence === 'Weekly' ? 'Budget month' : 'Budget year'} options={options}
        value={scope} onChoose={chooseScope} inlineLabel={options.find(option => option.value === scope)?.label} />
    </View>}
    <Divider />
    {single && <View style={[styles.between, stacked && local.stacked]}>
      <AppText variant="strong" style={!stacked && styles.flex}>{single.label}{single.detail !== '' ? ` · ${single.detail}` : ''}</AppText>
      {single.ongoing && <View style={styles.inline}>
        <Icon name="clock" size={16} color={palette.muted} />
        <AppText variant="supporting" tone="muted">In progress</AppText>
      </View>}
    </View>}
    <View style={styles.between}>
      <View style={styles.flex}>
        <AppText variant="supporting" tone="muted">{single ? single.status : completed.length ? (net < 0 ? 'Net overspent · completed periods' : 'Net under budget · completed periods')
          : ongoing.length ? (live < 0 ? 'Overspent · in progress' : 'Budget left · in progress') : 'No completed results'}</AppText>
        <AppText variant={stacked ? 'amount' : 'entry'} tone={figureTone} numberOfLines={1}
          adjustsFontSizeToFit minimumFontScale={0.5}>{figure === null ? '—' : money(Math.abs(figure))}</AppText>
      </View>
    </View>
    {single && <View style={[local.totals, stacked && local.stacked]}>
      <View style={!stacked && styles.flex}>
        <AppText variant="supporting" tone="muted">Spent</AppText>
        <AppText variant="figure">{money(single.spent)}</AppText>
      </View>
      <View style={[!stacked && styles.flex, !stacked && local.budgetTotal, { borderColor: palette.line }]}>
        <AppText variant="supporting" tone="muted">{single.status === 'Partial budget' ? 'Partial budget' : single.estimated ? 'Estimated budget' : 'Budget'}</AppText>
        <AppText variant="figure">{single.limit === null ? 'Not set' : money(single.limit)}</AppText>
      </View>
    </View>}
    {!single && summary !== '' && <AppText variant="meta" tone="muted" accessibilityLiveRegion="polite">{summary}</AppText>}
    {comparable.length > 1 && <>
      <View style={local.timeline} accessible accessibilityLabel="Budget balance comparison. Unused budget is above the line; overspent amounts are below. Exact amounts follow in the period rows.">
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
    {rows.length > 1 ? <View>{rows.map(row => {
      const result = hasResult(row);
      const icon = resultIcon(row);
      const tone = !result ? 'muted' : row.balance! < 0 ? 'danger' : 'accent';
      const active = selected?.start === row.start && selected.end === row.end;
      const disabled = row.status === 'Upcoming';
      return <View key={row.start}>
        <Divider />
        <Action disabled={disabled} accessibilityState={{ disabled, selected: active }}
          accessibilityLabel={`${row.label}, ${dateRangeLabel(row.start, row.end)}, ${row.status}${result ? ', ' + money(Math.abs(row.balance!)) : ''}, spent ${money(row.spent)}${row.limit === null ? '' : `, ${row.estimated ? 'estimated ' : ''}budget ${money(row.limit)}`}`}
          accessibilityHint="Shows the spending report for this period" onPress={() => onSelect({ start: row.start, end: row.end })}
          style={[local.row, stacked && local.stacked, active && { backgroundColor: palette.selected }]}>
          <View style={[local.identity, stacked ? local.stackedIdentity : styles.flex]}>
            <AppText variant="strong">{row.label}</AppText>
            {row.detail !== '' && <AppText variant="meta" tone="muted">{row.detail}</AppText>}
          </View>
          <View style={[local.result, stacked && local.stackedResult]}>
            {result && <AppText variant="strong" tone={tone} style={local.amount}>{money(Math.abs(row.balance!))}</AppText>}
            <View style={[styles.inline, { gap: space.xxs }]}>
              {icon && <Icon name={icon} size={12} color={palette[tone]} />}
              <AppText variant="meta" tone={tone}>{row.status}</AppText>
            </View>
          </View>
        </Action>
      </View>;
    })}</View> : !single && <AppText tone="muted">{cadence === 'Yearly' ? 'Years appear here once you record an expense.'
      : `No expenses recorded in this ${cadence === 'Weekly' ? 'month' : 'year'}.`}</AppText>}
    {!rules.length && <Button label="Set budget" kind="secondary" onPress={onSetBudget} />}
    {single && <>
      <Divider />
      <Action accessibilityLabel={`View spending report for ${single.label}, ${dateRangeLabel(single.start, single.end)}`}
        accessibilityHint="Updates the spending report below" disabled={single.status === 'Upcoming'}
        accessibilityState={{ disabled: single.status === 'Upcoming' }}
        onPress={() => onSelect({ start: single.start, end: single.end })} style={[styles.between, local.reportAction]}>
        <AppText variant="strong" tone="accent" style={styles.flex}>View spending report</AppText>
        <Icon name="chevron-right" size={20} />
      </Action>
    </>}
  </Surface>;
}

const local = StyleSheet.create({
  card: { borderRadius: radius.hero, borderWidth: 0, gap: space.xs, padding: space.md, overflow: 'hidden' },
  totals: { flexDirection: 'row', gap: space.md, paddingVertical: space.xxs },
  budgetTotal: { borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: space.md },
  reportAction: { minHeight: space.touch },
  timeline: { flexDirection: 'row', gap: space.xxs },
  halfBar: { height: 24, justifyContent: 'flex-end' },
  lowerBar: { height: 24, justifyContent: 'flex-start' },
  bar: { width: '100%', maxWidth: space.lg, alignSelf: 'center', borderRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.touch, paddingVertical: space.sm,
    paddingHorizontal: space.xs, marginVertical: space.xxs, borderRadius: radius.card, overflow: 'hidden' },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  stackedIdentity: { minWidth: 0 },
  identity: { alignItems: 'flex-start', gap: space.xs },
  result: { alignItems: 'flex-end', maxWidth: '50%', gap: space.xxs },
  stackedResult: { maxWidth: '100%', alignSelf: 'flex-end' },
  amount: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});
