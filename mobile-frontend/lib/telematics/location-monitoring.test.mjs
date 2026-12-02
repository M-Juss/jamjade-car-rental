import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./location-monitoring.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports });

test('iOS permission-sheet inactivity preserves an explicit start while background exit still stops app-open sharing', () => {
  const { isLocationForeground } = exports;
  for (const platform of ['android', 'ios']) {
    assert.equal(isLocationForeground('active', platform), true);
    assert.equal(isLocationForeground('background', platform), false);
    assert.equal(isLocationForeground('unknown', platform), false);
  }
  assert.equal(isLocationForeground('inactive', 'ios'), true);
  assert.equal(isLocationForeground('inactive', 'android'), false);
});
