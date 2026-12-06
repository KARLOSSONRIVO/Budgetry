import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { randomUUID } from 'expo-crypto';
import {
  budgetAt, cadenceRange, categoryColors, categoryStyles, dayAfter, manilaDate, maxAmount, type Budget, type BudgetRule,
  type Category, type CategoryColor, type DraftExpense, type Expense, type ThemeChoice, type WeekStart,
} from './model';
import { missingDefaultCategories } from './defaultCategories';

export const schemaVersion = 2;
export type LocalRecords = {
  expenses: Expense[];
  categories: Category[];
  rules: BudgetRule[];
  theme: ThemeChoice;
  weekStart: WeekStart;
};
export type LedgerState = LocalRecords & { hasRecoveryCopy: boolean };

const schema = `
  CREATE TABLE categories (
    id TEXT PRIMARY KEY NOT NULL,
    label TEXT NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 50),
    style TEXT NOT NULL CHECK(style IN ('groceries', 'dining', 'transport', 'home', 'other')),
    color TEXT CHECK(color IS NULL OR color IN ('green', 'leaf', 'mint', 'gold', 'blue', 'purple', 'rose', 'orange', 'red', 'gray')),
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0, 1)),
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
  CREATE TABLE expenses (
    id TEXT PRIMARY KEY NOT NULL,
    amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND ${maxAmount}),
    currency TEXT NOT NULL DEFAULT 'PHP' CHECK(currency = 'PHP'),
    merchant TEXT NOT NULL CHECK(length(trim(merchant)) BETWEEN 1 AND 100),
    category TEXT NOT NULL REFERENCES categories(id),
    date TEXT NOT NULL,
    notes TEXT NOT NULL CHECK(length(notes) <= 500),
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
  CREATE INDEX expenses_by_date ON expenses(date DESC);
  CREATE TABLE budget_rules (
    effective TEXT PRIMARY KEY NOT NULL,
    "limit" INTEGER NOT NULL CHECK("limit" BETWEEN 1 AND ${maxAmount}),
    currency TEXT NOT NULL DEFAULT 'PHP' CHECK(currency = 'PHP'),
    cadence TEXT NOT NULL CHECK(cadence IN ('Weekly', 'Monthly', 'Yearly')),
    weekStart TEXT NOT NULL CHECK(weekStart IN ('Monday', 'Sunday'))
  );
  CREATE TABLE preferences (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  CREATE TABLE recovery_copy (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    snapshot TEXT NOT NULL
  );
`;

let connection: Promise<SQLiteDatabase> | undefined;

async function openLedger() {
  const db = await openDatabaseAsync('budget-tracking.sqlite');
  try {
    await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version;
    if (version === 0) {
      await db.withTransactionAsync(() => db.execAsync(schema + `PRAGMA user_version = ${schemaVersion};`));
    } else if (version === 1) {
      await db.withTransactionAsync(() => db.execAsync(`ALTER TABLE categories ADD COLUMN color TEXT
        CHECK(color IS NULL OR color IN ('green', 'leaf', 'mint', 'gold', 'blue', 'purple', 'rose', 'orange', 'red', 'gray'));
        PRAGMA user_version = ${schemaVersion};`));
    } else if (version !== schemaVersion) {
      throw new Error('Unsupported ledger version');
    }
    await db.withTransactionAsync(async () => {
      const seeded = await db.getFirstAsync("SELECT value FROM preferences WHERE key = 'defaultCategoriesV1'");
      if (seeded) return;
      const existing = await db.getAllAsync<Pick<Category, 'id' | 'label'>>('SELECT id, label FROM categories');
      const stamp = new Date().toISOString();
      for (const item of missingDefaultCategories(existing)) {
        await insertCategory(db, { id: `default-${item.key}`, label: item.label, style: item.style, color: item.color,
          archived: 0, createdAt: stamp, updatedAt: stamp });
      }
      await putPreference(db, 'defaultCategoriesV1', '1');
    });
    return db;
  } catch (error) {
    await db.closeAsync().catch(() => {});
    throw error;
  }
}

