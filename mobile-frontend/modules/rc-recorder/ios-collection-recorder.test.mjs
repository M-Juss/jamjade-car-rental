import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { z } from 'zod';

const motorcycleCatalog = JSON.parse(readFileSync(new URL('../../assets/research/motorcycle-exercises-v1.json', import.meta.url)));
const catalog = JSON.parse(readFileSync(new URL('../../assets/research/rc-exercises-v6.json', import.meta.url)));
function load(path, deps) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require(name) { if (name in deps) return deps[name]; throw Error(name); } });
  return exports;
}
const collectionValidation = load('../../validation/research/collection.ts', { zod: { z } });
const validation = load('../../validation/research/native-recorder.ts', { zod: { z }, '@/lib/research/native-recorder': { NATIVE_MOUNT_METHOD: 'Adjustable screw' }, './collection': collectionValidation });
const statusSchema = load('./ios-research-recorder.ts', { expo: { requireOptionalNativeModule: () => null }, zod: { z } });
function harness() {
  let index = '{}', check = null, staged = null, active = null;
  const metadata = new Map(), saved = [];
  const native = {
    motorcycleCollectionVersion: () => 1,
    selectCollectionPreset: async preset => { native.preset = preset; check = null; },
    newIdentity: randomUUID, hash: async text => createHash('sha256').update(text).digest('hex'),
    unlock: async () => '{}', lock: async () => { active = null; },
    readLibrary: async () => index, saveLibrary: async value => { index = value; },
    metadata: async id => JSON.stringify(metadata.get(id)),
    saveMetadata: async (id, value) => { metadata.set(id, JSON.parse(value)); },
    stageCollection: async value => { staged = JSON.parse(value); },
    cancelCheck: async () => { check = null; },
    collectionCheck: async mount => { check = { id: randomUUID(), mount_version_id: mount, result: 'inconclusive' }; },
    checkStatus: async () => JSON.stringify({ checking: false, setup_check: check }),
    start: async () => {
      const id = randomUUID(); staged.collection.recording_id = id; metadata.set(id, staged);
      active = { id, state: 'recording', duration_ms: 0, unknown_tail: false, integrity: 'checkpointed', channels: Object.fromEntries(['accelerometer', 'gyroscope', 'device_motion'].map(c => [c, { count: 2, background_count: 0, invalid_count: 0, duplicate_count: 0, backward_count: 0, gaps: 0, max_gap_ms: 0, segments: 1 }])) };
      return native.status();
    },
    stop: async () => { saved.push({ ...active, state: 'stopped' }); active = null; return native.status(); },
    status: async () => JSON.stringify({ version: 1, source: 'ios_core_motion_v3', running: Boolean(active), active, records: saved }),
    driveUploadStatus: async () => JSON.stringify({ monitoring: false, unfinished_sessions: [], pending_batches: 0 }),
    delete: async id => { metadata.delete(id); const i = saved.findIndex(r => r.id === id); if (i >= 0) saved.splice(i, 1); },
  };
  const adapter = load('./ios-collection-recorder.ts', {
    'expo-sensors': { DeviceMotion: { requestPermissionsAsync: async () => ({ granted: true }) } },
    'react-native': { AppState: { currentState: 'active' } }, '@/lib/research/collection': { collectionCatalog: preset => preset === 'motorcycle_portrait_v1' ? motorcycleCatalog : catalog },
    '@/validation/research/native-recorder': validation, '@/validation/research/collection': collectionValidation,
    '@/services/telematics/background-location-access': { prepareRentalBackgroundAccess: async () => ({ status: 'ready' }) },
    '@/services/telematics/ios-motion-check': { foregroundAfterPermission: async predicate => predicate() },
    './ios-research-recorder': { default: native, iosResearchStatusSchema: statusSchema.iosResearchStatusSchema },
  }).default;
  return { adapter, native, metadata, get index() { return JSON.parse(index); }, get check() { return check; } };
}
const groupInput = { name: 'Synthetic group', surface: 'Tiles', slope: 'level', mount_method: 'Adjustable screw', recording_kind: 'forward_reference' };
async function opened(h, preset) {
  await h.adapter.authorize('7', 60);
  const group = JSON.parse(await h.adapter.createGroup(JSON.stringify({ ...groupInput, ...(preset ? { preset_id: preset } : {}) })));
  const state = JSON.parse(await h.adapter.collectionAction(JSON.stringify({ action: 'open', group_id: group.id })));
  await h.adapter.beginCheck();
  return { group, state };
}
function input(group, check, code = 'FR') {
  return JSON.stringify({ recording_group_id: group.id, surface: 'Tiles', slope: 'level', mount_method: 'Adjustable screw',
    recording_kind: code === 'FR' ? 'forward_reference' : 'maneuver_trial', protocol_code: code, preflight_id: check.id, consent: true });
}
test('iPhone collection binds saved originals to durable sessions and mounts without changing source', async () => {
  const h = harness(), { group, state } = await opened(h);
  await h.adapter.start(input(group, h.check)); await h.adapter.stop();
  const page = JSON.parse(await h.adapter.collectionPage(0, 'current'));
  assert.equal(page.total, 1); const record = page.records[0];
  assert.equal(record.protocol_version, 3); assert.equal(record.source, 'ios_core_motion_v3');
  assert.equal(record.collection.session.id, state.session.id); assert.equal(record.collection.mount.id, state.mount.id);
  assert.equal(record.collection.display_code, 'S01-FR-R001');
  assert.equal(h.index.groups[0].next_recording_number, 2);
  assert.equal(JSON.parse(await h.adapter.collectionAction('{"action":"current"}')).forward_reference_recorded, true);
  assert.equal(record.context.gps_consent, true);
});
test('maneuvers require this mount’s forward reference and remounts invalidate preflight', async () => {
  const h = harness(), { group } = await opened(h);
  await assert.rejects(h.adapter.start(input(group, h.check, 'FSS')), /forward reference/);
  const old = h.check;
  await h.adapter.collectionAction('{"action":"mount","reason":"repositioned"}');
  await assert.rejects(h.adapter.start(input(group, old)), /setup checks/);
  assert.equal(h.index.groups[0].next_recording_number, 1);
});

