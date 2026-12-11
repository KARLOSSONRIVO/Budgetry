import { budgetAt, cadenceRange, dateRangeLabel, dateText, dayAfter, daysIn, inRange, monthPeriod,
  previousDay, total, weekRange, type BudgetRule, type Cadence, type DateRange, type Expense, type WeekStart } from './model';

export type SavingsStatus = 'Under budget' | 'Overspent' | 'On budget' | 'Budget left' | 'No expenses' | 'No budget' | 'Partial budget' | 'Upcoming';
export type SavingsRow = DateRange & {
  label: string; tile: string; detail: string; spent: number; limit: number | null;
  balance: number | null; estimated: boolean; status: SavingsStatus; ongoing: boolean;
};

export function savingsBudget(rules: BudgetRule[], range: DateRange, cadence: Cadence) {
  let limit = 0n, covered = 0, estimated = false;
  const ordered = [...rules].sort((a, b) => a.effective.localeCompare(b.effective));
  for (let date = range.start; date <= range.end;) {
    const assigned = budgetAt(ordered, date);
    if (!assigned) {
      const first = ordered.find(rule => rule.effective > date);
      if (!first || first.effective > range.end) break;
      date = first.effective;
      continue;
    }
    const end = assigned.period.end < range.end ? assigned.period.end : range.end;
    const length = BigInt(daysIn(assigned.period.start, assigned.period.end));
    const before = BigInt(daysIn(assigned.period.start, date) - 1);
    const through = BigInt(daysIn(assigned.period.start, end));
    // Allocate cumulative centavos so adjacent partial weeks reconcile with their month.
    limit += BigInt(assigned.rule.limit) * through / length - BigInt(assigned.rule.limit) * before / length;
    covered += daysIn(date, end);
    estimated ||= date !== assigned.period.start || end !== assigned.period.end || assigned.rule.cadence !== cadence;
    date = dayAfter(end);
  }
  return { limit: covered ? Number(limit) : null, complete: covered === daysIn(range.start, range.end), estimated };
}

export function savingsHistory(expenses: Expense[], rules: BudgetRule[], today: string, weekStart: WeekStart,
  cadence: Cadence, anchor: string): SavingsRow[] {
  const ranges: (DateRange & { label: string; tile: string; detail: string })[] = [];
  if (cadence === 'Weekly') {
    const month = monthPeriod(anchor);
    for (let start = month.start; start <= month.end;) {
      const assigned = budgetAt(rules, start);
      const week = weekRange(start, assigned?.rule.weekStart ?? weekStart);
      let end = week.end < month.end ? week.end : month.end;
      if (assigned?.next && assigned.next.weekStart !== assigned.rule.weekStart && assigned.next.effective <= end) {
        end = previousDay(assigned.next.effective);
      }
      const partial = start !== week.start || end !== week.end;
      const index = ranges.length + 1;
      ranges.push({ start, end, label: `Week ${index}`, tile: String(index).padStart(2, '0'),
        detail: `${dateRangeLabel(start, end)}${partial ? ' · Partial week' : ''}` });
      start = dayAfter(end);
    }
  } else if (cadence === 'Monthly') {
    for (let month = 1; month <= 12; month++) {
      const period = monthPeriod(`${anchor.slice(0, 4)}-${String(month).padStart(2, '0')}-01`);
      ranges.push({ ...period, tile: dateText(period.start, { month: 'short' }), detail: '',
        label: dateText(period.start, { month: 'long' }) });
    }
  } else {
    const years = [...new Set(expenses.map(expense => expense.date.slice(0, 4)))].sort().reverse();
    for (const year of years) {
      const range = cadenceRange(year + '-01-01', 'Yearly', weekStart);
      ranges.push({ ...range, label: year, tile: year.slice(2), detail: dateRangeLabel(range.start, range.end) });
    }
  }
  return ranges.map(range => {
    const records = inRange(expenses, range.start, range.end);
    const spent = total(records);
    const budget = savingsBudget(rules, range, cadence);
    const ongoing = range.start <= today && range.end >= today;
    const balance = budget.complete && budget.limit !== null ? budget.limit - spent : null;
    const status: SavingsStatus = range.start > today ? 'Upcoming' : !records.length ? 'No expenses'
      : budget.limit === null ? 'No budget' : !budget.complete ? 'Partial budget'
      : balance! < 0 ? 'Overspent' : balance === 0 ? 'On budget' : ongoing ? 'Budget left' : 'Under budget';
    return { ...range, spent, limit: budget.limit, balance, status, ongoing,
      estimated: budget.estimated };
  });
}

export function savingsMonths(expenses: Expense[], rules: BudgetRule[], today: string) {
  const earliest = [...expenses.map(item => item.date), ...rules.map(rule => rule.effective), today].sort()[0];
  const months: string[] = [];
  for (let start = monthPeriod(earliest).start; start <= today; start = dayAfter(monthPeriod(start).end)) months.push(start);
  return months.reverse();
}
