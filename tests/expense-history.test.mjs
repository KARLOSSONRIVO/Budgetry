import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as model from '../src/local/model.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = ts.transpileModule(readFileSync('src/local/expenseHistory.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
new Function('exports', source)(module.exports);
const { expenseHistory } = module.exports;
const category = id => ({ label: id === 'food' ? 'Dining' : 'Transit' });
const expense = (id, date, createdAt = date) => ({ id, date, createdAt, merchant: 'Market', notes: '', category: 'food', amount: 100 });

test('orders by expense date then creation time without mutating saved expenses', () => {
  const rows = [expense('older', '2026-11-01'), expense('first', '2026-12-10', '2026-12-10T08:00:00Z'),
    expense('second', '2026-12-10', '2026-12-10T09:00:00Z')];
  assert.deepEqual(expenseHistory(rows).map(item => item.id), ['second', 'first', 'older']);
  assert.deepEqual(rows.map(item => item.id), ['older', 'first', 'second']);
});

test('full history retains every month while the preview takes just five newest matches', () => {
  const rows = Array.from({ length: 8 }, (_, i) => expense(String(i), `2026-${String(i + 1).padStart(2, '0')}-01`));
  const history = expenseHistory(rows);
  assert.equal(history.length, 8);
  assert.deepEqual(history.slice(0, 5).map(item => item.id), ['7', '6', '5', '4', '3']);
  assert.equal(expenseHistory([]).length, 0);
});

function screen(file, rows) {
  const states = [], events = [];
  let cursor = 0, tree;
  const components = new Proxy({}, { get: (_, name) => name });
  const hook = initial => {
    const index = cursor++;
    if (!(index in states)) states[index] = initial;
    return [states[index], value => { states[index] = value; }];
  };
  const dependencies = name => {
    if (name === 'react') return { useState: hook, useRef: value => hook({ current: value })[0] };
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'react-native') return { ...components, View: 'View', FlatList: 'FlatList',
      useWindowDimensions: () => ({ width: 390, fontScale: 1 }) };
    if (name === 'expo-router') return { useRouter: () => ({ push: path => events.push(path),
      canGoBack: () => true, back: () => events.push('back') }) };
    if (name === '../local/ledger') return { useLedger: () => ({ expenses: rows, category,
      categories: [{ id: 'food', label: 'Dining', archived: 0 }, { id: 'transit', label: 'Transit', archived: 1 },
        { id: 'unused', label: 'Unused', archived: 1 }],
      today: '2026-12-10', weekStart: 'Monday',
      periods: [model.monthPeriod('2026-12-10'), model.monthPeriod('2026-11-01')] }) };
    if (name === '../local/model') return model;
    if (name === '../components/categoryIcons') return { categoryIconName: () => 'tag' };
    if (name === '../local/expenseHistory') return { expenseHistory };
    if (name === '../theme/ThemeProvider') return { useTheme: () => ({ palette: {} }) };
    if (name === '../theme/tokens') return { radius: {}, space: {} };
    if (name === '../components/ui') return { Action: 'Action', AppText: 'AppText', EmptyState: 'EmptyState',
      Screen: 'Screen', Icon: 'Icon', IconButton: 'IconButton', styles: {} };
    return components;
  };
  const output = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'exports', 'module', output)(dependencies, module.exports, module);
  const nodes = node => !node || typeof node !== 'object' ? []
    : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
  const render = () => { cursor = 0; tree = module.exports.default(); };
  render();
  return { events, render, find: (type, label) => {
    const list = nodes(tree).find(node => node.type === 'FlatList');
    return [...nodes(tree), ...nodes(list?.props.ListHeaderComponent)].find(node => node.type === type &&
      (!label || node.props.label === label || node.props.accessibilityLabel === label));
  } };
}

test('Expenses keeps the full period in its category chart, caps history, and omits the trend', () => {
  const rows = Array.from({ length: 8 }, (_, i) => expense(String(i), `2026-12-${String(i + 1).padStart(2, '0')}`));
  const view = screen('src/screens/Expenses.tsx', rows);
  assert.equal(view.find('ExpenseSearch'), undefined);
  assert.deepEqual(view.find('ExpenseList').props.expenses.map(item => item.id), ['7', '6', '5', '4', '3']);
  assert.equal(view.find('ExpenseCategoryCard').props.expenses.length, 8);
  assert.equal(view.find('SpendingTrend'), undefined);
  view.find('Action').props.onPress();
  assert.deepEqual(view.events, ['/expense-history']);
});

test('full history renders all months and its empty state offers adding an expense', () => {
  const rows = [expense('old', '2025-01-01'), expense('new', '2026-12-10')];
  const view = screen('src/screens/ExpenseHistory.tsx', rows);
  assert.equal(view.find('ExpenseSearch'), undefined);
  assert.deepEqual(view.find('FlatList').props.data.map(item => item.id), ['new', 'old']);
  const empty = screen('src/screens/ExpenseHistory.tsx', []);
  const state = empty.find('FlatList').props.ListEmptyComponent;
  assert.equal(state.props.title, 'No expenses yet');
  state.props.onPress();
  assert.deepEqual(empty.events, ['/expense']);
});

test('full history combines month and category filters, includes used archived categories, and resets', () => {
  const rows = [expense('november', '2026-11-01'), expense('food', '2026-12-01'),
    { ...expense('bus', '2026-12-31'), category: 'transit' }];
  const view = screen('src/screens/ExpenseHistory.tsx', rows);
  const choices = view.find('Dropdown', 'Filter by category').props.options;
  assert.ok(choices.some(item => item.value === 'transit'));
  assert.ok(!choices.some(item => item.value === 'unused'));
  view.find('Dropdown', 'Filter by date').props.onChoose('2026-12-01');
  view.render();
  assert.deepEqual(view.find('FlatList').props.data.map(item => item.id), ['bus', 'food']);
  view.find('Dropdown', 'Filter by category').props.onChoose('food');
  view.render();
  assert.deepEqual(view.find('FlatList').props.data.map(item => item.id), ['food']);
  view.find('Dropdown', 'Filter by date').props.onChoose('2026-11-01');
  view.find('Dropdown', 'Filter by category').props.onChoose('transit');
  view.render();
  assert.equal(view.find('FlatList').props.data.length, 0);
  view.find('FlatList').props.ListEmptyComponent.props.onPress();
  view.render();
  assert.equal(view.find('FlatList').props.data.length, 3);
  assert.equal(view.find('Dropdown', 'Filter by date').props.value, 'all');
  assert.equal(view.find('Dropdown', 'Filter by category').props.value, 'all');
});

test('custom dates apply inclusive bounds, can be edited, and cancel preserves the active date filter', () => {
  const view = screen('src/screens/ExpenseHistory.tsx', [expense('start', '2026-12-01'),
    expense('end', '2026-12-05'), expense('outside', '2026-12-06')]);
  view.find('Dropdown', 'Filter by date').props.onChoose('custom');
  view.render();
  view.find('ReportDateSheet').props.onClose();
  view.render();
  assert.equal(view.find('Dropdown', 'Filter by date').props.value, 'all');
  view.find('Dropdown', 'Filter by date').props.onChoose('custom');
  view.render();
  view.find('ReportDateSheet').props.onApply({ start: '2026-12-01', end: '2026-12-05' });
  view.render();
  assert.deepEqual(view.find('FlatList').props.data.map(item => item.id), ['end', 'start']);
  view.find('Action', 'Edit custom dates').props.onPress();
  view.render();
  assert.deepEqual(view.find('ReportDateSheet').props.dates, { start: '2026-12-01', end: '2026-12-05' });
});
