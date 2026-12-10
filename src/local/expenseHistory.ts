import type { Expense } from './model';

export function expenseHistory(expenses: Expense[]) {
  return [...expenses]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}
