import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as model from '../src/local/model.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const history = { exports: {} };
new Function('require', 'exports', ts.transpileModule(readFileSync('src/local/savingsHistory.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(() => model, history.exports);
const today = '2026-12-11';
const rules = [
  { effective: '2026-11-30', limit: 150000, cadence: 'Weekly', weekStart: 'Monday' },
  { effective: '2026-12-14', limit: 150000, cadence: 'Weekly', weekStart: 'Sunday' },
];
const expenses = [{ date: '2026-12-06', amount: 100 }, { date: '2026-12-07', amount: 200 }];

function renderModule(file, ledger, repository = {}, component) {
  const states = [], frames = [];
  let cursor = 0;
  const hook = initial => {
    const index = cursor++;
    if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
    return [states[index], value => { states[index] = value; }];
  };
  const components = new Proxy({}, { get: (_, name) => name });
  const dependencies = name => {
    if (name === 'react') return { useState: hook, useRef: initial => hook({ current: initial })[0],
      useEffect: () => {}, createContext: () => ({ Provider: 'Provider' }) };
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'react-native') return { View: 'View', StyleSheet: { create: styles => styles },
      useWindowDimensions: () => ({ width: 390, fontScale: 1 }) };
    if (name === '../local/ledger') return { useLedger: () => ledger };
    if (name === '../local/savingsHistory') return history.exports;
    if (name === './repository') return repository;
    if (name === '../local/model' || name === './model') return { ...model, manilaDate: () => today };
    if (name === '../theme/ThemeProvider') return { useTheme: () => ({ palette: {}, choice: 'Light' }) };
    if (name === '../theme/tokens') return { radius: {}, space: { lg: 24, touch: 48 }, type: { amount: { fontSize: 32 } } };
    if (name === 'expo-router') return { useRouter: () => ({}) };
    return components;
  };
  const source = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const loaded = { exports: {} };
  new Function('require', 'exports', 'requestAnimationFrame', source)(dependencies, loaded.exports, frame => frames.push(frame));
  const nodes = node => !node || typeof node !== 'object' ? []
    : [node, ...[node.props?.children, node.props?.summary].flat(Infinity).flatMap(nodes)];
  const render = () => {
    cursor = 0;
    return nodes(component ? loaded.exports[component](ledger) : loaded.exports.default ? loaded.exports.default()
      : loaded.exports.LedgerProvider({ initial: ledger, children: null }));
  };
  return { render, find: (type, predicate = () => true) => render().find(node => node.type === type && predicate(node.props)) };
}

test('the shared ledger exposes a scheduled week start immediately, including after restart', () => {
  const initial = { rules, expenses, categories: [], weekStart: 'Monday', hasRecoveryCopy: false, theme: 'System' };
  const ledger = renderModule('src/local/ledger.tsx', initial).find('Provider').props.value;
  assert.equal(ledger.weekStart, 'Sunday');
  assert.equal(ledger.budget.rule.weekStart, 'Monday');
  assert.deepEqual(ledger.budget.period, { start: '2026-12-07', end: '2026-12-13' });
  assert.equal(renderModule('src/local/ledger.tsx', { ...initial, rules: [{ ...rules[0], weekStart: 'Sunday' }] }).find('Provider').props.value.weekStart, 'Sunday');
  assert.equal(renderModule('src/local/ledger.tsx', { ...initial, rules: [], weekStart: 'Sunday' }).find('Provider').props.value.weekStart, 'Sunday');
});

test('saving and reverting the preference refreshes the shared ledger without restarting', async () => {
  const initial = { rules: [rules[0]], expenses, categories: [], weekStart: 'Monday', hasRecoveryCopy: false, theme: 'System' };
  const view = renderModule('src/local/ledger.tsx', initial, {
    storeWeekStart: async value => ({ records: { ...initial, rules: value === 'Sunday' ? rules : [rules[0]] } }),
  });
  await view.find('Provider').props.value.setWeekStart('Sunday');
  assert.equal(view.find('Provider').props.value.weekStart, 'Sunday');
  await view.find('Provider').props.value.setWeekStart('Monday');
  assert.equal(view.find('Provider').props.value.weekStart, 'Monday');
});

function screenLedger() {
  return { expenses, rules, today, weekStart: 'Monday', periods: [model.monthPeriod(today)],
    budget: model.budgetAt(rules, today), nextBudgetDate: '2026-12-14', hasRecoveryCopy: false };
}

test('Overview updates the range, totals and chart together when Sunday is chosen', () => {
  const ledger = screenLedger();
  const view = renderModule('src/screens/Overview.tsx', ledger);
  assert.equal(view.find('BudgetSummary').props.start, '2026-12-07');
  ledger.weekStart = 'Sunday';
  const summary = view.find('BudgetSummary').props;
  assert.equal(summary.start, '2026-12-06');
  assert.equal(summary.end, '2026-12-12');
  assert.equal(summary.spent, 300);
  assert.equal(summary.limit, 150000);
  assert.equal(summary.estimated, true);
  assert.deepEqual(view.find('SpendingTrend').props.expenses, expenses);
  assert.equal(ledger.budget.rule.weekStart, 'Monday');
});

test('Reports updates Week mode and previously selected history weeks, while preserving manual custom dates', () => {
  const ledger = screenLedger();
  const view = renderModule('src/screens/Reports.tsx', ledger);
  view.find('ReportFilterButton').props.onPress();
  const weekFilters = view.find('SpendingFilterSheet');
  weekFilters.props.onApply({ ...weekFilters.props.value, mode: 'Week' });
  assert.equal(view.find('SpendingTrend').props.range.start, '2026-12-07');
  ledger.weekStart = 'Sunday';
  assert.deepEqual(view.find('SpendingTrend').props.range, { start: '2026-12-06', end: '2026-12-12' });
  ledger.weekStart = 'Monday';
  view.find('SavingsHistoryCard').props.onSelect({ start: '2026-12-07', end: '2026-12-13' }, 'Weekly');
  ledger.weekStart = 'Sunday';
  assert.deepEqual(view.find('SpendingTrend').props.range, { start: '2026-12-06', end: '2026-12-12' });
  view.find('ReportFilterButton').props.onPress();
  const customFilters = view.find('SpendingFilterSheet');
  assert.equal(customFilters.props.weekStart, 'Sunday');
  const custom = { start: '2026-12-02', end: '2026-12-10' };
  customFilters.props.onApply({ ...customFilters.props.value, mode: 'Custom', custom });
  ledger.weekStart = 'Monday';
  assert.deepEqual(view.find('SpendingTrend').props.range, custom);
});

test('Overview keeps Sunday calendar dates during the first short budget period after the switch', () => {
  const ledger = screenLedger();
  ledger.weekStart = 'Sunday';
  ledger.rules = [{ ...rules[0], effective: '2026-12-07', weekStart: 'Sunday' }];
  ledger.budget = model.budgetAt(ledger.rules, today);
  const summary = renderModule('src/screens/Overview.tsx', ledger).find('BudgetSummary').props;
  assert.equal(summary.start, '2026-12-06');
  assert.equal(summary.end, '2026-12-12');
  assert.equal(summary.partialBudget, true);
  assert.equal(summary.allowance, undefined);
  assert.equal(ledger.budget.period.start, '2026-12-07');
});

test('Overview and Reports use the same historical and scheduled limits for December', () => {
  const ledger = screenLedger();
  ledger.rules = [
    { ...rules[0], limit: 100000 },
    { ...rules[0], effective: '2026-12-07', limit: 150000 },
    { ...rules[0], effective: '2026-12-14', limit: 200000 },
  ];
  ledger.expenses = [{ date: '2026-12-10', amount: 1100 }];
  ledger.budget = model.budgetAt(ledger.rules, today);
  const view = renderModule('src/screens/Overview.tsx', ledger);
  view.find('BudgetSummary').props.onChooseCadence('Monthly');
  const overview = view.find('BudgetSummary').props;
  const report = history.exports.savingsHistory(ledger.expenses, ledger.rules, today, 'Monday', 'Monthly', '2026-01-01')[11];
  assert.equal(overview.start, report.start);
  assert.equal(overview.end, report.end);
  assert.equal(overview.limit, 750000);
  assert.equal(overview.limit, report.limit);
  assert.equal(overview.spent, report.spent);
  assert.equal(overview.limit - overview.spent, report.balance);
  assert.equal(overview.partialBudget, false);
  assert.equal(overview.allowance.amount, Math.floor(report.balance / 21));
});

test('Overview and Reports reconcile weekly and yearly views across budget cadence changes', () => {
  const cases = [
    { today: '2026-12-11', cadence: 'Weekly', weekStart: 'Sunday', anchor: '2026-12-01', rules: [
      { ...rules[0], limit: 100000 }, { ...rules[1], effective: '2026-12-07', limit: 150000 },
    ] },
    { today: '2024-02-29', cadence: 'Yearly', weekStart: 'Monday', anchor: '2024-01-01', rules: [
      { effective: '2024-01-01', limit: 10000, cadence: 'Monthly', weekStart: 'Monday' },
      { effective: '2024-02-01', limit: 7000, cadence: 'Weekly', weekStart: 'Monday' },
      { effective: '2024-03-04', limit: 20000, cadence: 'Monthly', weekStart: 'Monday' },
    ] },
  ];
  for (const scenario of cases) {
    const records = [{ date: scenario.today, amount: 123 }];
    const ledger = { ...screenLedger(), ...scenario, expenses: records, budget: model.budgetAt(scenario.rules, scenario.today) };
    const view = renderModule('src/screens/Overview.tsx', ledger);
    view.find('BudgetSummary').props.onChooseCadence(scenario.cadence);
    const overview = view.find('BudgetSummary').props;
    const report = history.exports.savingsHistory(records, scenario.rules, scenario.today, scenario.weekStart,
      scenario.cadence, scenario.anchor).find(row => row.start === overview.start && row.end === overview.end);
    assert.ok(report);
    assert.equal(overview.limit, report.limit);
    assert.equal(overview.limit - overview.spent, report.balance);
    assert.equal(overview.partialBudget, false);
  }
});

test('Overview marks missing early budget coverage instead of projecting a full balance', () => {
  const ledger = screenLedger();
  ledger.rules = [{ effective: '2026-12-10', limit: 150000, cadence: 'Monthly', weekStart: 'Monday' }];
  ledger.budget = model.budgetAt(ledger.rules, today);
  const overview = renderModule('src/screens/Overview.tsx', ledger).find('BudgetSummary').props;
  const report = history.exports.savingsHistory(ledger.expenses, ledger.rules, today, 'Monday', 'Monthly', '2026-01-01')[11];
  assert.equal(overview.start, '2026-12-01');
  assert.equal(overview.limit, report.limit);
  assert.equal(overview.partialBudget, true);
  assert.equal(report.balance, null);
  assert.equal(overview.allowance, undefined);
  ledger.rules = [];
  ledger.budget = null;
  const missing = renderModule('src/screens/Overview.tsx', ledger).find('BudgetSummary').props;
  assert.equal(missing.limit, null);
  assert.equal(missing.partialBudget, false);
  assert.equal(missing.allowance, undefined);
});

test('partial budget summaries show the known allocation without a ring, remaining balance or allowance', () => {
  const props = { limit: 150000, spent: 1100, start: '2026-12-01', end: '2026-12-31', cadence: 'Monthly',
    estimated: false, partialBudget: true, allowance: { amount: 1000, days: 21 } };
  const view = renderModule('src/components/TrackerWidgets.tsx', props, {}, 'BudgetSummary');
  const nodes = view.render();
  assert.ok(nodes.some(node => node.type === 'AppText' && node.props.children.includes('Remaining balance is unavailable')));
  assert.ok(nodes.some(node => node.props.label === 'Partial budget' && node.props.amount === 150000));
  assert.ok(!nodes.some(node => ['BudgetRing', 'RingLabel'].includes(node.type?.name)));
  assert.ok(!nodes.some(node => node.props.children === 'Suggested daily allowance'));
  assert.ok(!nodes.some(node => node.type === 'Button' && node.props.label === 'Set budget'));
  const missing = renderModule('src/components/TrackerWidgets.tsx', { ...props, limit: null, partialBudget: false }, {}, 'BudgetSummary');
  assert.ok(missing.render().some(node => node.type === 'Button' && node.props.label === 'Set budget'));
});

test('Settings uses the same immediate value for the visible row and selected option', () => {
  const ledger = screenLedger();
  ledger.weekStart = 'Sunday';
  const view = renderModule('src/screens/Settings.tsx', ledger);
  const row = view.find('MenuRow', props => props.title === 'Week starts on');
  assert.equal(row.props.detail, 'Sunday');
  row.props.onPress();
  assert.equal(view.find('SelectionSheet').props.selected, 'Sunday');
});
