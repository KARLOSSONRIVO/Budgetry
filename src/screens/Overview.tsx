import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { SpendingTrend } from '../components/SpendingCharts';
import { BudgetSummary, CategoryProgress, ExpenseList } from '../components/TrackerWidgets';
import { Action, AppText, Divider, EmptyState, Screen, Section, Status, Surface, styles } from '../components/ui';
import { cadenceRange, dateText, daysIn, inRange, overviewBudget, sumCategories, total, type Cadence } from '../local/model';
import { useLedger } from '../local/ledger';
import { space } from '../theme/tokens';

export default function Overview() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const { budget, expenses, today, weekStart } = useLedger();
  const [selectedCadence, setSelectedCadence] = useState<Cadence>();
  const cadence = selectedCadence ?? budget?.rule.cadence ?? 'Monthly';
  const period = budget ? overviewBudget(today, weekStart, budget.rule, cadence, budget.period)
    : { ...cadenceRange(today, cadence, weekStart), limit: null, estimated: false };
  const matching = inRange(expenses, period.start, period.end);
  const spent = total(matching);
  const limit = period.limit;
  const days = daysIn(today, period.end);
  const allowance = days > 0 && limit !== null && limit > spent ? { amount: Math.floor((limit - spent) / days), days } : undefined;
  const breakdown = sumCategories(matching).filter(item => item.amount > 0).sort((a, b) => b.amount - a.amount);
  const recent = [...matching].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const twoColumns = width >= 840 && fontScale <= 1.3;
  return (
    <Screen title={budget || expenses.length ? 'Welcome back' : 'Welcome'} subtitle={dateText(today, { weekday: 'long', month: 'long', day: 'numeric' })} greeting>
    <View style={{ gap: space.xs }}>
      <AppText variant="title" accessibilityRole="header">Overview</AppText>
      <View style={styles.between}>
        <Status icon="smartphone" style={styles.flex}>Stored on this device</Status>
      </View>
    </View>
    <View style={{ flexDirection: twoColumns ? 'row' : 'column', alignItems: twoColumns ? 'flex-start' : 'stretch', gap: space.lg }}>
      <View style={twoColumns ? styles.flex : undefined}>
        <BudgetSummary spent={spent} limit={limit} start={period.start} end={period.end} estimated={period.estimated}
          cadence={cadence} onChooseCadence={setSelectedCadence} allowance={allowance} onSetBudget={() => router.push('/budget-edit')} />
      </View>
      <View style={twoColumns ? styles.flex : undefined}>
        <Section title="Category spending">
          {breakdown.length === 0 ? <Surface><AppText variant="supporting" tone="muted">No category spending in this period.</AppText></Surface> : <Surface padded={false}>
            {breakdown.map(({ key, amount }, row) => <View key={key}>
              {row > 0 && <Divider />}
              <CategoryProgress category={key} amount={amount} spending={spent} />
            </View>)}
          </Surface>}
        </Section>
      </View>
    </View>
    <SpendingTrend expenses={matching} range={period} />
    <Section title="Recent expenses" trailing={recent.length > 0 && <Action onPress={() => router.navigate('/expenses')} style={{ minHeight: space.touch, justifyContent: 'center' }}><AppText variant="supporting" tone="accent">See all</AppText></Action>}>
      {recent.length > 0 ? <ExpenseList expenses={recent} /> :
        <EmptyState icon="list" title="No expenses in this period" message="Add an expense to start this period’s history." action="Add expense" onPress={() => router.push('/expense')} />}
    </Section>
    </Screen>
  );
}
