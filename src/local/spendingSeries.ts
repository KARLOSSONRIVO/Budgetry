import { daysIn, weekRange, type Expense, type WeekStart } from './model';

export type DateRange = { start: string; end: string };
export type SpendingBucket = DateRange & { amount: number };

const dayMs = 86400000;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export function spendingSeries(expenses: readonly Expense[], range: DateRange, weekStart: WeekStart = 'Monday') {
  const span = daysIn(range.start, range.end);
  const buckets: SpendingBucket[] = [];
  const end = Date.parse(range.end);
  let start = Date.parse(range.start);
  const interval = span <= 14 ? 'day' : span <= 62 ? 'week' : 'month';
  if (interval === 'week') start = Date.parse(weekRange(range.start, weekStart).start);
  const firstMonth = new Date(start);
  const lastMonth = new Date(end);
  const months = (lastMonth.getUTCFullYear() - firstMonth.getUTCFullYear()) * 12
    + lastMonth.getUTCMonth() - firstMonth.getUTCMonth() + 1;
  const monthStep = Math.max(1, Math.ceil(months / 12));

  while (start <= end) {
    let next: number;
    if (interval === 'month') {
      const nextMonth = new Date(start);
      next = nextMonth.setUTCMonth(nextMonth.getUTCMonth() + monthStep, 1);
    } else {
      next = start + (interval === 'day' ? 1 : 7) * dayMs;
    }
    buckets.push({ start: isoDay(start), end: isoDay(interval === 'week' ? next - dayMs : Math.min(next - dayMs, end)), amount: 0 });
    start = next;
  }

  for (const expense of expenses) {
    if (expense.date < range.start || expense.date > range.end) continue;
    const bucket = buckets.find(item => expense.date >= item.start && expense.date <= item.end);
    if (bucket) bucket.amount += expense.amount;
  }

  const label = interval === 'day' ? 'Daily totals'
    : interval === 'week' ? 'Weekly totals'
    : monthStep === 1 ? 'Monthly totals' : `${monthStep}-month totals`;
  return { buckets, label };
}

export function spendingAxisMaximum(value: number) {
  if (value <= 0) return 0;
  const step = 10 ** Math.floor(Math.log10(value));
  const normalized = value / step;
  return (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * step;
}

