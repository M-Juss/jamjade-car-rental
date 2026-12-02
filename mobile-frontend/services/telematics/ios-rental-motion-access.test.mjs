import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function harness({ granted = true, access = 'ready', foreground = true, cancelAtPermission = false } = {}) {
  const exports = {}, calls = []; let current = true;
  const dependencies = {
    'react-native': { AppState: { currentState: foreground ? 'active' : 'background' } },
    'expo-sensors': { DeviceMotion: { requestPermissionsAsync: async () => { calls.push('motion'); if (cancelAtPermission) current = false; return { granted }; } } },
    './ios-motion-check': { foregroundAfterPermission: async isCurrent => isCurrent() && foreground },
    './background-location-access': { prepareRentalBackgroundAccess: async isCurrent => { assert(isCurrent()); calls.push('location'); return { status: access }; } },
  };
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./ios-rental-motion-access.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
  return { run: () => exports.prepareIosRentalMotion(() => current), calls };
}
test('consented iOS start requires both motion and ready background location access', async () => {
  const h = harness(); await h.run(); assert.deepEqual(h.calls, ['motion', 'location']);
});
test('denial or navigation cancellation prevents later location prompts and startup', async () => {
  for (const options of [{ granted: false }, { cancelAtPermission: true }, { foreground: false }]) {
    const h = harness(options); await assert.rejects(h.run()); assert(!h.calls.includes('location'));
  }
});
test('incomplete Always location access fails before native monitoring can start', async () => {
  const h = harness({ access: 'settings_required' }); await assert.rejects(h.run(), /Always location/);
});
