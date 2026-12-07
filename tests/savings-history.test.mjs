import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as model from '../src/local/model.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = ts.transpileModule(readFileSync('src/local/savingsHistory.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loaded = { exports: {} };
new Function('require', 'exports', 'module', source)(() => model, loaded.exports, loaded);
const { savingsHistory, savingsBudget, savingsMonths } = loaded.exports;
const rule = (effective, limit, cadence = 'Monthly', weekStart = 'Monday') => ({ effective, limit, cadence, weekStart });
const expense = (date, amount) => ({ date, amount });

test('weekly rows cover the whole month once, including leap days and partial weeks', () => {
  for (const month of ['2026-02-01', '2024-02-01', '2026-03-01']) {
    for (const weekStart of ['Monday', 'Sunday']) {
      const rows = savingsHistory([], [rule(month, 10001, 'Monthly', weekStart)], '2026-12-07', weekStart, 'Weekly', month);
      assert.equal(rows[0].start, month);
      assert.equal(rows.at(-1).end, model.monthPeriod(month).end);
      rows.slice(1).forEach((row, i) => assert.equal(row.start, model.dayAfter(rows[i].end)));
      assert.equal(rows.reduce((sum, row) => sum + row.limit, 0), 10001);
    }
  }
});

test('historical budgets are used instead of the current limit', () => {
  const rules = [rule('2026-01-01', 10000), rule('2026-02-01', 20000)];
  const rows = savingsHistory([expense('2026-01-15', 12000), expense('2026-02-01', 5000)], rules,
    '2026-03-10', 'Monday', 'Monthly', '2026-01-01');
  assert.equal(rows.length, 12);
  assert.equal(rows[0].status, 'Overspent');
  assert.equal(rows[0].balance, -2000);
  assert.equal(rows[1].status, 'Saved');
  assert.equal(rows[1].balance, 15000);
  assert.equal(rows[3].status, 'Upcoming');
});

test('ongoing, exactly on budget, zero expenses and missing budget are distinct', () => {
  const rules = [rule('2026-01-01', 10000)];
  const records = [expense('2026-01-04', 10000), expense('2026-03-01', 2500)];
  const rows = savingsHistory(records, rules, '2026-03-10', 'Monday', 'Monthly', '2026-01-01');
  assert.equal(rows[0].status, 'On budget');
  assert.equal(rows[1].status, 'No expenses');
  assert.equal(rows[2].status, 'Budget left');
  assert.equal(rows[2].balance, 7500);
  assert.equal(savingsHistory(records, [], '2026-03-10', 'Monday', 'Monthly', '2026-01-01')[0].status, 'No budget');
  assert.equal(savingsHistory([expense('2026-03-01', 12000)], rules, '2026-03-10', 'Monday', 'Monthly', '2026-01-01')[2].status, 'Overspent');
});

test('missing early budget history cannot manufacture a full-period savings result', () => {
  const rows = savingsHistory([expense('2026-01-02', 2000)], [rule('2026-01-10', 10000)],
    '2026-02-10', 'Monday', 'Monthly', '2026-01-01');
  assert.equal(rows[0].status, 'Partial budget');
  assert.equal(rows[0].balance, null);
});

test('short assigned periods and cadence changes preserve their full assigned limits', () => {
  const rules = [rule('2026-01-01', 31000), rule('2026-02-01', 7000, 'Weekly')];
  const range = { start: '2026-01-01', end: '2026-02-28' };
  assert.equal(savingsBudget(rules, range, 'Monthly').limit, 65000);
  const short = savingsBudget([rule('2026-01-20', 12000)], { start: '2026-01-20', end: '2026-01-31' }, 'Monthly');
  assert.deepEqual(short, { limit: 12000, complete: true, estimated: false });
});

test('yearly rows contain only years with expense records and reconcile with monthly balances', () => {
  const records = [expense('2024-02-29', 1000), expense('2026-01-01', 1500), expense('2026-11-20', 2500)];
  const rules = [rule('2024-01-01', 10000), rule('2026-01-01', 20000)];
  const years = savingsHistory(records, rules, '2026-12-07', 'Monday', 'Yearly', '2026-01-01');
  assert.deepEqual(years.map(row => row.label), ['2026', '2024']);
  assert.equal(years[0].status, 'Budget left');
  assert.equal(years[0].balance, 236000);
  assert.equal(years[1].balance, 119000);
  assert.deepEqual(savingsHistory([], rules, '2026-12-07', 'Monday', 'Yearly', '2026-01-01'), []);
});

test('a weekly start preference change retains contiguous non-overlapping rows', () => {
  const rules = [rule('2026-01-01', 10000), rule('2026-02-01', 7000, 'Weekly', 'Sunday')];
  const feb = savingsHistory([], rules, '2026-12-07', 'Monday', 'Weekly', '2026-02-01');
  assert.equal(feb[0].end, '2026-02-07');
  const jan = savingsHistory([], rules, '2026-12-07', 'Sunday', 'Weekly', '2026-01-01');
  assert.equal(jan[0].end, '2026-01-04');
});

test('month navigation includes empty gaps and never introduces scheduled future months', () => {
  assert.deepEqual(savingsMonths([expense('2026-09-10', 100)], [rule('2027-01-01', 10000)], '2026-12-07'),
    ['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01']);
  assert.deepEqual(savingsMonths([], [], '2026-12-07'), ['2026-12-01']);
});
