import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const settle = () => new Promise(resolve => setImmediate(resolve));
const id = '11111111-1111-4111-8111-111111111111';
const nextId = '22222222-2222-4222-8222-222222222222';
const channel = { count: 5, background_count: 3, invalid_count: 0, duplicate_count: 0, backward_count: 0, gaps: 1, max_gap_ms: 350, segments: 2 };
const record = { id, started_at: '2026-12-02T12:00:00Z', state: 'recording', duration_ms: 1000,
  unknown_tail: false, integrity: 'checkpointed', channels: { accelerometer: channel } };
const snapshot = active => ({ version: 1, source: 'ios_core_motion_v3', running: Boolean(active), records: [], ...(active ? { active } : {}) });
function load(path, dependencies) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, performance: { now: () => 0 }, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
  return exports;
}
function harness({ platform = 'ios', permission = true, access = 'ready', lease, get, request, prepare, start, unlock } = {}) {
  const calls = [], app = { currentState: 'active' };
  let active, starts = 0;
  const native = {
    unlock: async (owner, seconds) => { calls.push(['unlock', owner, seconds]); return JSON.stringify(unlock ? unlock() : snapshot(active)); },
    start: async (consent, gpsConsent) => {
      calls.push(['start', consent, gpsConsent]);
      active = { ...record, id: starts++ === 0 ? id : nextId };
      return JSON.stringify(start ? await start(active) : snapshot(active));
    },
    status: async () => { calls.push(['status']); return JSON.stringify(snapshot(active)); },
    stop: async recordingId => { calls.push(['stop', recordingId]); if (active?.id === recordingId) active = undefined; return JSON.stringify(snapshot(active)); },
    verify: async recordingId => { calls.push(['verify', recordingId]); return JSON.stringify(snapshot(active)); },
    delete: async recordingId => { calls.push(['delete', recordingId]); return JSON.stringify(snapshot(active)); },
    lock: async () => { calls.push(['lock']); active = undefined; },
  };
  const module = load('../../modules/rc-recorder/ios-research-recorder.ts', {
    expo: { requireOptionalNativeModule: name => { assert.equal(name, 'JamJadeIosResearchRecorder'); return native; } }, zod: require('zod'),
  });
  const service = load('./ios-research-recorder.ts', {
    'react-native': { AppState: app, Platform: { OS: platform } }, zod: require('zod'),
    'expo-sensors': { DeviceMotion: { requestPermissionsAsync: async () => { calls.push(['motion-permission']); return request ? request() : { granted: permission }; } } },
    '@/modules/rc-recorder/ios-research-recorder': module,
    '@/services/http': { apiGet: async route => { assert.equal(route, '/mobile/rc-research/native-access'); calls.push(['access']);
      return get ? get() : { data: lease ?? { owner_id: '7', valid_for_seconds: 120, capture_protocol_version: 2, upload_available: true } }; } },
    '@/lib/telematics/location-monitoring': { isLocationForeground: state => state === 'active' || state === 'inactive' },
    './background-location-access': { prepareRentalBackgroundAccess: async current => { calls.push(['location-permission']); return prepare ? prepare(current) : { status: access }; } },
    './ios-motion-check': { foregroundAfterPermission: async current => current() && app.currentState === 'active' },
  });
  return { ...service, module, calls, app };
}

