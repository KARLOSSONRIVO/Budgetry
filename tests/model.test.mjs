import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  budgetAt, cadenceRange, inRange, manilaDate, maxAmount, monthPeriod,
  overviewBudget, parseAmount, sumCategories, total, validDate, weekRange,
} from '../src/local/model.ts';

test('amount entry stores exact centavos, including comma decimals', () => {
  assert.equal(parseAmount(' 123.45 '), 12345);
  assert.equal(parseAmount('123,4'), 12340);
  assert.equal(parseAmount('1'), 100);
  assert.equal(parseAmount('0.01'), 1);
  assert.equal(parseAmount('999999999.99'), maxAmount);
});

test('amount entry rejects malformed and out-of-range input', () => {
  for (const input of ['', '-1', '1e3', '1.001', '.50', '1,000.00', '1000000000', 'NaN']) {
    assert.equal(parseAmount(input), null, input);
  }
});

test('expense summaries include both date boundaries and keep categories separate', () => {
  const expenses = [
    { date: '2026-12-01', category: 'food', amount: 101 },
    { date: '2026-12-02', category: 'travel', amount: 250 },
    { date: '2026-12-03', category: 'food', amount: 99 },
    { date: '2026-11-30', category: 'food', amount: 9999 },
  ];
  const selected = inRange(expenses, '2026-12-01', '2026-12-03');
  assert.equal(total(selected), 450);
  assert.deepEqual(sumCategories(selected), [{ key: 'food', amount: 200 }, { key: 'travel', amount: 250 }]);
  assert.equal(total([]), 0);
});

test('date validation handles leap years and rejects calendar overflow', () => {
  assert.equal(validDate('2024-02-29'), true);
  for (const input of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-1-01', 'invalid']) {
    assert.equal(validDate(input), false, input);
  }
});

test('expense dates follow midnight in Manila rather than the runner timezone', () => {
  assert.equal(manilaDate(new Date('2026-12-04T15:59:59Z')), '2026-12-04');
  assert.equal(manilaDate(new Date('2026-12-04T16:00:00Z')), '2026-12-05');
});

test('weekly budgets handle Sunday and Monday starts across a year boundary', () => {
  assert.deepEqual(weekRange('2027-01-01', 'Monday'), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(weekRange('2027-01-01', 'Sunday'), { start: '2026-12-27', end: '2027-01-02' });
});

test('monthly and yearly budgets use complete calendar periods', () => {
  assert.equal(monthPeriod('2024-02-15').end, '2024-02-29');
  assert.equal(monthPeriod('2026-02-15').end, '2026-02-28');
  assert.deepEqual(cadenceRange('2026-12-05', 'Yearly', 'Monday'), { start: '2026-01-01', end: '2026-12-31' });
});

test('a matching budget cadence keeps its assigned amount and partial period', () => {
  const assigned = { start: '2026-12-05', end: '2026-12-31' };
  assert.deepEqual(overviewBudget('2026-12-05', 'Monday', { cadence: 'Monthly', limit: 12345 }, 'Monthly', assigned), {
    ...assigned, limit: 12345, estimated: false,
  });
});

test('monthly budget estimates prorate both sides of a month boundary', () => {
  const result = overviewBudget('2026-01-28', 'Monday', { cadence: 'Monthly', limit: 31000 }, 'Weekly');
  assert.deepEqual(result, { start: '2026-01-26', end: '2026-02-01', limit: 7107, estimated: true });
});

test('yearly budget estimates account for the leap day', () => {
  const result = overviewBudget('2024-02-10', 'Monday', { cadence: 'Yearly', limit: 36600 }, 'Monthly');
  assert.equal(result.limit, 2900);
  assert.equal(result.estimated, true);
});

test('budget changes end the previous rule before the next effective date', () => {
  const rules = [
    { effective: '2026-12-05', cadence: 'Monthly', limit: 10000, weekStart: 'Monday' },
    { effective: '2026-12-20', cadence: 'Monthly', limit: 20000, weekStart: 'Monday' },
  ];
  assert.equal(budgetAt(rules, '2026-12-04'), null);
  assert.deepEqual(budgetAt(rules, '2026-12-19').period, { start: '2026-12-05', end: '2026-12-19' });
  const current = budgetAt(rules, '2026-12-20');
  assert.equal(current.rule.limit, 20000);
  assert.deepEqual(current.period, { start: '2026-12-20', end: '2026-12-31' });
});
