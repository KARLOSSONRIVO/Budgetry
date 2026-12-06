import type { Category, CategoryColor, CategoryStyle } from './model';

type DefaultCategory = { key: string; label: string; style: CategoryStyle; color: CategoryColor; aliases: readonly string[] };
export const defaultCategories: readonly DefaultCategory[] = [
  { key: 'food', label: 'Food', style: 'dining', color: 'gold', aliases: ['dining', 'meals', 'food & drinks', 'food and drinks'] },
  { key: 'commute', label: 'Commute', style: 'transport', color: 'blue', aliases: ['transport', 'transportation', 'transit', 'commuting'] },
  { key: 'groceries', label: 'Groceries', style: 'groceries', color: 'leaf', aliases: ['grocery', 'supermarket'] },
  { key: 'essentials', label: 'Essentials', style: 'home', color: 'green', aliases: ['essential'] },
  { key: 'bills', label: 'Bills & utilities', style: 'home', color: 'orange', aliases: ['bills', 'utilities', 'bills and utilities'] },
  { key: 'health', label: 'Health', style: 'other', color: 'rose', aliases: ['healthcare', 'medical'] },
  { key: 'education', label: 'Education', style: 'other', color: 'purple', aliases: ['school', 'tuition'] },
  { key: 'entertainment', label: 'Entertainment', style: 'other', color: 'mint', aliases: ['leisure'] },
  { key: 'other', label: 'Other', style: 'other', color: 'gray', aliases: ['others', 'misc', 'miscellaneous'] },
];

const normalized = (label: string) => label.trim().toLowerCase().replace(/\s+/g, ' ');

export function missingDefaultCategories(existing: Pick<Category, 'id' | 'label'>[]) {
  const labels = new Set(existing.map(item => normalized(item.label)));
  const ids = new Set(existing.map(item => item.id));
  return defaultCategories.filter(item => !ids.has(`default-${item.key}`) &&
    ![item.label, ...item.aliases].some(label => labels.has(normalized(label))));
}
