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

test('weekly rows cover full calendar weeks across month boundaries and leap days', () => {
  for (const month of ['2026-02-01', '2024-02-01', '2026-03-01']) {
    for (const weekStart of ['Monday', 'Sunday']) {
      const rows = savingsHistory([], [rule(month, 10001, 'Monthly', weekStart)], '2026-12-07', weekStart, 'Weekly', month);
      assert.equal(rows[0].start, model.weekRange(month, weekStart).start);
      assert.equal(rows.at(-1).end, model.weekRange(model.monthPeriod(month).end, weekStart).end);
      rows.slice(1).forEach((row, i) => assert.equal(row.start, model.dayAfter(rows[i].end)));
      assert.equal(rows.reduce((sum, row) => sum + row.limit, 0),
        savingsBudget([rule(month, 10001, 'Monthly', weekStart)], { start: rows[0].start, end: rows.at(-1).end }, 'Weekly').limit);
    }
  }
});

test('December weeks start November 30 and include spending on both sides of the month boundary', () => {
  const rows = savingsHistory([expense('2026-11-30', 100), expense('2026-12-01', 200),
    expense('2026-12-06', 300), expense('2026-12-07', 400)], [rule('2026-11-01', 7000, 'Weekly')],
  '2026-12-11', 'Monday', 'Weekly', '2026-12-01');
  assert.equal(rows[0].start, '2026-11-30');
  assert.equal(rows[0].end, '2026-12-06');
  assert.equal(rows[0].spent, 600);
  assert.equal(rows[0].limit, 7000);
  assert.equal(rows[1].start, '2026-12-07');
  assert.equal(rows[1].end, '2026-12-13');
  assert.equal(rows[1].spent, 400);
});