test('opening the local iOS library uses the bounded owner lease without starting sensors or uploading', async () => {
  const h = harness();
  await h.unlockIosResearchRecording(7, () => true);
  await h.readIosResearchRecording(7);
  assert.deepEqual(h.calls, [['access'], ['unlock', '7', 120], ['status']]);
});
test('only explicit start requests both permissions and agrees to native capture', async () => {
  const h = harness();
  const value = await h.startIosResearchRecording(7, () => true);
  assert.equal(value.active.id, id);
  assert.deepEqual(h.calls, [['access'], ['unlock', '7', 120], ['motion-permission'], ['location-permission'], ['start', true, true]]);
});
test('wrong owner, malformed/expired lease, denied access and old native response cannot start capture', async () => {
  for (const options of [{ lease: { owner_id: '8', valid_for_seconds: 120 } }, { lease: { owner_id: '7', valid_for_seconds: 0 } },
    { lease: { owner_id: '7', valid_for_seconds: 28801 } }, { get: () => { throw Error('403'); } }, { unlock: () => ({ ...snapshot(), version: 0 }) }]) {
    const h = harness(options);
    await assert.rejects(h.startIosResearchRecording(7, () => true));
    assert.equal(h.calls.some(call => call[0].includes('permission') || call[0] === 'start'), false);
  }
});
test('Android, noncurrent and background actions cannot start the iOS recorder', async () => {
  const unsupported = harness({ platform: 'android' });
  await assert.rejects(unsupported.startIosResearchRecording(7, () => true));
  assert.deepEqual(unsupported.calls, []);
  const h = harness();
  assert.equal(await h.startIosResearchRecording(7, () => false), null);
  h.app.currentState = 'background';
  assert.equal(await h.startIosResearchRecording(7, () => true), null);
  assert.deepEqual(h.calls, []);
});
test('permission denial and cancelling during GPS preparation cannot start collection', async () => {
  for (const options of [{ permission: false }, { access: 'background_required' }, { access: 'services_disabled' }]) {
    const h = harness(options); await assert.rejects(h.startIosResearchRecording(7, () => true));
    assert.equal(h.calls.some(call => call[0] === 'start'), false);
  }
  let finish, current = true;
  const h = harness({ prepare: () => new Promise(resolve => { finish = resolve; }) });
  const action = h.startIosResearchRecording(7, () => current);
  await settle(); current = false; finish({ status: 'ready' });
  assert.equal(await action, null);
  assert.equal(h.calls.some(call => call[0] === 'start'), false);
});
test('logout invalidates a pending lease response before native unlock', async () => {
  let finish;
  const h = harness({ get: () => new Promise(resolve => { finish = resolve; }) });
  const action = h.unlockIosResearchRecording(7, () => true);
  await settle(); await h.lockIosResearchRecorder();
  finish({ data: { owner_id: '7', valid_for_seconds: 120 } });
  assert.equal(await action, null);
  assert.deepEqual(h.calls, [['access'], ['lock']]);
});
test('leaving during native start stops that exact recording before another can start', async () => {
  let finish, current = true;
  const h = harness({ start: active => new Promise(resolve => { finish = () => resolve(snapshot(active)); }) });
  const action = h.startIosResearchRecording(7, () => current);
  await settle(); current = false; finish();
  assert.equal(await action, null);
  assert.deepEqual(h.calls.at(-1), ['stop', id]);
});
test('a malformed late native start is locked; original arrays never cross the service boundary', async () => {
  const bad = harness({ start: () => ({ ...snapshot(record), source: 'android_sensor_manager_v2' }) });
  await assert.rejects(bad.startIosResearchRecording(7, () => true));
  assert.deepEqual(bad.calls.at(-1), ['lock']);
  const h = harness({ start: () => ({ ...snapshot({ ...record, samples: [[1, 2, 3]] }), originals: [[1, 2, 3]] }) });
  const value = await h.startIosResearchRecording(7, () => true);
  assert.equal('samples' in value.active, false);
  assert.equal('originals' in value, false);
});
test('stale recording cleanup cannot stop a newer recording or cross an account change', async () => {
  const h = harness();
  await h.startIosResearchRecording(7, () => true);
  await h.stopIosResearchRecording(7, id);
  await h.startIosResearchRecording(7, () => true);
  assert.equal((await h.stopIosResearchRecording(7, id)).active.id, nextId);
  await h.lockIosResearchRecorder();
  const count = h.calls.length;
  assert.equal(await h.stopIosResearchRecording(7, nextId), null);
  assert.equal(h.calls.length, count);
});
test('verification and deletion require explicit valid identities and the active owner', async () => {
  const h = harness(); await h.unlockIosResearchRecording(7, () => true);
  await assert.rejects(async () => h.inspectIosResearchRecording(7, '../x', 'delete'));
  assert.equal(await h.inspectIosResearchRecording(8, id, 'delete'), null);
  await h.inspectIosResearchRecording(7, id, 'verify');
  await h.inspectIosResearchRecording(7, id, 'delete');
  assert.deepEqual(h.calls.slice(-2), [['verify', id], ['delete', id]]);
});
