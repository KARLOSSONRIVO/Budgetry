import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as model from '../src/local/model.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function reports() {
  const states = [], frames = [], scrolls = [];
  let cursor = 0;
  const hook = initial => {
    const index = cursor++;
    if (!(index in states)) states[index] = initial;
    return [states[index], value => { states[index] = value; }];
  };
  const expenses = [{ date: '2026-11-30', amount: 100 }, { date: '2026-12-01', amount: 200 },
    { date: '2026-12-07', amount: 300 }];
  const components = new Proxy({}, { get: (_, name) => name });
  const dependencies = name => {
    if (name === 'react') return { useState: hook, useRef: value => hook({ current: value })[0] };
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'react-native') return { View: 'View', StyleSheet: { create: styles => styles },
      useWindowDimensions: () => ({ width: 390, fontScale: 1 }) };
    if (name === 'expo-router') return { useRouter: () => ({}) };
    if (name === '../local/model') return model;
    if (name === '../local/ledger') return { useLedger: () => ({ expenses, today: '2026-12-11',
      weekStart: 'Monday', periods: [model.monthPeriod('2026-12-01'), model.monthPeriod('2026-11-01')] }) };
    if (name === '../theme/ThemeProvider') return { useTheme: () => ({ palette: {} }) };
    if (name === '../theme/tokens') return { radius: {}, space: { lg: 24 } };
    return components;
  };
  const output = ts.transpileModule(readFileSync('src/screens/Reports.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const loaded = { exports: {} };
  new Function('require', 'exports', 'requestAnimationFrame', output)(dependencies, loaded.exports, frame => frames.push(frame));
  const nodes = node => !node || typeof node !== 'object' ? []
    : [node, ...[node.props?.children, node.props?.summary].flat(Infinity).flatMap(nodes)];
  const render = () => { cursor = 0; return nodes(loaded.exports.default()); };
  return { render, frames, scrolls, find: type => render().find(node => node.type === type) };
}

test('selecting budget history filters the report and scrolls to its updated position', () => {
  const { render, frames, scrolls } = reports();
  let tree = render();
  tree.find(node => node.type === 'Screen').props.scrollRef.current = { scrollTo: value => scrolls.push(value) };
  const range = { start: '2026-11-30', end: '2026-12-06' };
  assert.deepEqual(tree.find(node => node.type === 'SavingsHistoryCard').props.selected, model.monthPeriod('2026-12-01'));
  tree.find(node => node.type === 'SavingsHistoryCard').props.onSelect(range);
  tree = render();
  tree.find(node => node.props.onLayout).props.onLayout({ nativeEvent: { layout: { y: 450 } } });
  frames.shift()();
  assert.deepEqual(scrolls, [{ y: 474, animated: true }]);
  assert.deepEqual(tree.find(node => node.type === 'SavingsHistoryCard').props.selected, range);
  assert.deepEqual(tree.find(node => node.type === 'SpendingTrend').props.expenses.map(item => item.date), ['2026-11-30', '2026-12-01']);
});

test('Reports owns one active panel so history and spending filters cannot stack', () => {
  const view = reports();
  view.find('SavingsHistoryCard').props.onOpenFilters();
  assert.equal(view.find('SavingsHistoryCard').props.filtersOpen, true);
  assert.equal(view.find('SpendingFilterSheet'), undefined);
  view.find('ReportFilterButton').props.onPress();
  assert.equal(view.find('SavingsHistoryCard').props.filtersOpen, false);
  assert.ok(view.find('SpendingFilterSheet'));
  view.find('SpendingFilterSheet').props.onClose();
  assert.equal(view.find('SpendingFilterSheet'), undefined);
  assert.equal(view.find('SpendingTrend').props.range.start, '2026-12-01');
});

test('applying a report month updates the range and included expenses together', () => {
  const view = reports();
  view.find('ReportFilterButton').props.onPress();
  const sheet = view.find('SpendingFilterSheet');
  sheet.props.onApply({ ...sheet.props.value, mode: 'Month', month: '2026-11-01' });
  assert.equal(view.find('SpendingFilterSheet'), undefined);
  assert.deepEqual(view.find('SpendingTrend').props.range, model.monthPeriod('2026-11-01'));
  assert.deepEqual(view.find('SpendingTrend').props.expenses.map(item => item.date), ['2026-11-30']);
});