test('historical budgets are used instead of the current limit', () => {
  const rules = [rule('2026-01-01', 10000), rule('2026-02-01', 20000)];
  const rows = savingsHistory([expense('2026-01-15', 12000), expense('2026-02-01', 5000)], rules,
    '2026-03-10', 'Monday', 'Monthly', '2026-01-01');
  assert.equal(rows.length, 12);
  assert.equal(rows[0].status, 'Overspent');
  assert.equal(rows[0].balance, -2000);
  assert.equal(rows[1].status, 'Under budget');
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

test('weekly display follows the selected start immediately, independently of historical budget rules', () => {
  const rules = [rule('2026-01-01', 10000), rule('2026-02-01', 7000, 'Weekly', 'Sunday')];
  const feb = savingsHistory([], rules, '2026-12-07', 'Monday', 'Weekly', '2026-02-01');
  assert.equal(feb[0].start, '2026-01-26');
  assert.equal(feb[0].end, '2026-02-01');
  const jan = savingsHistory([], rules, '2026-12-07', 'Sunday', 'Weekly', '2026-01-01');
  assert.equal(jan[0].start, '2025-12-28');
  assert.equal(jan[0].end, '2026-01-03');
  for (const rows of [jan, feb]) {
    rows.forEach(row => assert.equal(model.daysIn(row.start, row.end), 7));
    rows.slice(1).forEach((row, i) => assert.equal(row.start, model.dayAfter(rows[i].end)));
  }
});

test('month navigation includes empty gaps and never introduces scheduled future months', () => {
  assert.deepEqual(savingsMonths([expense('2026-09-10', 100)], [rule('2027-01-01', 10000)], '2026-12-07'),
    ['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01']);
  assert.deepEqual(savingsMonths([], [], '2026-12-07'), ['2026-12-01']);
});

function renderCard(expenses, rules = [], dimensions = { width: 390, fontScale: 1 }, selected) {
  const states = [], selections = [];
  let cursor = 0, tree, filtersOpen = false;
  const components = new Proxy({}, { get: (_, name) => name });
  const dependencies = name => {
    if (name === 'react') return {
      useMemo: calculate => calculate(),
      useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], value => { states[index] = value; }];
      },
    };
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'react-native') return { View: 'View', StyleSheet: { create: styles => styles, hairlineWidth: 1 },
      useWindowDimensions: () => dimensions };
    if (name === '../local/model') return model;
    if (name === '../local/savingsHistory') return loaded.exports;
    if (name === '../local/ledger') return { useLedger: () => ({ expenses, rules, today: '2026-12-11', weekStart: 'Monday' }) };
    if (name === '../theme/ThemeProvider') return { useTheme: () => ({ palette: {} }) };
    if (name === '../theme/tokens') return { radius: {}, space: {} };
    if (name === './ui') return { Action: 'Action', AppText: 'AppText', Button: 'Button', Divider: 'Divider',
      Icon: 'Icon', Surface: 'Surface', styles: {} };
    return components;
  };
  const output = ts.transpileModule(readFileSync('src/components/SavingsHistoryCard.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const card = { exports: {} };
  new Function('require', 'exports', output)(dependencies, card.exports);
  const nodes = node => !node || typeof node !== 'object' ? []
    : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
  const render = () => { cursor = 0; tree = card.exports.SavingsHistoryCard({
    onSelect: range => selections.push(range), onSetBudget: () => {}, selected, filtersOpen,
    onOpenFilters: () => { filtersOpen = true; }, onCloseFilters: () => { filtersOpen = false; },
  }); };
  render();
  return { selections, render, nodes: () => nodes(tree),
    text: () => nodes(tree).filter(node => node.type === 'AppText').flatMap(node => [node.props.children].flat(Infinity)),
    frequency: cadence => {
      nodes(tree).find(node => node.type === 'ReportFilterButton').props.onPress(); render();
      const sheet = nodes(tree).find(node => node.type === 'HistoryFilterSheet');
      sheet.props.onApply({ ...sheet.props.value, cadence }); render();
    } };
}

test('one recorded week shows its balance once and opens the exact spending range', () => {
  const card = renderCard([expense('2026-12-10', 1100)], [rule('2026-12-07', 150000, 'Weekly')]);
  card.frequency('Weekly');
  assert.equal(card.text().filter(text => text === model.money(148900)).length, 1);
  assert.ok(card.text().includes(model.money(1100)));
  assert.ok(card.text().includes(model.money(150000)));
  assert.ok(card.text().includes('In progress'));
  assert.ok(!card.nodes().some(node => node.props.accessibilityLabel?.startsWith('Budget balance comparison')));
  const action = card.nodes().find(node => node.type === 'Action' && node.props.accessibilityLabel?.startsWith('View spending report'));
  action.props.onPress();
  assert.deepEqual(card.selections, [{ start: '2026-12-07', end: '2026-12-13' }]);
});

test('multiple comparable periods retain the completed summary, comparison, and selectable rows', () => {
  const card = renderCard([expense('2026-11-10', 200000), expense('2026-12-10', 1100)], [rule('2026-11-01', 150000)]);
  assert.ok(card.text().includes('Net overspent · completed periods'));
  assert.ok(card.text().includes(model.money(50000)));
  assert.ok(card.nodes().some(node => node.props.accessibilityLabel?.startsWith('Budget balance comparison')));
  card.nodes().find(node => node.type === 'Action' && node.props.accessibilityLabel?.startsWith('November,')).props.onPress();
  assert.deepEqual(card.selections, [{ start: '2026-11-01', end: '2026-11-30' }]);
});

test('missing budgets remain explicit and one comparable result does not create a comparison', () => {
  const missing = renderCard([expense('2026-12-10', 1100)], [], { width: 320, fontScale: 1.5 });
  assert.ok(missing.text().includes('No budget'));
  assert.ok(missing.text().includes('Not set'));
  assert.ok(missing.text().includes('—'));
  const mixed = renderCard([expense('2026-11-10', 1000), expense('2026-12-10', 1100)], [rule('2026-12-01', 150000)]);
  assert.ok(!mixed.nodes().some(node => node.props.accessibilityLabel?.startsWith('Budget balance comparison')));
});

test('an empty scope has no spending action and still offers budget setup', () => {
  const card = renderCard([]);
  assert.ok(!card.nodes().some(node => node.props.accessibilityLabel?.startsWith('View spending report')));
  assert.ok(card.text().includes('No expenses recorded in this year.'));
  assert.ok(card.nodes().some(node => node.type === 'Button' && node.props.label === 'Set budget'));
});

test('an already displayed report and an upcoming period have no redundant spending button', () => {
  const selected = renderCard([expense('2026-12-10', 1100)], [], undefined,
    { start: '2026-12-01', end: '2026-12-31' });
  assert.ok(!selected.nodes().some(node => node.props.accessibilityLabel?.startsWith('View spending report')));
  const future = renderCard([expense('2026-12-20', 1100)]);
  future.frequency('Weekly');
  assert.ok(!future.nodes().some(node => node.props.accessibilityLabel?.startsWith('View spending report')));
});
