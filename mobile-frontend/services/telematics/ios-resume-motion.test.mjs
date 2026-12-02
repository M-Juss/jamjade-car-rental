import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
function harness({ delayStart = false, failedRead = false } = {}) {
  const exports = {}, readings = [], errors = [], cancelled = [], timers = [];
  let resolveStart;
  const native = {
    beginRentalMotion: async seconds => { assert.equal(seconds, 0); return delayStart ? new Promise(resolve => { resolveStart = resolve; }) : 'capture-a'; },
    readRentalMotion: async id => {
      assert.equal(id, 'capture-a'); if (failedRead) throw Error('interrupted');
      return JSON.stringify({ rows: Array.from({ length: 6 }, (_, i) => [i * 20, 1, 2, 12, .1, .2, .3, 0, 0, 10]) });
    },
    cancelRentalMotion: async id => { cancelled.push(id); },
  };
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./ios-resume-motion.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, Error, setTimeout: callback => { timers.push(callback); return timers.length; }, clearTimeout() {},
    require: name => { assert.equal(name, '@/modules/rc-recorder/rental-motion'); return { default: native, assertRentalMotionBuild() {} }; } });
  return { subscription: exports.subscribeIosResumeMotion(value => readings.push(value), error => errors.push(error)), readings, errors, cancelled, timers,
    start: () => resolveStart('capture-a') };
}
test('iOS resume preserves canonical linear/gravity and XYZ rate units at the shared bounded rate', async () => {
  const h = harness(); await settle();
  assert.equal(h.readings.length, 3);
  assert.deepEqual(h.readings.map(value => value.acceleration.timestamp), [0, .06, .1]);
  const value = h.readings[0];
  assert.equal(value.acceleration.z, 2); assert.equal(value.accelerationIncludingGravity.z, -8);
  assert.equal(value.rotationRate.alpha, .1 * (180 / Math.PI));
  assert.equal(value.rotationRate.beta, .2 * (180 / Math.PI));
  assert.equal(value.rotationRate.gamma, .3 * (180 / Math.PI));
  h.subscription.remove(); await settle(); assert.deepEqual(h.cancelled, ['capture-a']);
});
test('leaving during asynchronous native startup cancels only that late capture', async () => {
  const h = harness({ delayStart: true }); h.subscription.remove(); h.start(); await settle();
  assert.deepEqual(h.cancelled, ['capture-a']); assert.equal(h.readings.length, 0); assert.equal(h.timers.length, 0);
});
test('native interruption cancels the scoped capture and reaches the existing resume error path', async () => {
  const h = harness({ failedRead: true }); await settle();
  assert.equal(h.errors.length, 1); assert.deepEqual(h.cancelled, ['capture-a']); assert.equal(h.timers.length, 0);
});
