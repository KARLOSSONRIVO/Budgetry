export const categoryStyles = ['other', 'groceries', 'dining', 'transport', 'home'] as const;
export type CategoryStyle = typeof categoryStyles[number];
export type CategoryKey = string;
export const categoryColors = ['green', 'leaf', 'mint', 'gold', 'blue', 'purple', 'rose', 'orange', 'red', 'gray'] as const;
export type CategoryColor = typeof categoryColors[number];
type RecordDates = { createdAt: string; updatedAt: string };
export type Category = RecordDates & { id: CategoryKey; label: string; style: CategoryStyle; color?: CategoryColor | null; archived: number };
export type Expense = RecordDates & { id: string; amount: number; merchant: string; category: CategoryKey; date: string; notes: string };
export type DraftExpense = Omit<Expense, 'id' | 'date' | keyof RecordDates>;
export type DateRange = { start: string; end: string };
export type Period = DateRange & { label: string };
export type Cadence = 'Weekly' | 'Monthly' | 'Yearly';
export type Budget = { limit: number; cadence: Cadence };
export type WeekStart = 'Monday' | 'Sunday';
export type ThemeChoice = 'Light' | 'Dark' | 'System';
export type BudgetRule = Budget & { effective: string; weekStart: WeekStart };
export const maxAmount = 99999999999;
const wholePeso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0, minimumFractionDigits: 0 });
const exactPeso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
export const money = (minor: number, exact = false) => (exact || minor % 100 !== 0 ? exactPeso : wholePeso).format(minor / 100);
export const total = (expenses: Expense[]) => expenses.reduce((sum, item) => sum + item.amount, 0);
export const inRange = (expenses: Expense[], start: string, end: string) => expenses.filter(item => item.date >= start && item.date <= end);
export function sumCategories(expenses: Expense[]) {
  const amounts = new Map<CategoryKey, number>();
  for (const { category, amount } of expenses) amounts.set(category, (amounts.get(category) ?? 0) + amount);
  return [...amounts].map(([key, amount]) => ({ key, amount }));
}

export function parseAmount(text: string) {
  const value = text.trim();
  if (!/^\d{1,9}([.,]\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split(/[.,]/);
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function dateText(value: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat('en-PH', { ...options, timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`));
}

export const rangeText = (start: string, end: string) => `${dateText(start)} – ${dateText(end)}`;

export function dateRangeLabel(start: string, end: string) {
  const [startYear, startMonth, startDay] = start.split('-');
  const [endYear, endMonth, endDay] = end.split('-');
  const from = `${dateText(start, { month: 'short' })} ${Number(startDay)}`;
  if (start === end) return `${from}, ${startYear}`;
  if (startYear === endYear && startMonth === endMonth) return `${from}–${Number(endDay)}, ${endYear}`;
  const to = `${dateText(end, { month: 'short' })} ${Number(endDay)}, ${endYear}`;
  return `${startYear === endYear ? from : `${from}, ${startYear}`} – ${to}`;
}

export const dayMilliseconds = 86400000;
export const daysIn = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / dayMilliseconds) + 1;

const manilaFormatter = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function manilaDate(now = new Date()) {
  const parts = manilaFormatter.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)!.value;
  return [part('year'), part('month'), part('day')].join('-');
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);
export const dayAfter = (date: string) => isoDay(new Date(Date.parse(date) + dayMilliseconds));

export function monthPeriod(date: string): Period {
  const start = date.slice(0, 7) + '-01';
  const end = new Date(start + 'T00:00:00Z');
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { start, end: isoDay(end), label: dateText(start, { month: 'long', year: 'numeric' }) };
}

export function weekRange(today: string, weekStart: WeekStart) {
  const day = new Date(today + 'T00:00:00Z');
  const offset = (day.getUTCDay() - (weekStart === 'Monday' ? 1 : 0) + 7) % 7;
  day.setUTCDate(day.getUTCDate() - offset);
  const start = isoDay(day);
  day.setUTCDate(day.getUTCDate() + 6);
  return { start, end: isoDay(day) };
}

export function cadenceRange(date: string, cadence: Cadence, weekStart: WeekStart): DateRange {
  switch (cadence) {
    case 'Weekly': return weekRange(date, weekStart);
    case 'Monthly': {
      const { start, end } = monthPeriod(date);
      return { start, end };
    }
    case 'Yearly': {
      const year = date.slice(0, 4);
      return { start: `${year}-01-01`, end: `${year}-12-31` };
    }
  }
}

export function overviewBudget(today: string, weekStart: WeekStart, budget: Budget, cadence: Cadence, assignedPeriod?: DateRange) {
  const range = cadenceRange(today, cadence, weekStart);
  if (cadence === budget.cadence) {
    return { ...(assignedPeriod ?? range), limit: budget.limit, estimated: false };
  }

  // Accumulate the exact fractions before rounding down to whole centavos.
  let numerator = 0n;
  let denominator = 1n;
  for (let start = range.start; start <= range.end;) {
    const source = cadenceRange(start, budget.cadence, weekStart);
    const end = source.end < range.end ? source.end : range.end;
    const days = daysIn(start, end);
    const periodDays = daysIn(source.start, source.end);
    if (days === periodDays) numerator += denominator;
    else {
      numerator = numerator * BigInt(periodDays) + BigInt(days) * denominator;
      denominator *= BigInt(periodDays);
    }
    start = dayAfter(end);
  }

  return { ...range, limit: Number(BigInt(budget.limit) * numerator / denominator), estimated: true };
}



export function budgetAt(rules: BudgetRule[], date: string) {
  const nextIndex = rules.findIndex(rule => rule.effective > date);
  const next = rules[nextIndex];
  const rule = rules[(nextIndex < 0 ? rules.length : nextIndex) - 1];
  if (!rule) return null;
  const calendar = cadenceRange(date, rule.cadence, rule.weekStart);
  const start = rule.effective > calendar.start ? rule.effective : calendar.start;
  const end = next && next.effective <= calendar.end ? previousDay(next.effective) : calendar.end;
  return { rule, period: { start, end }, next };
}

export const previousDay = (date: string) => isoDay(new Date(Date.parse(date) - dayMilliseconds));

