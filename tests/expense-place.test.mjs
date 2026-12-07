import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = ts.transpileModule(readFileSync('src/local/expensePlace.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function locationService(overrides = {}, timers = { setTimeout, clearTimeout }) {
  const location = {
    Accuracy: { High: 4 },
    requestForegroundPermissionsAsync: async () => ({ granted: true }),
    hasServicesEnabledAsync: async () => true,
    getCurrentPositionAsync: async () => ({ coords: { latitude: 14.6, longitude: 121.0 } }),
    reverseGeocodeAsync: async () => [{ name: 'Sample Street', street: 'Sample Street', city: 'Sample City' }],
    ...overrides,
  };
  const module = { exports: {} };
  new Function('require', 'exports', 'module', 'setTimeout', 'clearTimeout', source)(
    name => { assert.equal(name, 'expo-location'); return location; },
    module.exports, module, timers.setTimeout, timers.clearTimeout,
  );
  return module.exports;
}

test('detects a current address with permission and avoids repeated address parts', async () => {
  const service = locationService({
    getCurrentPositionAsync: async options => {
      assert.deepEqual(options, { accuracy: 4 });
      return { coords: { latitude: 14.6, longitude: 121.0 } };
    },
    reverseGeocodeAsync: async coords => {
      assert.deepEqual(coords, { latitude: 14.6, longitude: 121.0 });
      return [{ name: 'Sample Street', street: 'Sample Street', city: 'Sample City' }];
    },
  });
  assert.deepEqual(await service.detectExpensePlace(), { merchant: 'Sample Street, Sample City' });
});

test('permission denial and disabled location never attempt to read the position', async () => {
  for (const overrides of [
    { requestForegroundPermissionsAsync: async () => ({ granted: false }) },
    { hasServicesEnabledAsync: async () => false },
  ]) {
    const service = locationService({ ...overrides,
      getCurrentPositionAsync: () => assert.fail('Must not read location'),
    });
    const result = await service.detectExpensePlace();
    assert.equal(result.merchant, service.unavailablePlace);
    assert.match(result.message, /save/i);
  }
});

test('permission, GPS, and offline geocoder failures keep expenses saveable', async () => {
  for (const method of ['requestForegroundPermissionsAsync', 'hasServicesEnabledAsync',
    'getCurrentPositionAsync', 'reverseGeocodeAsync']) {
    const service = locationService({ [method]: async () => { throw new Error('Unavailable'); } });
    const result = await service.detectExpensePlace();
    assert.equal(result.merchant, service.unavailablePlace);
    assert.match(result.message, /retry/i);
  }
});

test('empty addresses use an honest fallback and long addresses fit existing storage', async () => {
  for (const addresses of [[], [{}], [{ name: '   ' }]]) {
    const service = locationService({ reverseGeocodeAsync: async () => addresses });
    assert.equal((await service.detectExpensePlace()).merchant, service.unavailablePlace);
  }
  const service = locationService({ reverseGeocodeAsync: async () => [
    { name: 'A'.repeat(120), street: 'Sample Street', city: 'Sample City' },
  ] });
  assert.equal((await service.detectExpensePlace()).merchant.length, 100);
});

test('a stalled lookup times out after 12 seconds and clears its timer', async () => {
  let cleared = false;
  const service = locationService({ getCurrentPositionAsync: () => new Promise(() => {}) }, {
    setTimeout: (callback, milliseconds) => {
      assert.equal(milliseconds, 12000);
      queueMicrotask(callback);
      return 1;
    },
    clearTimeout: handle => { assert.equal(handle, 1); cleared = true; },
  });
  assert.equal((await service.detectExpensePlace()).merchant, service.unavailablePlace);
  assert.equal(cleared, true);
});
