import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Dropdown, type DropdownOption } from '../components/Dropdown';
import { categoryIconName } from '../components/categoryIcons';
import { ExpenseCategoryCard, SpendingTrend } from '../components/SpendingCharts';
import { ExpenseList, PeriodButton } from '../components/TrackerWidgets';
import { Action, AppText, EmptyState, Icon, Screen, styles } from '../components/ui';
import { inRange, money, total } from '../local/model';
import { useLedger } from '../local/ledger';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space, type } from '../theme/tokens';

export default function Expenses() {
  const router = useRouter();
  const { palette } = useTheme();
  const { expenses, periods, categories, category } = useLedger();
  const categoryOptions: DropdownOption<string>[] = [
    { value: 'all', label: 'All categories', icon: 'list' },
    ...categories.filter(item => !item.archived || expenses.some(expense => expense.category === item.id))
      .map(item => ({ value: item.id, label: item.label, icon: categoryIconName(item.label) })),
  ];
  const [selectedStart, setSelectedStart] = useState<string>();
  const [query, setQuery] = useState('');
  const [selectedCategory, setFilter] = useState('all');
  const filter = categoryOptions.some(item => item.value === selectedCategory) ? selectedCategory : 'all';
  const period = periods.find(item => item.start === selectedStart) ?? periods[0];
  const matching = inRange(expenses, period.start, period.end);
  const phrase = query.trim().toLocaleLowerCase();
  const hasFilters = filter !== 'all' || phrase !== '';
  const filtered = matching.filter(item => (filter === 'all' || filter === item.category) &&
    `${item.merchant} ${item.notes} ${category(item.category).label}`.toLocaleLowerCase().includes(phrase))
    .sort((a, b) => b.date.localeCompare(a.date));
  const reset = () => { setQuery(''); setFilter('all'); };

  return <Screen title="Expenses" limit={760}>
    <View style={{ gap: space.sm }}>
      <View style={[styles.inline, local.search, { backgroundColor: palette.surface, borderColor: palette.control }]}>
        <Icon name="search" color={palette.muted} size={19} />
        <TextInput accessibilityLabel="Search expenses" value={query} onChangeText={setQuery} placeholder="Search expenses"
          placeholderTextColor={palette.muted} selectionColor={palette.accent} returnKeyType="search"
          style={[type.body, styles.flex, { color: palette.ink, minHeight: space.control }]} />
        {query !== '' && <Action accessibilityLabel="Clear search" onPress={() => setQuery('')} style={local.clear}><Icon name="x" size={18} /></Action>}
      </View>
      <ExpenseCategoryCard expenses={matching} periodControl={<PeriodButton period={period} onChoose={setSelectedStart} compact />} />
    </View>
    <View style={{ gap: space.xs }}>
      <View style={styles.between}>
        <AppText variant="heading" accessibilityRole="header" style={styles.flex}>Expense history</AppText>
        <Dropdown compact label="Filter by category" options={categoryOptions} value={filter} onChoose={setFilter} />
      </View>
      {hasFilters && filtered.length > 0 && <AppText variant="supporting" tone="muted">
        {money(total(filtered), true)} across {filtered.length} matching {filtered.length === 1 ? 'expense' : 'expenses'}
      </AppText>}
    </View>
    {filtered.length > 0 ? <ExpenseList expenses={filtered} /> : matching.length > 0
      ? <EmptyState icon="search" title="No matching expenses" message="Try a different merchant, note, or category." action="Reset filters" onPress={reset} />
      : <EmptyState icon="list" title="No expenses in this period" message="Add an expense to build your spending history." action="Add expense" onPress={() => router.push('/expense')} />}
    {filtered.length > 0 && <SpendingTrend expenses={filtered} range={period}
      title={hasFilters ? 'Filtered spending over time' : 'Spending over time'} />}
  </Screen>;
}

const local = StyleSheet.create({
  search: { borderRadius: radius.input, borderWidth: 1, paddingLeft: space.md, paddingRight: space.xxs },
  clear: { minWidth: space.touch, minHeight: space.touch, alignItems: 'center', justifyContent: 'center' },
});
