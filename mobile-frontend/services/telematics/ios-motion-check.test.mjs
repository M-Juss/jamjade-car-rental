import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, dependencies) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, setTimeout, clearTimeout, require: name => {
    assert(name in dependencies, name); return dependencies[name];
  } });
  return exports;
}
const channel = { count: 2, background_count: 0, gaps: 0, max_gap_ms: 20, invalid_count: 0, stale_count: 0, clock_drops: 0 };
const gps = { enabled: false, fix_count: 0, background_fix_count: 0, max_gap_ms: 0, last_accuracy_m: null };
const result = { version: 4, running: true, reason: 'running', elapsed_ms: 40, duration_ms: 60000, requested_hz: 50,
  channels: { accelerometer: channel, gyroscope: channel, device_motion: channel }, gps };

function harness({ platform = 'ios', available = true, permission = true, request, start, status, access = 'ready', prepare } = {}) {
  const calls = [];
  let listener;
  const app = { currentState: 'active', addEventListener: (_event, callback) => {
    listener = callback; return { remove() { listener = undefined; } };
  } };
  const native = {
    start: async (consent, gpsConsent, seconds) => { calls.push(['start', consent, gpsConsent, seconds]); return start ? start() : { ...result, duration_ms: seconds * 1000, gps: { ...gps, enabled: gpsConsent } }; },
    status: async () => { calls.push(['status']); return status ?? { ...result, running: false, reason: 'not_started', channels: {} }; },
    stop: async () => { calls.push(['stop']); return { ...result, running: false, reason: 'stopped' }; },
    clear: async () => { calls.push(['clear']); },
  };
  const module = load('../../modules/rc-recorder/ios-motion-check.ts', {
    expo: { requireOptionalNativeModule: name => { assert.equal(name, 'JamJadeIosMotionCheck'); return available ? native : null; } }, zod: require('zod'),
  });
  const service = load('./ios-motion-check.ts', {
    'react-native': { AppState: app, Platform: { OS: platform } },
    'expo-sensors': { DeviceMotion: { requestPermissionsAsync: async () => { calls.push(['permission']); return request ? request() : { granted: permission }; } } },
    '@/modules/rc-recorder/ios-motion-check': module,
    '@/lib/telematics/location-monitoring': load('../../lib/telematics/location-monitoring.ts', {}),
    './background-location-access': { prepareRentalBackgroundAccess: async current => {
      calls.push(['gps-permission']);
      return prepare ? prepare(current) : { status: access };
    } },
  });
  return { ...service, calls, app, change: state => { app.currentState = state; listener?.(state); } };
}

test('the native check stays inert until an explicit current foreground action requests access', async () => {
  const h = harness();
  assert.deepEqual(h.calls, []);
  assert.equal(await h.startIosMotionCheck(() => false), null);
  assert.deepEqual(h.calls, []);
  h.app.currentState = 'background';
  assert.equal(await h.startIosMotionCheck(() => true), null);
  assert.deepEqual(h.calls, []);
  h.app.currentState = 'active';
  assert.equal((await h.startIosMotionCheck(() => true)).running, true);
  assert.deepEqual(h.calls, [['status'], ['permission'], ['start', true, false, 60]]);
});

test('unsupported platforms, old builds and permission denial cannot start the sensor check', async () => {
  for (const options of [{ platform: 'android' }, { available: false }, { permission: false }]) {
    const h = harness(options);
    await assert.rejects(h.startIosMotionCheck(() => true), h.IosMotionCheckIssue);
    assert.equal(h.calls.some(call => call[0] === 'start'), false);
    if (!options.permission) assert.equal(h.calls.filter(call => call[0] === 'permission').length, options.permission === false ? 1 : 0);
  }
});

test('navigation away during a system prompt cancels collection before it starts', async () => {
  let answer, current = true;
  const h = harness({ request: () => new Promise(resolve => { answer = resolve; }) });
  const action = h.startIosMotionCheck(() => current);
  await new Promise(resolve => setImmediate(resolve));
  current = false;
  answer({ granted: true });
  assert.equal(await action, null);
  assert.deepEqual(h.calls, [['status'], ['permission']]);
});

