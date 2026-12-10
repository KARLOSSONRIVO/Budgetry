import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { ExpenseCategoryCard, SpendingTrend } from '../components/SpendingCharts';
import { ExpenseList, PeriodButton } from '../components/TrackerWidgets';
import { Action, AppText, EmptyState, Icon, Screen, styles } from '../components/ui';
import { inRange } from '../local/model';
import { expenseHistory } from '../local/expenseHistory';
import { useLedger } from '../local/ledger';
import { space } from '../theme/tokens';

export default function Expenses() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const stackedHistory = width / fontScale < 360;
  const { expenses, periods } = useLedger();
  const [selectedStart, setSelectedStart] = useState<string>();
  const period = periods.find(item => item.start === selectedStart) ?? periods[0];
  const matching = inRange(expenses, period.start, period.end);
  const filtered = expenseHistory(matching);

  return <Screen title="Expenses" icon="list" limit={760}>
    <ExpenseCategoryCard expenses={matching} periodControl={<PeriodButton period={period} onChoose={setSelectedStart} compact />} />
    <View style={{ gap: space.sm }}>
      <View style={[styles.between, stackedHistory && { flexDirection: 'column', alignItems: 'flex-start', gap: 0 }]}>
        <AppText variant="heading" accessibilityRole="header" style={!stackedHistory && styles.flex}>Expense history</AppText>
        <Action accessibilityLabel="View all history" onPress={() => router.push('/expense-history')}
          style={[styles.inline, { minHeight: space.touch }]}>
          <AppText variant="supporting" tone="accent">View all history</AppText>
          <Icon name="chevron-right" size={16} />
        </Action>
      </View>
      {filtered.length > 0 ? <ExpenseList expenses={filtered.slice(0, 5)} />
      : <EmptyState icon="list" title="No expenses in this period" message="Add an expense to build your spending history." action="Add expense" onPress={() => router.push('/expense')} />}
    </View>
    {filtered.length > 0 && <SpendingTrend expenses={filtered} range={period} title="Spending over time" />}
  </Screen>;
}
