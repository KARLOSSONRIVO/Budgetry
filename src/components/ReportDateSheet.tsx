import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { dateText, daysIn, monthPeriod, type WeekStart } from '../local/model';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { Sheet } from './SelectionSheet';
import { Action, AppText, Button, Icon, styles } from './ui';

export type ReportDates = { start: string; end: string };
const dateFields = ['start', 'end'] as const;
type DateField = typeof dateFields[number];
const labels = { start: 'Start date', end: 'End date' };
const week = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fullDate = { month: 'short', day: 'numeric', year: 'numeric' } as const;
const monthStart = (date: string) => date.slice(0, 7) + '-01';

function moveMonth(first: string, offset: number) {
  const date = new Date(first + 'T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + offset, 1);
  return date.toISOString().slice(0, 10);
}

export function ReportDateSheet({ dates, earliest, today, weekStart, onApply, onClose }: {
  dates: ReportDates; earliest: string; today: string; weekStart: WeekStart;
  onApply: (dates: ReportDates) => void; onClose: () => void;
}) {
  const first = dates.start < earliest ? earliest : dates.start;
  const [range, setRange] = useState({ start: first, end: dates.end < first ? first : dates.end });
  return <Sheet title="Custom period" onClose={onClose}
    footer={<View style={local.footer}><Button label="Apply dates" onPress={() => onApply(range)} /></View>}>
    <ReportCalendar dates={range} earliest={earliest} today={today} weekStart={weekStart} onChange={setRange} />
  </Sheet>;
}

export function ReportCalendar({ dates: range, earliest, today, weekStart, onChange }: {
  dates: ReportDates; earliest: string; today: string; weekStart: WeekStart; onChange: (dates: ReportDates) => void;
}) {
  const { palette } = useTheme();
  const [field, setField] = useState<DateField>('start');
  const [month, setMonth] = useState(() => monthStart(range.start));
  const minimum = field === 'start' ? earliest : range.start;
  const { end } = monthPeriod(month);
  const monday = weekStart === 'Monday' ? 1 : 0;
  const weekdays = [...week.slice(monday), ...week.slice(0, monday)];
  const leading = (new Date(month + 'T00:00:00Z').getUTCDay() + 7 - monday) % 7;
  const days = daysIn(month, end);
  const monthTitle = dateText(month, { month: 'long', year: 'numeric' });
  const canGoBack = month > monthStart(minimum);

  function show(next: DateField) {
    setField(next);
    setMonth(monthStart(range[next]));
  }

  function choose(date: string) {
    if (date < minimum) return;
    if (field === 'start') {
      onChange({ start: date, end: range.end < date ? date : range.end });
      setField('end');
    } else onChange({ ...range, end: date });
  }

  return <View style={local.calendar}>
    <View style={styles.inline}>
      {dateFields.map(key => <Action key={key} accessibilityState={{ selected: field === key }}
        accessibilityLabel={`${labels[key]}, ${dateText(range[key], fullDate)}`} onPress={() => show(key)}
        style={[styles.flex, local.date, { borderColor: field === key ? palette.accent : palette.control,
          backgroundColor: field === key ? palette.selected : palette.surface }]}>
        <AppText variant="meta" tone={field === key ? 'accent' : 'muted'}>{labels[key]}</AppText>
        <AppText variant="strong">{dateText(range[key], fullDate)}</AppText>
      </Action>)}
    </View>
    <View style={styles.between}>
      <Action accessibilityLabel="Previous month" accessibilityState={{ disabled: !canGoBack }} disabled={!canGoBack}
        onPress={() => setMonth(previous => moveMonth(previous, -1))} style={local.navigate}>
        <Icon name="chevron-left" color={canGoBack ? palette.ink : palette.control} />
      </Action>
      <AppText variant="strong" accessibilityRole="header" accessibilityLiveRegion="polite"
        style={[styles.flex, styles.centerText]}>{monthTitle}</AppText>
      <Action accessibilityLabel="Next month" onPress={() => setMonth(previous => moveMonth(previous, 1))} style={local.navigate}>
        <Icon name="chevron-right" color={palette.ink} />
      </Action>
    </View>
    <View style={local.grid}>
      <View style={local.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {weekdays.map(day => <AppText key={day} variant="meta" tone="muted" style={[styles.flex, styles.centerText]}>{day}</AppText>)}
      </View>
      {Array.from({ length: Math.ceil((leading + days) / 7) }, (_, row) =>
        <View style={local.week} key={row}>
          {Array.from({ length: 7 }, (_, column) => {
            const day = row * 7 + column - leading + 1;
            if (day < 1 || day > days) return <View key={column} style={styles.flex} />;
            const date = month.slice(0, 8) + String(day).padStart(2, '0');
            const disabled = date < minimum;
            const start = date === range.start;
            const finish = date === range.end;
            const selected = start || finish;
            const inRange = date >= range.start && date <= range.end;
            const description = dateText(date, { ...fullDate, weekday: 'long', month: 'long' });
            return <View key={column} style={[styles.flex, local.cell, inRange && {
              backgroundColor: palette.selected, borderTopLeftRadius: start ? radius.round : 0,
              borderBottomLeftRadius: start ? radius.round : 0, borderTopRightRadius: finish ? radius.round : 0,
              borderBottomRightRadius: finish ? radius.round : 0,
            }]}>
              <Action accessibilityLabel={description} accessibilityState={{ disabled, selected }} disabled={disabled}
                onPress={() => choose(date)} style={[local.day, selected && { backgroundColor: palette.action },
                  !selected && date === today && { borderColor: palette.accent, borderWidth: StyleSheet.hairlineWidth }]}>
                <AppText variant="supporting" style={selected ? { color: palette.onAction } : disabled ? local.disabled : undefined}>{day}</AppText>
              </Action>
            </View>;
          })}
        </View>)}
    </View>
    <AppText variant="meta" tone="muted">
      {field === 'start' ? `Choose a start date on or after ${dateText(earliest, fullDate)}.` : 'Choose an end date on or after the start date.'}
    </AppText>
  </View>;
}

const local = StyleSheet.create({
  calendar: { gap: space.xs },
  date: { borderWidth: 1, borderRadius: radius.input, paddingHorizontal: space.sm, paddingVertical: space.xs },
  navigate: { width: space.touch, height: space.touch, alignItems: 'center', justifyContent: 'center' },
  grid: { gap: space.xxs },
  week: { flexDirection: 'row', alignItems: 'center' },
  cell: { alignItems: 'center' },
  day: { alignItems: 'center', justifyContent: 'center', width: '100%', maxWidth: space.touch,
    minHeight: 40, paddingVertical: space.xxs, borderRadius: radius.round },
  disabled: { opacity: 0.38 },
  footer: { gap: space.xs },
});
