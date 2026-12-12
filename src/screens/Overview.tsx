import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { SpendingTrend } from '../components/SpendingCharts';
import { BudgetSummary, CategoryProgress, ExpenseList } from '../components/TrackerWidgets';
import { Action, AppText, Divider, EmptyState, Screen, Section, Surface, styles } from '../components/ui';
import { cadenceRange, dateText, daysIn, inRange, sumCategories, total, type Cadence } from '../local/model';
import { savingsBudget } from '../local/savingsHistory';
import { useLedger } from '../local/ledger';
import { space } from '../theme/tokens';

export default function Overview() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const { budget, rules, expenses, today, weekStart } = useLedger();
  const [selectedCadence, setSelectedCadence] = useState<Cadence>();
  const cadence = selectedCadence ?? budget?.rule.cadence ?? 'Monthly';
  const period = cadenceRange(today, cadence, weekStart);
  const allocation = savingsBudget(rules, period, cadence);
  const matching = inRange(expenses, period.start, period.end);
  const spent = total(matching);
  const limit = allocation.limit;
  const partialBudget = limit !== null && !allocation.complete;
  const days = daysIn(today, period.end);
  const allowance = allocation.complete && days > 0 && limit !== null && limit > spent
    ? { amount: Math.floor((limit - spent) / days), days } : undefined;
  const breakdown = sumCategories(matching).filter(item => item.amount > 0).sort((a, b) => b.amount - a.amount);
  const recent = [...matching].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const twoColumns = width >= 840 && fontScale <= 1.3;
  return (
    <Screen title="Welcome back" subtitle={dateText(today, { weekday: 'long', month: 'long', day: 'numeric' })} greeting>
    <View style={{ flexDirection: twoColumns ? 'row' : 'column', alignItems: twoColumns ? 'flex-start' : 'stretch', gap: space.lg }}>
      <View style={twoColumns ? styles.flex : undefined}>
        <BudgetSummary spent={spent} limit={limit} start={period.start} end={period.end} estimated={allocation.estimated} partialBudget={partialBudget}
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
