import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import * as model from '../src/local/model.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = ts.transpileModule(readFileSync('src/screens/ExpenseForm.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function editor({ existing, place = Promise.resolve({ merchant: 'Makati City' }), fail = false, canGoBack = true } = {}) {
  const state = [], effects = [], events = [];
  let cursor = 0, tree;
  const hook = initial => {
    const index = cursor++;
    if (!(index in state)) state[index] = initial;
    return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
  };
  const components = new Proxy({}, { get: (_, name) => name });
  const ledger = {
    expenses: existing ? [existing] : [], categories: [{ id: 'food', label: 'Food' }], category: () => ({ label: 'Food' }),
    saveExpense: async (draft, id) => {
      events.push(['save', draft, id]);
      if (fail) { fail = false; throw new Error('Disk unavailable'); }
      return { ...draft, id: id ?? 'new', date: existing?.date ?? '2026-12-07' };
    },
    deleteExpense: async id => {
      events.push(['delete', id]);
      if (fail) { fail = false; throw new Error('Disk unavailable'); }
    },
  };
  const dependencies = name => {
    if (name === 'react') return { useState: hook, useRef: value => hook({ current: value })[0],
      useEffect: effect => { hook(); if (!tree) effects.push(effect); } };
    if (name === 'react/jsx-runtime') return require(name);
    if (name === 'react-native') return { View: 'View', TextInput: 'TextInput', StyleSheet: { create: value => value },
      AccessibilityInfo: { announceForAccessibility() {} }, Keyboard: { dismiss() {} } };
    if (name === 'expo-router') return { useLocalSearchParams: () => ({ id: existing?.id }),
      useRouter: () => ({ canGoBack: () => canGoBack, back: () => events.push(['back']),
        replace: path => events.push(['replace', path]) }) };
    if (name === '../local/ledger') return { useLedger: () => ledger };
    if (name === '../local/model') return model;
    if (name === '../local/expensePlace') return { unavailablePlace: 'Location unavailable',
      detectExpensePlace: () => { events.push(['detect']); return place; } };
    if (name === '../components/Toast') return { useToast: () => message => events.push(['toast', message]) };
    if (name === '../theme/ThemeProvider') return { useTheme: () => ({ palette: {} }) };
    if (name === '../theme/tokens') return { radius: {}, space: {}, type: {} };
    return components;
  };
  const module = { exports: {} };
  new Function('require', 'exports', 'module', source)(dependencies, module.exports, module);
  const render = () => {
    cursor = 0;
    const element = module.exports.default();
    tree = element.type(element.props);
    effects.splice(0).forEach(effect => effect());
    return tree;
  };
  function nodes(node) {
    if (!node || typeof node !== 'object') return [];
    return [node, ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child))];
  }
  const find = (type, property, value) => nodes(tree).find(node => node.type === type && node.props[property] === value);
  render();
  if (!existing) {
    find('TextInput', 'accessibilityLabel', 'Amount in Philippine pesos').props.onChangeText('120.50');
    find('Action', 'accessibilityLabel', 'Choose a category').props.onPress();
    render();
    find('SelectionSheet', 'title', 'Select a category').props.onSelect('food');
    render();
  }
  return { events, render, nodes: () => nodes(tree), find, save: () => find('Button', 'label', 'Save expense').props.onPress() };
}

test('creation hides place, waits for detection, saves once and returns with a toast', async () => {
  let resolve;
  const form = editor({ place: new Promise(done => { resolve = done; }) });
  assert.ok(!form.nodes().some(node => node.props.children === 'Place'));
  const saving = form.save();
  await form.save();
  assert.deepEqual(form.events, [['detect']]);
  resolve({ merchant: 'Makati City' });
  await saving;
  assert.deepEqual(form.events.slice(1, 3), [
    ['save', { amount: 12050, category: 'food', merchant: 'Makati City', notes: '' }, undefined], ['back'],
  ]);
  assert.equal(form.events[3][0], 'toast');
  assert.equal(form.events[3][1].title, 'Expense saved');
});

test('failed saves preserve input and only show success after a successful retry', async () => {
  const form = editor({ fail: true, canGoBack: false, place: Promise.resolve({ merchant: 'Location unavailable' }) });
  await form.save();
  form.render();
  assert.ok(!form.events.some(([name]) => name === 'back' || name === 'toast' || name === 'replace'));
  assert.equal(form.find('TextInput', 'accessibilityLabel', 'Amount in Philippine pesos').props.value, '120.50');
  await form.find('Button', 'label', 'Retry save').props.onPress();
  assert.equal(form.events.filter(([name]) => name === 'save').length, 2);
  assert.deepEqual(form.events.at(-2), ['replace', '/expenses']);
  assert.equal(form.events.at(-1)[0], 'toast');
});

test('editing keeps the recorded place without requesting a new location', async () => {
  const existing = { id: 'old', amount: 12050, category: 'food', merchant: 'Original place', notes: '', date: '2026-12-01' };
  const form = editor({ existing });
  assert.ok(form.nodes().some(node => node.props.children === 'Original place'));
  await form.save();
  assert.ok(!form.events.some(([name]) => name === 'detect'));
  assert.equal(form.events[0][1].merchant, 'Original place');
  assert.equal(form.events[0][2], 'old');
  assert.equal(form.events.at(-1)[1].title, 'Expense updated');
});

test('confirmed deletion returns with one toast after the write completes', async () => {
  const existing = { id: 'old', amount: 12050, category: 'food', merchant: 'Original place', notes: '', date: '2026-12-01' };
  const form = editor({ existing });
  form.nodes()[0].props.headerAction.props.onPress();
  form.render();
  assert.deepEqual(form.events, []);
  const remove = form.find('Button', 'label', 'Delete').props.onPress;
  const deleting = remove();
  assert.deepEqual(form.events, [['delete', 'old']]);
  await remove();
  await deleting;
  assert.deepEqual(form.events, [
    ['delete', 'old'], ['back'],
    ['toast', { title: 'Expense deleted', detail: `${model.money(existing.amount, true)} · Removed from this device` }],
  ]);
});

test('failed deletion keeps confirmation open and only toasts after retry succeeds', async () => {
  const existing = { id: 'old', amount: 12050, category: 'food', merchant: 'Original place', notes: '', date: '2026-12-01' };
  const form = editor({ existing, fail: true, canGoBack: false });
  form.nodes()[0].props.headerAction.props.onPress();
  form.render();
  await form.find('Button', 'label', 'Delete').props.onPress();
  form.render();
  assert.deepEqual(form.events, [['delete', 'old']]);
  assert.ok(form.find('Sheet', 'title', 'Delete expense?'));
  assert.ok(form.find('Status', 'error', true));
  await form.find('Button', 'label', 'Delete').props.onPress();
  assert.deepEqual(form.events.at(-2), ['replace', '/expenses']);
  assert.equal(form.events.at(-1)[1].title, 'Expense deleted');
});