function database() {
  connection ??= openLedger().catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

// Serialize operations on this connection so a failed transaction cannot include another write.
let pending: Promise<unknown> = Promise.resolve();

function queue<T>(operation: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
  const result = pending.then(async () => operation(await database()));
  pending = result.catch(() => {});
  return result;
}

async function read(db: SQLiteDatabase): Promise<LocalRecords> {
  const [expenses, categories, rules, theme, weekStart] = await Promise.all([
    db.getAllAsync<Expense>('SELECT id, amount, merchant, category, date, notes, createdAt, updatedAt FROM expenses ORDER BY date DESC, createdAt DESC, id'),
    db.getAllAsync<Category>('SELECT id, label, style, color, archived, createdAt, updatedAt FROM categories ORDER BY label COLLATE NOCASE, id'),
    db.getAllAsync<BudgetRule>('SELECT effective, "limit", cadence, weekStart FROM budget_rules ORDER BY effective'),
    db.getFirstAsync<{ value: ThemeChoice }>("SELECT value FROM preferences WHERE key = 'theme'"),
    db.getFirstAsync<{ value: WeekStart }>("SELECT value FROM preferences WHERE key = 'weekStart'"),
  ]);
  return { expenses, categories, rules, theme: theme?.value ?? 'System', weekStart: weekStart?.value ?? 'Monday' };
}

export const loadRecords = () => queue(read);

async function readState(db: SQLiteDatabase): Promise<LedgerState> {
  const records = await read(db);
  const copy = await db.getFirstAsync<{ id: number }>('SELECT id FROM recovery_copy WHERE id = 1');
  return { ...records, hasRecoveryCopy: copy !== null };
}

export const loadLedger = () => queue(readState);

function write<T>(operation: (db: SQLiteDatabase) => Promise<T>) {
  return queue(async db => {
    let result!: { value: T; records: LedgerState };
    await db.withTransactionAsync(async () => {
      const value = await operation(db);
      result = { value, records: await readState(db) };
    });
    return result;
  });
}

const putPreference = (db: SQLiteDatabase, key: string, value: string) =>
  db.runAsync('INSERT INTO preferences (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);

const putRule = (db: SQLiteDatabase, rule: BudgetRule) => db.runAsync(
  `INSERT INTO budget_rules (effective, "limit", cadence, weekStart) VALUES (?, ?, ?, ?)
    ON CONFLICT(effective) DO UPDATE SET "limit" = excluded."limit", cadence = excluded.cadence, weekStart = excluded.weekStart`,
  rule.effective, rule.limit, rule.cadence, rule.weekStart,
);

export function validAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= maxAmount;
}

export const storeExpense = (draft: DraftExpense, id?: string) => write(async db => {
  const merchant = draft.merchant.trim();
  const notes = draft.notes.trim();
  if (!validAmount(draft.amount) || !merchant || merchant.length > 100 || notes.length > 500) {
    throw new Error('Invalid expense');
  }
  const existing = id ? await db.getFirstAsync<Pick<Expense, 'category' | 'date' | 'createdAt'>>('SELECT category, date, createdAt FROM expenses WHERE id = ?', id) : null;
  if (id && !existing) throw new Error('Expense no longer exists');
  const category = await db.getFirstAsync<Pick<Category, 'archived'>>('SELECT archived FROM categories WHERE id = ?', draft.category);
  if (!category || (category.archived && existing?.category !== draft.category)) throw new Error('Category unavailable');
  const now = new Date();
  const stamp = now.toISOString();
  const expense = { ...draft, merchant, notes, id: id ?? randomUUID(), date: existing?.date ?? manilaDate(now),
    createdAt: existing?.createdAt ?? stamp, updatedAt: stamp };
  if (id) {
    await db.runAsync('UPDATE expenses SET amount = ?, merchant = ?, category = ?, notes = ?, updatedAt = ? WHERE id = ?',
      expense.amount, merchant, expense.category, notes, stamp, id);
  } else {
    await insertExpense(db, expense);
  }
  return expense;
});

const insertExpense = (db: SQLiteDatabase, expense: Expense) => db.runAsync(
  'INSERT INTO expenses (id, amount, merchant, category, date, notes, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  expense.id, expense.amount, expense.merchant, expense.category, expense.date, expense.notes, expense.createdAt, expense.updatedAt,
);

export const removeExpense = (id: string) => write(db => db.runAsync('DELETE FROM expenses WHERE id = ?', id));

const insertCategory = (db: SQLiteDatabase, category: Category) =>
  db.runAsync('INSERT INTO categories (id, label, style, color, archived, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
    category.id, category.label, category.style, category.color ?? null, category.archived, category.createdAt, category.updatedAt);

export const storeCategory = (label: string, id?: string, color?: CategoryColor) => write(async db => {
  if (!label.trim() || label.trim().length > 50) throw new Error('Invalid category name');
  if (color !== undefined && !categoryColors.includes(color)) throw new Error('Invalid category color');
  label = label.trim();
  const stamp = new Date().toISOString();
  if (id) {
    const { changes } = await db.runAsync('UPDATE categories SET label = ?, color = COALESCE(?, color), updatedAt = ? WHERE id = ?', label, color ?? null, stamp, id);
    if (!changes) throw new Error('Category no longer exists');
    return id;
  }
  const count = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM categories');
  const category = { id: randomUUID(), label, style: categoryStyles[(count?.count ?? 0) % categoryStyles.length], color: color ?? 'green', archived: 0, createdAt: stamp, updatedAt: stamp };
  await insertCategory(db, category);
  return category.id;
});

export const archiveCategory = (id: string, archived: boolean) =>
  write(db => db.runAsync('UPDATE categories SET archived = ?, updatedAt = ? WHERE id = ?', Number(archived), new Date().toISOString(), id));

export const storeBudget = (budget: Budget, applyNow: boolean, expectedDate: string) => write(async db => {
  if (!validAmount(budget.limit)) throw new Error('Invalid budget amount');
  const today = manilaDate();
  const { rules, weekStart } = await read(db);
  const current = budgetAt(rules, today);
  const currentEdit = current && applyNow && budget.cadence === current.rule.cadence;
  const effective = !current ? cadenceRange(today, budget.cadence, weekStart).start
    : currentEdit ? current.period.start : dayAfter(current.period.end);
  if (effective !== expectedDate) throw new Error('The budget period changed');
  const starts = currentEdit ? current.rule.weekStart : current?.next?.weekStart ?? current?.rule.weekStart ?? weekStart;
  await putRule(db, { ...budget, effective, weekStart: starts });
});

export const storeWeekStart = (weekStart: WeekStart) => write(async db => {
  const { rules } = await read(db);
  const current = budgetAt(rules, manilaDate());
  if (!current) {
    await putPreference(db, 'weekStart', weekStart);
    return;
  }
  if (weekStart === (current.next?.weekStart ?? current.rule.weekStart)) return;
  const effective = dayAfter(current.period.end);
  const { cadence, limit } = current.next ?? current.rule;
  if (weekStart === current.rule.weekStart && cadence === current.rule.cadence && limit === current.rule.limit) {
    await db.runAsync('DELETE FROM budget_rules WHERE effective = ?', effective);
    return;
  }
  await putRule(db, { cadence, limit, effective, weekStart });
});

export const storeTheme = (theme: ThemeChoice) => write(db => putPreference(db, 'theme', theme));

export const loadRecoveryCopy = () => queue(async db => {
  const copy = await db.getFirstAsync<{ snapshot: string }>('SELECT snapshot FROM recovery_copy WHERE id = 1');
  return copy && JSON.parse(copy.snapshot) as { createdAt: string; records: LocalRecords };
});

export const replaceRecords = (candidate: LocalRecords) => write(async db => {
  const previous = await read(db);
  await db.runAsync('INSERT OR REPLACE INTO recovery_copy (id, snapshot) VALUES (1, ?)',
    JSON.stringify({ createdAt: new Date().toISOString(), records: previous }));
  await db.execAsync('DELETE FROM expenses; DELETE FROM categories; DELETE FROM budget_rules;');
  for (const category of candidate.categories) await insertCategory(db, category);
  for (const expense of candidate.expenses) await insertExpense(db, expense);
  for (const rule of candidate.rules) await putRule(db, rule);
  await putPreference(db, 'theme', candidate.theme);
  await putPreference(db, 'weekStart', candidate.weekStart);
});
