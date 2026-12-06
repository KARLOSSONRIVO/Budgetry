import type { Category, CategoryColor, CategoryStyle } from '../local/model';
import type { Palette } from './tokens';

export const categoryColorOptions: readonly { value: CategoryColor; label: string; fill: string; ink: string; surface: string }[] = [
  { value: 'green', label: 'Green', fill: '#1B8366', ink: '#12634D', surface: '#DDEFE5' },
  { value: 'leaf', label: 'Light green', fill: '#57C478', ink: '#236644', surface: '#DDF1E3' },
  { value: 'mint', label: 'Mint', fill: '#9FD8C5', ink: '#266551', surface: '#E0F2EC' },
  { value: 'gold', label: 'Gold', fill: '#E9AE0B', ink: '#795019', surface: '#F7E9D4' },
  { value: 'blue', label: 'Blue', fill: '#6BA8E5', ink: '#2F5F86', surface: '#E0EDF7' },
  { value: 'purple', label: 'Purple', fill: '#B398DF', ink: '#624781', surface: '#ECE5F5' },
  { value: 'rose', label: 'Rose', fill: '#DE8DB4', ink: '#893E63', surface: '#F9E4EF' },
  { value: 'orange', label: 'Orange', fill: '#EDA066', ink: '#874619', surface: '#FBE9D9' },
  { value: 'red', label: 'Red', fill: '#E78B83', ink: '#963F38', surface: '#FBE5E2' },
  { value: 'gray', label: 'Gray', fill: '#777777', ink: '#4E655A', surface: '#E8ECE9' },
];

export const legacyCategoryColor: Record<CategoryStyle, CategoryColor> = {
  groceries: 'leaf', dining: 'gold', transport: 'green', home: 'mint', other: 'gray',
};

export function categoryAppearance(category: Pick<Category, 'style' | 'color'>, palette: Palette) {
  const selected = categoryColorOptions.find(item => item.value === category.color);
  if (!selected) {
    const [background, icon] = palette.category[category.style];
    const [fill, onFill] = palette.expenseShares[category.style];
    return { background, icon, fill, onFill };
  }
  const dark = palette.background === '#000000';
  return { background: dark ? palette.selected : selected.surface, icon: dark ? selected.fill : selected.ink,
    fill: selected.fill, onFill: selected.value === 'green' ? '#FFFFFF' : '#111111' };
}
