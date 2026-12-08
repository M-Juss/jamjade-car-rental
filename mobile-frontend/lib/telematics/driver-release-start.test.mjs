import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function store() {
  let now = 1000;
  const exports = {};
  const source = readFileSync(new URL('./driver-release-start.ts', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, Date: { now: () => now } });
  return { ...exports, advance: ms => { now += ms; } };
}

test('a confirmed release is consumed once by the matching Driver and booking', () => {
  const s = store();
  s.armDriverReleaseStart(7, 'BK-1');
  assert.equal(s.takeDriverReleaseStart(8, 'BK-1'), false);
  assert.equal(s.takeDriverReleaseStart(7, 'BK-2'), false);
  assert.equal(s.takeDriverReleaseStart(7, 'BK-1'), true);
  assert.equal(s.takeDriverReleaseStart(7, 'BK-1'), false);
});

test('late navigation cannot start monitoring from an expired release request', () => {
  const s = store();
  s.armDriverReleaseStart(7, 'BK-1');
  s.advance(60_000);
  assert.equal(s.takeDriverReleaseStart(7, 'BK-1'), false);
  assert.equal(s.getDriverReleaseStart(), null);
});

test('Pause or account cleanup clears the one-time request and subscriptions can detach', () => {
  const s = store();
  let changes = 0;
  const unsubscribe = s.subscribeDriverReleaseStart(() => { changes++; });
  s.armDriverReleaseStart(7, 'BK-1');
  s.clearDriverReleaseStart();
  assert.equal(s.takeDriverReleaseStart(7, 'BK-1'), false);
  assert.equal(changes, 2);
  unsubscribe();
  s.armDriverReleaseStart(8, 'BK-2');
  assert.equal(changes, 2);
});
