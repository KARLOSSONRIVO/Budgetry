import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { dateRangeLabel, dateText, weekRange, type Cadence, type DateRange, type Period, type WeekStart } from '../local/model';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { ReportCalendar } from './ReportDateSheet';
import { Sheet } from './SelectionSheet';
import { Action, AppText, Button, Icon, styles } from './ui';

export type ReportMode = 'Week' | 'Month' | 'Year' | 'Custom';
export type HistoryFilters = { cadence: Cadence; month: string; year: string };
export type SpendingFilters = { mode: ReportMode; month: string; custom: DateRange };
const cadences = ['Weekly', 'Monthly', 'Yearly'] as const;
const modes = ['Week', 'Month', 'Year', 'Custom'] as const;

export function ReportFilterButton({ label, value, expanded, onPress }: {
  label: string; value: string; expanded: boolean; onPress: () => void;
}) {
  const { palette } = useTheme();
  return <Action accessibilityLabel={`${label}, ${value}`} accessibilityHint="Opens filter options"
    accessibilityState={{ expanded }} onPress={onPress} style={[local.trigger, { backgroundColor: palette.selected }]}>
    <Icon name="calendar" size={19} />
    <AppText variant="strong" tone="accent" style={styles.flex}>{value}</AppText>
    <Icon name="sliders" size={19} />
  </Action>;
}

function FilterOptions<T extends string>({ label, options, value, onChoose, segmented = false }: {
  label: string; options: readonly { value: T; label: string }[]; value: T; onChoose: (value: T) => void; segmented?: boolean;
}) {
  const { palette } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const across = segmented && width >= 350 && fontScale <= 1.3;
  return <View accessibilityRole="radiogroup" accessibilityLabel={label}
    style={segmented && [local.segments, across && local.across, { borderColor: palette.control }]}>
    {options.map(option => {
      const selected = value === option.value;
      return <Action key={option.value} accessibilityRole="radio" accessibilityLabel={option.label}
        accessibilityState={{ checked: selected }} onPress={() => onChoose(option.value)}
        style={[local.option, across && styles.flex, selected && { backgroundColor: palette.selected }]}>
        {!segmented && <Icon name="calendar" size={19} />}
        <AppText variant={segmented ? 'supporting' : 'strong'} tone={selected ? 'accent' : 'ink'}
          style={[styles.flex, across && styles.centerText]}>{option.label}</AppText>
        {!across && <View style={local.check}>{selected && <Icon name="check" size={19} />}</View>}
      </Action>;
    })}
  </View>;
}

export function HistoryFilterSheet({ value, months, years, onApply, onClose }: {
  value: HistoryFilters; months: string[]; years: string[]; onApply: (filters: HistoryFilters) => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const weekly = draft.cadence === 'Weekly';
  const options = weekly ? months.map(value => ({ value, label: dateText(value, { month: 'long', year: 'numeric' }) }))
    : years.map(value => ({ value, label: value }));
  return <Sheet title="Budget history filters" onClose={onClose}
    footer={<View style={local.footer}><Button label="Apply filters" onPress={() => onApply(draft)} /></View>}>
    <AppText variant="strong">Group by</AppText>
    <FilterOptions label="Budget history frequency" options={cadences.map(value => ({ value, label: value }))}
      value={draft.cadence} onChoose={cadence => setDraft(previous => ({ ...previous, cadence }))} segmented />
    <View style={local.scope}>
      {draft.cadence === 'Yearly' ? <AppText tone="muted">All years with recorded expenses</AppText> : <>
        <AppText variant="strong">{weekly ? 'Month' : 'Year'}</AppText>
        <FilterOptions label={weekly ? 'Budget month' : 'Budget year'} options={options}
          value={weekly ? draft.month : draft.year}
          onChoose={scope => setDraft(previous => ({ ...previous, [weekly ? 'month' : 'year']: scope }))} />
      </>}
    </View>
  </Sheet>;
}

export function SpendingFilterSheet({ value, periods, dates, earliest, today, weekStart, onApply, onClose }: {
  value: SpendingFilters; periods: Period[]; dates: DateRange; earliest: string; today: string; weekStart: WeekStart;
  onApply: (filters: SpendingFilters) => void; onClose: () => void;
}) {
  const first = dates.start < earliest ? earliest : dates.start;
  const [draft, setDraft] = useState<SpendingFilters>({ ...value, custom: { start: first, end: dates.end < first ? first : dates.end } });
  return <Sheet title="Spending report filters" onClose={onClose}
    footer={<View style={local.footer}><Button label="Apply filters" onPress={() => onApply(draft)} /></View>}>
    <AppText variant="strong">Period</AppText>
    <FilterOptions label="Report period" options={modes.map(value => ({ value, label: value === 'Custom' ? 'Custom dates' : value }))}
      value={draft.mode} onChoose={mode => setDraft(previous => ({ ...previous, mode }))} segmented />
    <View style={local.scope}>
      {draft.mode === 'Month' ? <>
        <AppText variant="strong">Month</AppText>
        <FilterOptions label="Report month" options={periods.map(period => ({ value: period.start, label: period.label }))}
          value={draft.month} onChoose={month => setDraft(previous => ({ ...previous, month }))} />
      </> : draft.mode === 'Custom' ? <ReportCalendar dates={draft.custom} earliest={earliest} today={today} weekStart={weekStart}
        onChange={custom => setDraft(previous => ({ ...previous, custom }))} />
        : <AppText variant="strong">{draft.mode === 'Year' ? today.slice(0, 4)
          : dateRangeLabel(weekRange(today, weekStart).start, weekRange(today, weekStart).end)}</AppText>}
    </View>
  </Sheet>;
}

const local = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.touch,
    borderRadius: radius.input, paddingHorizontal: space.sm, paddingVertical: space.xs },
  segments: { borderWidth: 1, borderRadius: radius.input, padding: space.xxs },
  across: { flexDirection: 'row' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.touch,
    borderRadius: radius.input, paddingHorizontal: space.xs, paddingVertical: space.xs },
  check: { width: 19 },
  scope: { gap: space.xs, paddingTop: space.md },
  footer: { paddingTop: space.md },
});
