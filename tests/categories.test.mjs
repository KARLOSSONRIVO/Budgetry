import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const stamp = '2026-12-06T00:00:00.000Z';
const cryptoAdapter = {
  randomUUID: crypto.randomUUID, getRandomBytesAsync: crypto.randomBytes,
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: (algorithm, text) => crypto.createHash(algorithm).update(text).digest('hex'),
  AESEncryptionKey: { import: input => Buffer.from(input) },
  AESSealedData: { fromCombined: input => Buffer.from(input, 'base64') },
  aesEncryptAsync: (input, key, { additionalData }) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(additionalData);
    const bytes = Buffer.concat([cipher.update(input), cipher.final()]);
    return { combined: () => Buffer.concat([iv, bytes, cipher.getAuthTag()]).toString('base64') };
  },
  aesDecryptAsync: (input, key, { additionalData }) => {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, input.subarray(0, 12));
    decipher.setAAD(additionalData);
    decipher.setAuthTag(input.subarray(-16));
    return Buffer.concat([decipher.update(input.subarray(12, -16)), decipher.final()]);
  },
};

function harness(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const modules = new Map();
  const adapter = {
    execAsync: async sql => db.exec(sql),
    getFirstAsync: async (sql, ...params) => db.prepare(sql).get(...params) ?? null,
    getAllAsync: async (sql, ...params) => db.prepare(sql).all(...params),
    runAsync: async (sql, ...params) => db.prepare(sql).run(...params),
    withTransactionAsync: async work => {
      db.exec('BEGIN');
      try { await work(); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    closeAsync: async () => {},
  };
  function load(file) {
    const resolved = path.resolve(file);
    if (modules.has(resolved)) return modules.get(resolved);
    const output = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} };
    const dependencies = name => name === 'expo-sqlite' ? { openDatabaseAsync: async () => adapter }
      : name === 'expo-crypto' ? cryptoAdapter
      : name.startsWith('.') ? load(path.resolve(path.dirname(resolved), name + '.ts')) : require(name);
    new Function('require', 'exports', 'module', output)(dependencies, module.exports, module);
    modules.set(resolved, module.exports);
    return module.exports;
  }
  return { db, load, reopen: () => { modules.delete(path.resolve('src/local/repository.ts')); return load('src/local/repository.ts'); } };
}

test('common categories are available once and stay renamed or archived after reopening', async t => {
  const { load, reopen } = harness(t);
  const repo = load('src/local/repository.ts');
  const initial = await repo.loadRecords();
  assert.equal(initial.categories.length, 9);
  assert.deepEqual(initial.expenses, []);
  for (const label of ['Food', 'Commute', 'Groceries', 'Essentials', 'Other']) {
    assert.ok(initial.categories.some(item => item.label === label && item.color));
  }
  await repo.storeCategory('Lunch', 'default-food', 'blue');
  await repo.archiveCategory('default-commute', true);
  const records = await reopen().loadRecords();
  assert.equal(records.categories.length, 9);
  assert.equal(records.categories.find(item => item.id === 'default-food').label, 'Lunch');
  assert.equal(records.categories.find(item => item.id === 'default-food').color, 'blue');
  assert.equal(records.categories.find(item => item.id === 'default-commute').archived, 1);
});

test('version 1 upgrade preserves expenses and existing category aliases, including archived categories', async t => {
  const { db, load, reopen } = harness(t);
  const repo = load('src/local/repository.ts');
  await repo.loadRecords();
  db.exec(`DELETE FROM categories; DELETE FROM preferences;
    ALTER TABLE categories DROP COLUMN color; PRAGMA user_version = 1;`);
  const insert = db.prepare('INSERT INTO categories (id, label, style, archived, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)');
  insert.run('my-food', ' FOOD ', 'dining', 0, stamp, stamp);
  insert.run('my-transit', 'Transportation', 'transport', 1, stamp, stamp);
  db.prepare('INSERT INTO expenses (id, amount, merchant, category, date, notes, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run('my-expense', 12345, 'Lunch', 'my-food', '2026-12-06', '', stamp, stamp);
  const migrated = await reopen().loadRecords();
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 2);
  assert.equal(migrated.categories.length, 9);
  assert.ok(!migrated.categories.some(item => item.id === 'default-food' || item.id === 'default-commute'));
  assert.equal(migrated.categories.find(item => item.id === 'my-transit').archived, 1);
  assert.equal(migrated.categories.find(item => item.id === 'my-food').color, null);
  assert.equal(migrated.expenses[0].category, 'my-food');
  assert.equal(migrated.expenses[0].amount, 12345);
  assert.equal((await reopen().loadRecords()).categories.length, 9);
});