test('a granted iOS system prompt waits for activation, while a real background exit cancels the start', async () => {
  for (const next of ['active', 'background']) {
    let answer;
    const h = harness({ request: () => new Promise(resolve => { answer = resolve; }) });
    const action = h.startIosMotionCheck(() => true);
    await new Promise(resolve => setImmediate(resolve));
    h.app.currentState = 'inactive';
    answer({ granted: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.calls.some(call => call[0] === 'start'), false);
    h.change(next);
    assert.equal((await action)?.running ?? false, next === 'active');
  }
});

test('a late start is cleared before a subsequent start; cleanup never stops the newer check', async () => {
  let release, current = true, started;
  const starting = new Promise(resolve => { started = resolve; });
  let starts = 0;
  const h = harness({ start: async () => {
    if (++starts === 1) { started(); await new Promise(resolve => { release = resolve; }); }
    return result;
  } });
  const first = h.startIosMotionCheck(() => current);
  await starting;
  current = false;
  const clear = h.clearIosMotionCheck();
  const second = h.startIosMotionCheck(() => true);
  release();
  assert.equal(await first, null);
  await clear;
  assert.equal((await second).running, true);
  assert.deepEqual(h.calls.filter(call => !['permission', 'status'].includes(call[0])), [['start', true, false, 60], ['clear'], ['clear'], ['start', true, false, 60]]);
});

test('invalid native responses trigger cleanup; summaries expose no original readings', async () => {
  const invalid = harness({ start: () => ({ ...result, elapsed_ms: 60001 }) });
  await assert.rejects(invalid.startIosMotionCheck(() => true));
  assert.deepEqual(invalid.calls.at(-1), ['clear']);
  const valid = harness({ status: { ...result, raw_samples: [[1, 2, 3]], channels: { accelerometer: { ...channel, vectors: [1, 2, 3] } } } });
  const read = await valid.readIosMotionCheck();
  assert.equal('raw_samples' in read, false);
  assert.equal('vectors' in read.channels.accelerometer, false);
  assert.equal((await valid.stopIosMotionCheck()).running, false);
  await valid.clearIosMotionCheck();
  assert.deepEqual(valid.calls.map(call => call[0]), ['status', 'stop', 'clear']);
});

test('GPS is prepared only for explicit GPS consent and starts only after Always access is ready', async () => {
  const h = harness();
  const value = await h.startIosMotionCheck(() => true, true);
  assert.equal(value.gps.enabled, true);
  assert.deepEqual(h.calls, [['status'], ['permission'], ['gps-permission'], ['start', true, true, 60]]);
  for (const access of ['foreground_required', 'background_required', 'services_disabled', 'unavailable']) {
    const denied = harness({ access });
    await assert.rejects(denied.startIosMotionCheck(() => true, true), denied.IosMotionCheckIssue);
    assert.equal(denied.calls.some(call => call[0] === 'start'), false);
  }
});

test('cancellation during GPS permission preparation cannot start either collector', async () => {
  let finish, current = true;
  const h = harness({ prepare: () => new Promise(resolve => { finish = resolve; }) });
  const action = h.startIosMotionCheck(() => current, true);
  await new Promise(resolve => setImmediate(resolve));
  current = false;
  finish({ status: 'ready' });
  assert.equal(await action, null);
  assert.equal(h.calls.some(call => call[0] === 'start'), false);
});

test('a wrong native mode is cleared, and GPS summaries expose no coordinates', async () => {
  const h = harness({ start: () => result });
  await assert.rejects(h.startIosMotionCheck(() => true, true), h.IosMotionCheckIssue);
  assert.deepEqual(h.calls.at(-1), ['clear']);
  const summary = await harness({ status: { ...result, gps: { ...gps, latitude: 0, longitude: 0, locations: [] } } }).readIosMotionCheck();
  assert.deepEqual(Object.keys(summary.gps), Object.keys(gps));
});

test('an old native diagnostic or an already running check cannot request GPS permission', async () => {
  for (const status of [{ ...result, version: 2 }, { ...result, version: 3 }, result]) {
    const h = harness({ status });
    await assert.rejects(h.startIosMotionCheck(() => true, true), h.IosMotionCheckIssue);
    assert.deepEqual(h.calls, [['status']]);
  }
});


test('the extended check requires GPS consent and forwards its explicit bounded duration', async () => {
  const denied = harness();
  await assert.rejects(denied.startIosMotionCheck(() => true, false, 600), denied.IosMotionCheckIssue);
  await assert.rejects(denied.startIosMotionCheck(() => true, true, 601), denied.IosMotionCheckIssue);
  assert.deepEqual(denied.calls, []);
  const h = harness();
  assert.equal((await h.startIosMotionCheck(() => true, true, 600)).duration_ms, 600000);
  assert.deepEqual(h.calls, [['status'], ['permission'], ['gps-permission'], ['start', true, true, 600]]);
});

test('a shorter native run cannot silently replace the agreed 10-minute check', async () => {
  const h = harness({ start: () => ({ ...result, gps: { ...gps, enabled: true } }) });
  await assert.rejects(h.startIosMotionCheck(() => true, true, 600), h.IosMotionCheckIssue);
  assert.deepEqual(h.calls.at(-1), ['clear']);
});

test('extended summaries accept the deadline but reject overrun, unbounded and motion-only long runs', async () => {
  const completed = { ...result, running: false, reason: 'completed', duration_ms: 600000, elapsed_ms: 600000, gps: { ...gps, enabled: true } };
  assert.equal((await harness({ status: completed }).readIosMotionCheck()).elapsed_ms, 600000);
  for (const invalid of [{ ...completed, elapsed_ms: 600001 }, { ...completed, duration_ms: 120000 }, { ...completed, gps }]) {
    await assert.rejects(harness({ status: invalid }).readIosMotionCheck());
  }
});
