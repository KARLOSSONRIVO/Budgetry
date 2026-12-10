import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { categoryIconName } from '../components/categoryIcons';
import { Dropdown, type DropdownOption } from '../components/Dropdown';
import { ReportDateSheet, type ReportDates } from '../components/ReportDateSheet';
import { ExpenseRow } from '../components/TrackerWidgets';
import { Action, AppText, Divider, EmptyState, Icon, IconButton, styles } from '../components/ui';
import { expenseHistory } from '../local/expenseHistory';
import { useLedger } from '../local/ledger';
import { dateRangeLabel, dateText, inRange, monthPeriod, type Expense } from '../local/model';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';

export default function ExpenseHistory() {
  const router = useRouter();
  const { palette } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { expenses, categories, periods, today, weekStart } = useLedger();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedDates, setSelectedDates] = useState('all');
  const [custom, setCustom] = useState<ReportDates>({ start: periods[0].start, end: today });
  const [editingDates, setEditingDates] = useState(false);
  const list = useRef<FlatList<Expense>>(null);
  const categoryOptions: DropdownOption<string>[] = [
    { value: 'all', label: 'All categories', icon: 'list' },
    ...categories.filter(item => !item.archived || expenses.some(expense => expense.category === item.id))
      .map(item => ({ value: item.id, label: item.label, icon: categoryIconName(item.label) })),
  ];
  const categoryFilter = categoryOptions.some(item => item.value === selectedCategory) ? selectedCategory : 'all';
  const dateOptions: DropdownOption<string>[] = [
    { value: 'all', label: 'All dates', icon: 'calendar' },
    ...periods.map(item => ({ value: item.start, label: dateText(item.start, { month: 'short', year: 'numeric' }), icon: 'calendar' as const })),
    { value: 'custom', label: 'Custom dates', icon: 'sliders' },
  ];
  const dateFilter = dateOptions.some(item => item.value === selectedDates) ? selectedDates : 'all';
  const dates = dateFilter === 'custom' ? custom : periods.find(item => item.start === dateFilter);
  const matching = dates ? inRange(expenses, dates.start, dates.end) : expenses;
  const filtered = expenseHistory(matching.filter(item => categoryFilter === 'all' || item.category === categoryFilter));
  const hasFilters = categoryFilter !== 'all' || dateFilter !== 'all';
  const earliest = monthPeriod(expenses.reduce((first, item) => item.date < first ? item.date : first, today)).start;
  const padding = width >= 840 ? space.xl : width >= 600 ? space.lg : width < 360 ? space.md : space.gutter;
  const stackedFilters = width / fontScale < 350;
  const filterStyle = { backgroundColor: palette.surface, borderColor: palette.control, borderWidth: 1,
    borderRadius: radius.input, paddingHorizontal: space.sm };
  const scrollToTop = () => list.current?.scrollToOffset({ offset: 0, animated: false });
  const reset = () => { setSelectedCategory('all'); setSelectedDates('all'); scrollToTop(); };

  return <SafeAreaView style={[styles.flex, { backgroundColor: palette.background }]}>
    <FlatList ref={list} data={filtered} keyExtractor={item => item.id}
      contentContainerStyle={{ width: '100%', maxWidth: 760 + padding * 2, alignSelf: 'center', paddingHorizontal: padding,
        paddingTop: space.lg, paddingBottom: space.xl }}
      ListHeaderComponent={<View style={{ gap: space.md, marginBottom: space.sm }}>
        <View style={styles.header}>
          <IconButton name="arrow-left" label="Back to Expenses"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/expenses')} />
          <Icon name="list" size={24} />
          <AppText variant="title" accessibilityRole="header" style={styles.flex}>Expense history</AppText>
        </View>
        <View style={{ flexDirection: stackedFilters ? 'column' : 'row', gap: space.sm }}>
          <View style={[filterStyle, !stackedFilters && styles.flex]}>
            <Dropdown label="Filter by date" options={dateOptions} value={dateFilter}
              inlineLabel={dateOptions.find(item => item.value === dateFilter)!.label}
              onChoose={value => {
                if (value === 'custom') setEditingDates(true);
                else { setSelectedDates(value); scrollToTop(); }
              }} />
          </View>
          <View style={[filterStyle, !stackedFilters && styles.flex]}>
            <Dropdown label="Filter by category" options={categoryOptions} value={categoryFilter}
              inlineLabel={categoryOptions.find(item => item.value === categoryFilter)!.label}
              onChoose={value => { setSelectedCategory(value); scrollToTop(); }} />
          </View>
        </View>
        {dateFilter === 'custom' && <Action accessibilityLabel="Edit custom dates" onPress={() => setEditingDates(true)}
          style={[styles.inline, { minHeight: space.touch }]}>
          <Icon name="calendar" size={16} />
          <AppText variant="supporting" tone="accent" style={styles.flex}>{dateRangeLabel(custom.start, custom.end)}</AppText>
          <Icon name="chevron-down" size={16} />
        </Action>}
        {(filtered.length > 0 || hasFilters) && <View style={styles.between}>
          <AppText variant="supporting" tone="muted" style={styles.flex}>Newest first</AppText>
          {hasFilters && <Action accessibilityLabel="Reset filters" onPress={reset}
            style={{ minHeight: space.touch, justifyContent: 'center' }}>
            <AppText variant="supporting" tone="accent">Reset filters</AppText>
          </Action>}
        </View>}
      </View>}
      renderItem={({ item, index }) => <View style={{ backgroundColor: palette.surface,
        borderTopLeftRadius: index === 0 ? radius.card : 0, borderTopRightRadius: index === 0 ? radius.card : 0,
        borderBottomLeftRadius: index === filtered.length - 1 ? radius.card : 0,
        borderBottomRightRadius: index === filtered.length - 1 ? radius.card : 0, overflow: 'hidden' }}>
        {index > 0 && <View style={{ paddingHorizontal: space.md }}><Divider /></View>}
        <ExpenseRow item={item} />
      </View>}
      ListEmptyComponent={expenses.length > 0
        ? <EmptyState icon="search" title="No matching expenses" message="Try different dates or a category."
          action="Reset filters" onPress={reset} />
        : <EmptyState icon="list" title="No expenses yet" message="Add an expense to build your spending history."
          action="Add expense" onPress={() => router.push('/expense')} />}
      style={styles.flex} />
    {editingDates && <ReportDateSheet dates={custom} earliest={earliest} today={today} weekStart={weekStart}
      onClose={() => setEditingDates(false)} onApply={range => {
        setCustom(range); setSelectedDates('custom'); setEditingDates(false); scrollToTop();
      }} />}
  </SafeAreaView>;
}

