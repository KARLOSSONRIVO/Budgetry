import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as model from '../src/local/model.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function panel(name, props, dimensions = { width: 390, fontScale: 1 }) {
  const states = [], applied = [], closed = [];
  let cursor = 0;
  const load = file => {
    const source = ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const loaded = { exports: {} };
    const dependencies = dependency => {
      if (dependency === 'react/jsx-runtime') return require(dependency);
      if (dependency === 'react') return { useState: initial => {
        const index = cursor++;
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
        return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
      } };
      if (dependency === 'react-native') return { View: 'View', StyleSheet: { create: styles => styles }, useWindowDimensions: () => dimensions };
      if (dependency === '../local/model') return model;
      if (dependency === '../theme/ThemeProvider') return { useTheme: () => ({ palette: { selected: 'green', control: 'gray' } }) };
      if (dependency === '../theme/tokens') return { radius: { input: 12, round: 999 }, space: { touch: 48, md: 16, sm: 12, xs: 8, xxs: 4 } };
      if (dependency === './ReportDateSheet') return load('src/components/ReportDateSheet.tsx');
      return new Proxy({}, { get: (_, key) => key });
    };
    new Function('require', 'exports', source)(dependencies, loaded.exports);
    return loaded.exports;
  };
  const components = load('src/components/ReportFilters.tsx');
  const flatten = node => !node || typeof node !== 'object' ? [] : typeof node.type === 'function'
    ? flatten(node.type(node.props)) : [node, ...[node.props?.children, node.props?.footer].flat(Infinity).flatMap(flatten)];
  const render = () => { cursor = 0; return flatten(components[name]({ ...props, onApply: value => applied.push(value), onClose: () => closed.push(true) })); };
  return { applied, closed, render, find: (type, label) => render().find(node => node.type === type && (!label ||
    node.props.accessibilityLabel === label || node.props.label === label)),
    choose: label => render().find(node => node.type === 'Action' && node.props.accessibilityLabel === label).props.onPress() };
}

test('history filters stage frequency and month in one sheet until Apply', () => {
  const view = panel('HistoryFilterSheet', { value: { cadence: 'Monthly', month: '2026-12-01', year: '2026' },
    months: ['2026-12-01', '2026-11-01'], years: ['2026'] });
  view.choose('Weekly');
  view.choose(model.dateText('2026-11-01', { month: 'long', year: 'numeric' }));
  assert.deepEqual(view.applied, []);
  assert.equal(view.render().filter(node => node.type === 'Sheet').length, 1);
  assert.ok(!view.render().some(node => node.type === 'Dropdown'));
  view.find('Button', 'Apply filters').props.onPress();
  assert.deepEqual(view.applied, [{ cadence: 'Weekly', month: '2026-11-01', year: '2026' }]);
});

test('closing discards draft selections and yearly history offers all recorded years', () => {
  const value = { cadence: 'Monthly', month: '2026-12-01', year: '2026' };
  const view = panel('HistoryFilterSheet', { value, months: ['2026-12-01'], years: ['2026', '2025'] });
  view.choose('Yearly');
  assert.ok(!view.render().some(node => node.props.accessibilityLabel === 'Budget year'));
  view.find('Sheet').props.onClose();
  assert.equal(view.closed.length, 1);
  assert.deepEqual(view.applied, []);
  assert.equal(value.cadence, 'Monthly');
});

test('large text and narrow windows stack frequency controls without truncating labels', () => {
  for (const dimensions of [{ width: 320, fontScale: 1 }, { width: 390, fontScale: 1.6 }]) {
    const view = panel('HistoryFilterSheet', { value: { cadence: 'Monthly', month: '2026-12-01', year: '2026' },
      months: ['2026-12-01'], years: ['2026'] }, dimensions);
    const group = view.find('View', 'Budget history frequency');
    assert.ok(group.props.style.includes(false));
    for (const label of ['Weekly', 'Monthly', 'Yearly']) {
      const option = view.find('Action', label);
      assert.equal(option.props.accessibilityRole, 'radio');
      assert.equal(option.props.accessibilityState.checked, label === 'Monthly');
    }
  }
});

test('custom spending dates use the embedded calendar inside one sheet and apply inclusively', () => {
  const dates = { start: '2026-12-01', end: '2026-12-31' };
  const view = panel('SpendingFilterSheet', { value: { mode: 'Month', month: dates.start, custom: dates },
    dates, periods: [model.monthPeriod(dates.start)], earliest: dates.start, today: '2026-12-11', weekStart: 'Sunday' });
  view.choose('Custom dates');
  assert.equal(view.render().filter(node => node.type === 'Sheet').length, 1);
  assert.deepEqual(view.applied, []);
  const start = '2026-12-06', end = '2026-12-12';
  const full = { month: 'long', day: 'numeric', year: 'numeric', weekday: 'long' };
  view.choose(model.dateText(start, full));
  view.choose(model.dateText(end, full));
  view.find('Button', 'Apply filters').props.onPress();
  assert.deepEqual(view.applied, [{ mode: 'Custom', month: dates.start, custom: { start, end } }]);
});