test('invalidated research access cannot begin capture after an account change', async () => {
  const h = harness(), { group } = await opened(h);
  h.adapter.invalidateAccess();
  await assert.rejects(h.adapter.start(input(group, h.check)), /Research access changed/);
  assert.equal(h.metadata.size, 0);
});

test('stillness polling does not decrypt the saved recording library', async () => {
  const h = harness(); await opened(h);
  h.native.checkStatus = async () => JSON.stringify({ checking: true, setup_progress: { phase: 'steady', steady_ms: 1000, required_ms: 5000 } });
  h.native.status = async () => { throw Error('The library must not be read while checking'); };
  const result = JSON.parse(await h.adapter.status());
  assert.equal(result.checking, true); assert.equal(result.current, null);
});

test('motorcycle originals keep a separate profile through restart, references and remount without RC inference', async () => {
  const h = harness(), { group, state } = await opened(h, 'motorcycle_portrait_v1');
  assert.equal(group.preset_id, 'motorcycle_portrait_v1');
  assert.equal(state.session.preset_id, 'motorcycle_portrait_v1');
  assert.equal(state.mount.preset_id, 'motorcycle_portrait_v1');
  assert.equal(h.native.preset, 'motorcycle_portrait_v1');
  await assert.rejects(h.adapter.start(input(group, h.check, 'FSS')), /forward reference/);
  await h.adapter.start(input(group, h.check)); await h.adapter.stop();
  const first = JSON.parse(await h.adapter.collectionPage(0, 'current')).records[0];
  assert.equal(first.collection.catalog_version, 'motorcycle-exercises-v1');
  assert.equal(first.context.vehicle_kind, 'motorcycle');
  assert.equal(first.context.mount_orientation, 'portrait');
  assert.equal(first.context.rc_model, undefined);
  assert.equal(first.collection.protocol_snapshot.expected_stop_method, 'not_applicable');
  const resumed = JSON.parse(await h.adapter.collectionAction(JSON.stringify({ action: 'open', group_id: group.id })));
  assert.equal(resumed.session.id, state.session.id);
  assert.equal(resumed.forward_reference_recorded, true);
  await h.adapter.beginCheck();
  await h.adapter.start(input(group, h.check, 'MD')); await h.adapter.stop();
  await assert.rejects(h.adapter.startDriveMonitoring(input(group, h.check, 'MD'), '{}'), /without the RC classifier/);
  await h.adapter.beginCheck();
  await assert.rejects(h.adapter.start(input(group, h.check, 'RSS')), /unavailable/);
  const remount = JSON.parse(await h.adapter.collectionAction('{"action":"mount","reason":"repositioned"}'));
  assert.equal(remount.mount.preset_id, 'motorcycle_portrait_v1');
  assert.equal(remount.forward_reference_recorded, false);
  assert.equal(first.collection.mount.id, state.mount.id);
});

test('old iPhone binaries cannot allocate a motorcycle group', async () => {
  const h = harness(); await h.adapter.authorize('7', 60);
  delete h.native.motorcycleCollectionVersion;
  await assert.rejects(h.adapter.createGroup(JSON.stringify({ ...groupInput, preset_id: 'motorcycle_portrait_v1' })), /updated iPhone app/);
  assert.equal(h.index.groups?.length ?? 0, 0);
});
