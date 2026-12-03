import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function harness({ platform = 'ios', granted = true, services = true, deferred = false, startFails = false } = {}) {
  const exports = {}, timers = new Map(), states = new Set();
  let clock = 0, nextTimer = 0, current = true, callback, onError, resolveSubscription;
  let removals = 0, watches = 0, singleReads = 0, options;
  const epoch = Date.UTC(2026, 11, 3);
  class ClockDate extends Date { static now() { return epoch + clock; } }
  const app = { currentState: 'active', addEventListener(_, listener) {
    states.add(listener); return { remove() { states.delete(listener); } };
  } };
  const fix = (accuracy, values = {}, timestamp = epoch + clock) => ({
    coords: { latitude: 14, longitude: 121, accuracy, speed: 0, heading: 0, ...values }, timestamp,
  });
  const subscription = { remove() { removals++; } };
  const native = {
    Accuracy: { High: 4, Highest: 5 },
    hasServicesEnabledAsync: async () => services,
    getForegroundPermissionsAsync: async () => ({ granted }),
    getCurrentPositionAsync: async value => { singleReads++; options = value; return fix(27); },
    watchPositionAsync: async (value, reading, error) => {
      watches++; options = value; callback = reading; onError = error;
      if (startFails) throw Error('native details');
      return deferred ? new Promise(resolve => { resolveSubscription = resolve; }) : subscription;
    },
    startLocationUpdatesAsync() { throw Error('Setup must not register background GPS'); },
  };
  function timer(callback, delay, interval = false) {
    const id = ++nextTimer; timers.set(id, { callback, at: clock + delay, interval: interval ? delay : 0 }); return id;
  }
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./location-readiness.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, Date: ClockDate, Error,
    setTimeout: (callback, delay) => timer(callback, delay), clearTimeout: id => timers.delete(id),
    setInterval: (callback, delay) => timer(callback, delay, true), clearInterval: id => timers.delete(id),
    require: name => {
      if (name === 'react-native') return { Platform: { OS: platform }, AppState: app };
      assert.equal(name, 'expo-location'); return native;
    } });
  return {
    start: () => exports.getFreshLocationFix(() => current),
    emit: (accuracy, values, timestamp) => callback(fix(accuracy, values, timestamp)),
    interrupt: () => onError('native details'), finishSubscription: () => resolveSubscription(subscription),
    cancel() { current = false; },
    background() { app.currentState = 'background'; for (const listener of states) listener('background'); },
    advance(ms) {
      const target = clock + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, value]) => value.at <= target).sort((a,b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, value] = due; clock = value.at;
        if (value.interval) value.at += value.interval; else timers.delete(id);
        value.callback();
      }
      clock = target;
    },
    get watches() { return watches; }, get singleReads() { return singleReads; }, get options() { return options; },
    get removals() { return removals; }, get listeners() { return states.size; }, get timers() { return timers.size; },
  };
}
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

test('iOS waits through an 8.1 km first fix and returns a subsequent accurate fix', async () => {
  const h = harness(); let finished = false;
  const result = h.start().then(value => { finished = true; return value; }); await settle();
  h.emit(8100); await settle(); assert.equal(finished, false);
  h.advance(1000); h.emit(27); const value = await result;
  assert.equal(value.accuracy, 27); assert.equal(h.options.accuracy, 5);
  assert.equal(h.singleReads, 0); assert.equal(h.removals, 1);
  assert.equal(h.listeners, 0); assert.equal(h.timers, 0);
});

test('the bounded wait submits the best real poor fix for Laravel to reject without inventing accuracy', async () => {
  const h = harness(); const result = h.start(); await settle();
  h.emit(8100); h.emit(150); h.emit(600); h.advance(30000);
  const value = await result; assert.equal(value.accuracy, 150);
  assert.equal(h.removals, 1); assert.equal(h.listeners, 0); assert.equal(h.timers, 0);
});

test('stale, invalid, unknown and future fixes cannot replace a valid fresh reading', async () => {
  const h = harness(); const result = h.start(); await settle();
  h.emit(1, {}, Date.UTC(2026,11,2)); h.emit(1, {}, Date.UTC(2026,11,4));
  h.emit(null); h.emit(-1); h.emit(NaN); h.emit(1, { latitude: 91 });
  h.emit(40); assert.equal((await result).accuracy, 40); assert.equal(h.removals, 1);
});

test('no usable location times out with cleanup instead of supplying fake evidence', async () => {
  const h = harness(); const result = h.start(); const rejected = assert.rejects(result, /fresh GPS reading/);
  await settle(); h.emit(null); h.advance(30000); await rejected;
  assert.equal(h.removals, 1); assert.equal(h.timers, 0); assert.equal(h.listeners, 0);
});

for (const action of ['background', 'cancel']) test(`${action} stops setup GPS and discards the candidate fix`, async () => {
  const h = harness(); const result = h.start(); const rejected = assert.rejects(result, /paused/);
  await settle(); h.emit(8100); h[action](); h.advance(200); await rejected;
  assert.equal(h.removals, 1); assert.equal(h.timers, 0); assert.equal(h.listeners, 0);
});

test('a successful callback before subscription resolution still removes the late native watcher', async () => {
  const h = harness({ deferred: true }); const result = h.start(); await settle();
  h.emit(27); assert.equal((await result).accuracy, 27); assert.equal(h.removals, 0);
  h.finishSubscription(); await settle(); assert.equal(h.removals, 1); assert.equal(h.timers, 0);
});

test('navigation cancellation during native registration removes only that late watcher', async () => {
  const h = harness({ deferred: true }); const result = h.start(); const rejected = assert.rejects(result, /paused/);
  await settle(); h.cancel(); h.advance(200); await rejected;
  h.emit(27); h.finishSubscription(); await settle(); assert.equal(h.removals, 1); assert.equal(h.timers, 0);
});

test('permission denial and disabled services cannot start GPS', async () => {
  for (const options of [{ granted: false }, { services: false }]) {
    const h = harness(options); await assert.rejects(h.start()); assert.equal(h.watches, 0); assert.equal(h.singleReads, 0);
  }
});

test('cancellation before checking permissions does not start GPS', async () => {
  const h = harness(); h.cancel(); await assert.rejects(h.start(), /paused/); assert.equal(h.watches, 0);
});

test('provider failure stops the watcher without exposing native error details', async () => {
  const h = harness(); const result = h.start(); const rejected = assert.rejects(result, /GPS readings were interrupted/);
  await settle(); h.interrupt(); await rejected;
  assert.equal(h.removals, 1); assert.equal(h.listeners, 0); assert.equal(h.timers, 0);
  const failure = harness({ startFails: true }); await assert.rejects(failure.start(), /could not start/);
  assert.equal(failure.listeners, 0); assert.equal(failure.timers, 0);
});

test('unavailable iOS course and speed become nullable backend fields', async () => {
  const h = harness(); const result = h.start(); await settle(); h.emit(27, { speed: -1, heading: -1 });
  const value = await result; assert.equal(value.speed, null); assert.equal(value.heading, null);
});

test('Android keeps its existing single High-accuracy request without starting a watcher', async () => {
  const h = harness({ platform: 'android' }); const value = await h.start();
  assert.equal(value.accuracy, 27); assert.equal(h.singleReads, 1); assert.equal(h.watches, 0);
  assert.equal(h.options.accuracy, 4); assert.equal(h.timers, 0); assert.equal(h.listeners, 0);
});
