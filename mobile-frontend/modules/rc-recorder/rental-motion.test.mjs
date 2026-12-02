import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { z } from 'zod';

function adapter(platform, capabilities) {
  const exports = {}, android = { platform: 'android' }, ios = capabilities === null ? null : { capabilities: () => capabilities };
  let lookups = 0;
  const dependencies = {
    expo: { requireOptionalNativeModule: name => { lookups++; assert.equal(name, 'JamJadeIosMotionRuntime'); return ios; } },
    'react-native': { Platform: { OS: platform } }, zod: { z }, './index': { default: android },
  };
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./rental-motion.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
  return { ...exports, android, ios, lookups };
}
test('Android retains its existing native adapter without resolving an iOS collector', () => {
  const h = adapter('android', null); h.assertRentalMotionBuild();
  assert.equal(h.default, h.android); assert.equal(h.lookups, 0);
});
test('iOS requires the canonical source, calibration protocol and existing feature count', () => {
  const h = adapter('ios', { version: 1, calibration_protocol: 5, sensor_source: 'ios_core_motion_canonical_v1', feature_count: 35 });
  h.assertRentalMotionBuild(); assert.equal(h.default, h.ios);
});
test('Expo Go, an old iOS binary or a mismatched model contract fails before capture', () => {
  for (const value of [null, {}, { version: 1, calibration_protocol: 4, sensor_source: 'android_sensor_manager_v2', feature_count: 35 }]) {
    assert.throws(() => adapter('ios', value).assertRentalMotionBuild(), /updated iOS app/);
  }
});