test('category color persists and an invalid color cannot partially rename a category', async t => {
  const { load, reopen } = harness(t);
  const repo = load('src/local/repository.ts');
  const { value: id } = await repo.storeCategory('Personal', undefined, 'purple');
  await assert.rejects(repo.storeCategory('Changed', id, 'invalid'), /Invalid category color/);
  const category = (await reopen().loadRecords()).categories.find(item => item.id === id);
  assert.equal(category.label, 'Personal');
  assert.equal(category.color, 'purple');
});

test('week-start choices persist immediately as pending rules without rewriting the active budget', async t => {
  const { db, load, reopen } = harness(t);
  const repo = load('src/local/repository.ts');
  const model = load('src/local/model.ts');
  await repo.loadRecords();
  const today = model.manilaDate();
  const period = model.weekRange(today, 'Monday');
  db.prepare('INSERT INTO budget_rules (effective, "limit", cadence, weekStart) VALUES (?, ?, ?, ?)')
    .run(period.start, 150000, 'Weekly', 'Monday');
  await repo.storeWeekStart('Sunday');
  const records = await reopen().loadRecords();
  const budget = model.budgetAt(records.rules, today);
  assert.equal(budget.rule.weekStart, 'Monday');
  assert.equal(budget.rule.limit, 150000);
  assert.deepEqual(budget.period, period);
  assert.equal(budget.next.weekStart, 'Sunday');
  assert.equal(budget.next.effective, model.dayAfter(period.end));
  await reopen().storeWeekStart('Monday');
  const reverted = await reopen().loadRecords();
  assert.equal(reverted.rules.length, 1);
  assert.equal(model.budgetAt(reverted.rules, today).next, undefined);
});

test('changing the week start retains an independently scheduled budget amount', async t => {
  const { db, load } = harness(t);
  const repo = load('src/local/repository.ts');
  const model = load('src/local/model.ts');
  await repo.loadRecords();
  const today = model.manilaDate();
  const period = model.weekRange(today, 'Monday');
  const insert = db.prepare('INSERT INTO budget_rules (effective, "limit", cadence, weekStart) VALUES (?, ?, ?, ?)');
  insert.run(period.start, 150000, 'Weekly', 'Monday');
  insert.run(model.dayAfter(period.end), 200000, 'Weekly', 'Monday');
  await repo.storeWeekStart('Sunday');
  const { records } = await repo.storeWeekStart('Monday');
  assert.equal(model.budgetAt(records.rules, today).next.limit, 200000);
  assert.equal(model.budgetAt(records.rules, today).next.weekStart, 'Monday');
});

test('backup and restore preserve category colors and do not repopulate intentionally empty backups', async t => {
  const { load, reopen } = harness(t);
  const repo = load('src/local/repository.ts');
  const backup = load('src/local/backup.ts');
  await repo.storeCategory('Food', 'default-food', 'purple');
  const records = JSON.parse(JSON.stringify(await repo.loadRecords()));
  const file = await backup.encryptBackup(records, 'test-password');
  const restored = (await backup.decryptBackup(file, 'test-password')).records;
  assert.deepEqual(restored, records);
  await repo.replaceRecords(restored);
  assert.equal((await reopen().loadRecords()).categories.find(item => item.id === 'default-food').color, 'purple');
  await repo.replaceRecords({ ...records, categories: [], expenses: [] });
  assert.equal((await reopen().loadRecords()).categories.length, 0);
});

test('older backups without colors remain readable, while unknown colors are rejected', async t => {
  const { load } = harness(t);
  const repo = load('src/local/repository.ts');
  const backup = load('src/local/backup.ts');
  const records = JSON.parse(JSON.stringify(await repo.loadRecords()));
  records.categories = records.categories.map(({ color, ...category }) => category);
  // Simulate the payload emitted by the previous application schema.
  repo.schemaVersion = 1;
  const oldFile = await backup.encryptBackup(records, 'test-password');
  repo.schemaVersion = 2;
  const restored = (await backup.decryptBackup(oldFile, 'test-password')).records;
  assert.equal(restored.categories.length, records.categories.length);
  assert.ok(restored.categories.every(item => item.color === null));
  records.categories[0].color = 'unknown';
  const invalidFile = await backup.encryptBackup(records, 'test-password');
  await assert.rejects(backup.decryptBackup(invalidFile, 'test-password'), /invalid records/);
});

test('selected chart fill is stable in both themes and legacy categories retain their previous colors', t => {
  const { load } = harness(t);
  const { light, dark } = load('src/theme/tokens.ts');
  const { categoryAppearance, categoryColorOptions } = load('src/theme/categoryColors.ts');
  for (const option of categoryColorOptions) {
    for (const palette of [light, dark]) {
      assert.equal(categoryAppearance({ style: 'other', color: option.value }, palette).fill, option.fill);
    }
  }
  assert.equal(categoryAppearance({ style: 'transport' }, light).fill, light.expenseShares.transport[0]);
  assert.equal(categoryAppearance({ style: 'transport' }, dark).fill, dark.expenseShares.transport[0]);
});
