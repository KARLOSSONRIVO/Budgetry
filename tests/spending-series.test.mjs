import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as model from '../src/local/model.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = ts.transpileModule(readFileSync('src/local/spendingSeries.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loaded = { exports: {} };
new Function('require', 'exports', source)(() => model, loaded.exports);
const { spendingSeries } = loaded.exports;

test('weekly chart values use Monday to Sunday rather than seven days from the month start', () => {
  const range = { start: '2026-12-01', end: '2026-12-31' };
  const expenses = [
    { date: '2026-11-30', amount: 999 }, { date: '2026-12-01', amount: 100 },
    { date: '2026-12-06', amount: 200 }, { date: '2026-12-07', amount: 400 },
    { date: '2026-12-31', amount: 800 }, { date: '2027-01-01', amount: 999 },
  ];
  const { buckets, label } = spendingSeries(expenses, range, 'Monday');
  assert.equal(label, 'Weekly totals');
  assert.deepEqual(buckets[0], { start: '2026-11-30', end: '2026-12-06', amount: 300 });
  assert.deepEqual(buckets[1], { start: '2026-12-07', end: '2026-12-13', amount: 400 });
  assert.deepEqual(buckets.at(-1), { start: '2026-12-28', end: '2027-01-03', amount: 800 });
  assert.equal(buckets.reduce((sum, bucket) => sum + bucket.amount, 0), 1500);
});

test('weekly charts honor Sunday resets, leap days and custom date boundaries', () => {
  for (const weekStart of ['Monday', 'Sunday']) {
    const range = { start: '2024-02-02', end: '2024-03-01' };
    const { buckets } = spendingSeries([{ date: '2024-02-29', amount: 123 }], range, weekStart);
    assert.equal(buckets[0].start, model.weekRange(range.start, weekStart).start);
    assert.equal(buckets.at(-1).end, model.weekRange(range.end, weekStart).end);
    buckets.forEach(bucket => assert.equal(model.daysIn(bucket.start, bucket.end), 7));
    buckets.slice(1).forEach((bucket, i) => assert.equal(bucket.start, model.dayAfter(buckets[i].end)));
    assert.equal(buckets.reduce((sum, bucket) => sum + bucket.amount, 0), 123);
  }
});

test('short ranges retain daily values and yearly ranges retain monthly values', () => {
  const daily = spendingSeries([], { start: '2026-12-07', end: '2026-12-13' });
  assert.equal(daily.label, 'Daily totals');
  assert.equal(daily.buckets.length, 7);
  assert.equal(daily.buckets[0].start, daily.buckets[0].end);
  const monthly = spendingSeries([], { start: '2026-01-01', end: '2026-12-31' });
  assert.equal(monthly.label, 'Monthly totals');
  assert.equal(monthly.buckets.length, 12);
});
