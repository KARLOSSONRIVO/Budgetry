import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { budgetAt, dayAfter, dayMilliseconds, manilaDate, monthPeriod, type Budget, type Category, type DraftExpense,
  type CategoryColor, type Expense, type ThemeChoice, type WeekStart } from './model';
import { archiveCategory, removeExpense, replaceRecords, storeBudget, storeCategory,
  storeExpense, storeTheme, storeWeekStart, type LedgerState, type LocalRecords } from './repository';

type Ledger = ReturnType<typeof useLocalLedger>;
const Context = createContext<Ledger | null>(null);

function useLocalLedger(initial: LedgerState) {
  const [records, setRecords] = useState(initial);
  const [today, setToday] = useState(manilaDate);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refreshDay() {
      clearTimeout(timer);
      const now = new Date();
      const date = manilaDate(now);
      setToday(date);
      timer = setTimeout(refreshDay, Math.max(1, Date.parse(date + 'T00:00:00+08:00') + dayMilliseconds - now.getTime()));
    }
    refreshDay();
    const app = AppState.addEventListener('change', state => { if (state === 'active') refreshDay(); });
    return () => { clearTimeout(timer); app.remove(); };
  }, []);

  async function commit<T>(operation: Promise<{ value: T; records: LedgerState }>) {
    try {
      const result = await operation;
      setRecords(result.records);
      return result.value;
    } finally {
      setToday(manilaDate());
    }
  }

  const budget = budgetAt(records.rules, today);
  // Calendar views apply the choice now; assigned budget periods keep their original rules.
  const weekStart = budget?.next?.weekStart ?? budget?.rule.weekStart ?? records.weekStart;
  const currentMonth = monthPeriod(today);
  const months = new Set(records.expenses.map(expense => expense.date.slice(0, 7) + '-01'));
  months.delete(currentMonth.start);
  const periods = [currentMonth, ...[...months].sort().reverse().map(monthPeriod)];
  const byCategory = new Map(records.categories.map(category => [category.id, category]));

  function category(id: string): Pick<Category, 'label' | 'style' | 'color'> {
    return byCategory.get(id) ?? { label: 'Unknown category', style: 'other' };
  }

  return {
    ...records, today, periods, budget, category,
    weekStart,
    nextBudgetDate: budget ? dayAfter(budget.period.end) : null,
    saveExpense: (draft: DraftExpense, id?: string): Promise<Expense> => commit(storeExpense(draft, id)),
    deleteExpense: (id: string) => commit(removeExpense(id)),
    saveBudget: (value: Budget, applyNow: boolean, effective: string) => commit(storeBudget(value, applyNow, effective)),
    setWeekStart: (value: WeekStart) => commit(storeWeekStart(value)),
    saveCategory: (name: string, id?: string, color?: CategoryColor) => commit(storeCategory(name, id, color)),
    setCategoryArchived: (id: string, archived: boolean) => commit(archiveCategory(id, archived)),
    saveTheme: (value: ThemeChoice) => commit(storeTheme(value)),
    restore: (candidate: LocalRecords) => commit(replaceRecords(candidate)),
  };
}

export function LedgerProvider({ initial, children }: { initial: LedgerState; children: ReactNode }) {
  const ledger = useLocalLedger(initial);
  return <Context.Provider value={ledger}>{children}</Context.Provider>;
}

export function useLedger() {
  const value = useContext(Context);
  if (!value) throw new Error('LedgerProvider is required');
  return value;
}
