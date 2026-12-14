import { DeviceMotion } from 'expo-sensors';
import { AppState } from 'react-native';

import { collectionCatalog, type CollectionState, type RecordingCollection } from '@/lib/research/collection';
import type { NativeCollectionGroup, NativeGroupCatalog, NativeRecording, NativeRecorderState } from '@/lib/research/native-recorder';
import { nativeCollectionGroupSchema, nativeRecordingSchema } from '@/validation/research/native-recorder';
import { observationInputSchema, sessionSchema } from '@/validation/research/collection';
import { prepareRentalBackgroundAccess } from '@/services/telematics/background-location-access';
import { foregroundAfterPermission } from '@/services/telematics/ios-motion-check';
import native, { iosResearchStatusSchema, type IosSavedRecording } from './ios-research-recorder';
import type { RcRecorderNative } from './index';

type Block = { session: NonNullable<CollectionState['session']>; mount: NonNullable<CollectionState['mount']>; generation: number; used: boolean };
type Library = { device: string; next: number; generation: number; groups: NativeCollectionGroup[]; selected: string | null; blocks: Record<string, Block> };
type Metadata = { context: NativeRecording['context']; collection: RecordingCollection; transfer?: NativeRecording['transfer']; observations?: RecordingCollection['observations']; sync?: RecordingCollection['sync'] };
const preset: NativeGroupCatalog['preset'] = { id: 'mn82s_roof_v1', label: 'MN-82S roof mount', rc_model: 'MN-82S Supertourer', mount_orientation: 'tilted', mount_location: 'upper_roof', screen_facing: 'up' };
const motorcyclePreset: NativeGroupCatalog['preset'] = { id: 'motorcycle_portrait_v1', label: 'Motorcycle portrait mount', rc_model: 'Motorcycle', mount_orientation: 'portrait', mount_location: 'fixed_holder', screen_facing: 'rider' };
const profile = (id?: string) => id === motorcyclePreset.id ? motorcyclePreset : preset;
const json = JSON.stringify;
const uuid = () => moduleOrThrow().newIdentity();
const date = () => new Date().toISOString();
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${json(key)}:${canonical(Reflect.get(value, key))}`).join(',')}}`;
  return json(value);
}
function moduleOrThrow() {
  if (!native || typeof native.readLibrary !== 'function') throw new Error('Install the updated iPhone app for Data Collection.');
  return native;
}
let owner: string | null = null;
let lastId: string | null = null;
let epoch = 0;
async function library(): Promise<Library> {
  const value = JSON.parse(await moduleOrThrow().readLibrary()) as Partial<Library>;
  if (!value.device) {
    const fresh: Library = { device: uuid(), next: 1, generation: 0, groups: [], selected: null, blocks: {} };
    await save(fresh); return fresh;
  }
  if (!Array.isArray(value.groups) || !value.blocks || !Number.isSafeInteger(value.next) || !Number.isSafeInteger(value.generation)) throw new Error('The research library could not be verified.');
  for (const block of Object.values(value.blocks)) sessionSchema.parse(block.session);
  return value as Library;
}
async function save(value: Library) { await moduleOrThrow().saveLibrary(json(value)); }
async function metadata(id: string): Promise<Metadata> { return JSON.parse(await moduleOrThrow().metadata(id)); }
async function record(id: string, known?: IosSavedRecording): Promise<NativeRecording> {
  const status = known ? null : iosResearchStatusSchema.parse(JSON.parse(await moduleOrThrow().status()));
  const item = known ?? (status?.active?.id === id ? status.active : status?.records.find(r => r.id === id));
  if (!item) throw new Error('This recording is unavailable.');
  let meta: Metadata | null = null;
  try { meta = await metadata(id); } catch { /* Historical local originals have no collection binding. */ }
  const channels = Object.fromEntries(Object.entries(item.channels).map(([channel, stats]) => [channel, {
    sensor_type: 0, unit: channel === 'accelerometer' ? 'g' : channel === 'gyroscope' ? 'rad/s' : 'core_motion_composite', availability: 'available' as const,
    statistics: stats ? { received_count: stats.count, persisted_count: stats.count, rejected_count: stats.invalid_count, not_durable_count: null,
      rate_hz: item.duration_ms > 0 ? stats.count * 1000 / item.duration_ms : null, max_gap_ms: stats.max_gap_ms,
      duplicate_timestamps: stats.duplicate_count, backwards_timestamps: stats.backward_count } : undefined,
  }]));
  return { recording_id: id, protocol_version: 3, source: 'ios_core_motion_v3',
    state: item.state === 'completed' ? 'stopped' : item.state, started_at_utc: item.started_at ?? null, ended_at_utc: null, duration_ms: item.duration_ms,
    context: meta?.context ?? { name: 'Saved Core Motion recording' }, channels, end_reason: item.stop_reason ?? null,
    collection: meta ? { ...meta.collection, observations: meta.observations, sync: meta.sync } : null,
    annotation_state: 'unlabeled', transfer_state: (meta?.transfer?.state ?? 'local_only') as NativeRecording['transfer_state'], transfer: meta?.transfer,
    integrity: item.integrity, diagnostics_partial: item.unknown_tail };
}
async function state(value: Library): Promise<CollectionState> {
  const block = value.selected ? value.blocks[value.selected] : undefined;
  let forward = false;
  if (block) {
    const status = iosResearchStatusSchema.parse(JSON.parse(await moduleOrThrow().status()));
    for (const item of status.records.filter(r => r.state === 'stopped' || r.state === 'completed')) {
      try { const m = await metadata(item.id); if (m.collection?.mount.id === block.mount.id && m.collection.protocol_code === 'FR' &&
        (item.channels.accelerometer?.count ?? 0) >= 2 && (item.channels.gyroscope?.count ?? 0) >= 2 && (item.channels.device_motion?.count ?? 0) >= 2) forward = true; } catch { /* Preserve unbound historical originals. */ }
    }
  }
  return { session: block?.session, mount: block?.mount, session_has_recordings: block?.used, forward_reference_recorded: forward,
    group_sessions: Object.fromEntries(Object.entries(value.blocks).map(([id, b]) => [id, { session: b.session, session_has_recordings: b.used }])) };
}
function mount(block: Pick<Block, 'session'>, number: number, reason: NonNullable<CollectionState['mount']>['reason']): NonNullable<CollectionState['mount']> {
  return { id: uuid(), research_session_id: block.session.id, mount_number: number, reason, created_at: date(), preset_id: block.session.preset_id, alignment_status: 'pending' };
}
async function collectionAction(config: string) {
  const input = JSON.parse(config) as { action: string; group_id: string; reason: NonNullable<CollectionState['mount']>['reason']; confirmation?: string };
  const value = await library();
  if (input.action === 'current') return json(await state(value));
  if (input.action === 'reset_local_research') {
    if (input.confirmation !== 'DELETE_LOCAL_RC_RESEARCH') throw new Error('Confirm deletion before resetting.');
    await moduleOrThrow().cancelCheck();
    const status = iosResearchStatusSchema.parse(JSON.parse(await moduleOrThrow().status()));
    if (status.running) throw new Error('Stop recording first.');
    for (const item of status.records) await moduleOrThrow().delete(item.id);
    const fresh: Library = { device: uuid(), next: 1, generation: 0, groups: [], selected: null, blocks: {} };
    await save(fresh); lastId = null; return json({});
  }
  await moduleOrThrow().cancelCheck();
  if (input.action === 'mount') {
    const block = value.selected ? value.blocks[value.selected] : null;
    if (!block || !['remounted', 'repositioned', 'suspected_shift'].includes(input.reason)) throw new Error('Select a session first.');
    value.generation++; block.generation = value.generation; block.mount = mount(block, block.mount.mount_number + 1, input.reason);
  } else {
    const group = value.groups.find(g => g.id === input.group_id);
    if (!group || !['open', 'new_session'].includes(input.action)) throw new Error('Select a collection group.');
    let block = value.blocks[group.id];
    if (!block || (input.action === 'new_session' && block.used)) {
      if (value.next > 999999999) throw new Error('Research session limit reached.');
      const session: NonNullable<CollectionState['session']> = { id: uuid(), device_profile_id: value.device, session_number: value.next++, recording_group_id: group.id,
        opened_at: date(), conditions: { surface: group.defaults.surface, slope: group.defaults.slope }, preset_id: group.preset_id as NonNullable<CollectionState['session']>['preset_id'], catalog_version: collectionCatalog(group.preset_id).catalog_version as NonNullable<CollectionState['session']>['catalog_version'], operator_code: 'OP01' };
      block = { session, mount: mount({ session }, 1, 'initial'), generation: value.generation, used: false }; value.blocks[group.id] = block;
    } else if (block.generation !== value.generation) {
      block.mount = mount(block, block.mount.mount_number + 1, 'suspected_shift'); block.generation = value.generation;
    }
    value.selected = group.id;
  }
  await save(value); return json(await state(value));
}
async function permission(current: () => boolean, background: boolean) {
  const access = await DeviceMotion.requestPermissionsAsync();
  if (!await foregroundAfterPermission(current) || !access.granted) throw new Error('Allow Motion & Fitness access before recording.');
  if (background) {
    const gps = await prepareRentalBackgroundAccess(current);
    if (!await foregroundAfterPermission(current) || gps?.status !== 'ready') throw new Error('Allow Always location access before recording.');
  }
  if (!current() || AppState.currentState !== 'active') throw new Error('Open Data Collection before starting.');
}
const adapter: RcRecorderNative = {
  motorcycleCollectionVersion() { return native?.motorcycleCollectionVersion?.() ?? 0; },
  modelRegistryVersion() { return native?.modelRegistryVersion?.() ?? 0; },
  async authorize(id, seconds) { await moduleOrThrow().unlock(id, seconds); owner = id; return null; },
  invalidateAccess() { epoch++; owner = null; },
  async lock() { epoch++; owner = null; lastId = null; await native?.lock(); return null; },
  collectionAction,
  async groups() { const v = await library(); return json({ groups: v.groups, selected_group_id: v.selected, preset }); },
  async createGroup(config) {
    const input = nativeCollectionGroupSchema.parse(JSON.parse(config)), value = await library();
    if (value.groups.length >= 50 || value.groups.some(g => g.name.toLowerCase() === input.name.toLowerCase())) throw new Error('Choose a new group name.');
    const { name, preset_id, ...defaults } = input;
    const selectedPreset = profile(preset_id);
    if (selectedPreset.id === motorcyclePreset.id && native?.motorcycleCollectionVersion?.() !== 1) throw new Error('Install the updated iPhone app for motorcycle collection.');
    const group: NativeCollectionGroup = { id: uuid(), name, defaults, preset_id: selectedPreset.id, created_at_utc: date(), next_recording_number: 1 };
    value.groups.unshift(group); value.selected = group.id; await save(value); return json(group);
  },
  async beginCheck() {
    const e = epoch, id = owner, value = await library(), block = value.selected ? value.blocks[value.selected] : null;
    if (!block) throw new Error('Select a session first.');
    if (!id) throw new Error('Research access changed.');
    await permission(() => e === epoch && id === owner, false);
    if (block.session.preset_id === motorcyclePreset.id && native?.motorcycleCollectionVersion?.() !== 1) throw new Error('Install the updated iPhone app for motorcycle collection.');
    await native?.selectCollectionPreset?.(block.session.preset_id);
    await moduleOrThrow().collectionCheck(block.mount.id); return null;
  },
  async cancelCheck() { await moduleOrThrow().cancelCheck(); return null; },
  async start(config) {
    const input = nativeRecordingSchema.parse(JSON.parse(config)), value = await library();
    const block = value.blocks[input.recording_group_id], group = value.groups.find(g => g.id === input.recording_group_id);
    const selectedPreset = profile(group?.preset_id);
    const catalog = collectionCatalog(selectedPreset.id);
    const protocol = catalog.protocols.find(p => p.code === input.protocol_code);
    const checked: Pick<NativeRecorderState, 'setup_check'> = JSON.parse(await moduleOrThrow().checkStatus());
    const preflight = checked.setup_check;
    if (!block || !group || value.selected !== group.id || block.session.preset_id !== group.preset_id || !protocol || !preflight || preflight.id !== input.preflight_id || preflight.mount_version_id !== block.mount.id || preflight.result === 'failed') throw new Error('Repeat setup checks before recording.');
    if (selectedPreset.id === motorcyclePreset.id && (native?.motorcycleCollectionVersion?.() !== 1 || protocol.code === 'RSS')) throw new Error('This exercise is unavailable for motorcycle collection.');
    if (protocol.recording_kind === 'maneuver_trial' && !(await state(value)).forward_reference_recorded) throw new Error('Capture a forward reference for this session and mount first.');
    const e = epoch, id = owner;
    if (!id) throw new Error('Research access changed.');
    await permission(() => e === epoch && owner === id, true);
    const number = group.next_recording_number++;
    if (number > 999999999) throw new Error('Recording limit reached.');
    block.used = true; await save(value); // Allocate before start; failed starts never reuse numbers.
    const collection = { contract_version: 'rc-collection-v1', session: block.session, mount: block.mount, preflight, recording_id: '', capture_number: number,
      protocol_code: protocol.code, catalog_version: catalog.catalog_version, protocol_snapshot: protocol,
      protocol_sha256: await moduleOrThrow().hash(canonical(protocol)), capture_stage: 'pilot',
      display_code: `S${String(block.session.session_number).padStart(2, '0')}-${protocol.code}-R${String(number).padStart(3, '0')}` };
    const context = { ...input, preset_id: selectedPreset.id, ...(selectedPreset.id === motorcyclePreset.id ? { vehicle_kind: 'motorcycle', declared_tilt_from_upright: 'approximately_20_30_degrees', measured_tilt_degrees: null } : { phone_top_toward_rc_front: true }), name: collection.display_code, recording_number: number, recording_group_name: group.name, gps_consent: true,
      ...(selectedPreset.id === preset.id ? { rc_model: preset.rc_model } : {}), mount_orientation: selectedPreset.mount_orientation, mount_location: selectedPreset.mount_location, screen_facing: selectedPreset.screen_facing };
    await moduleOrThrow().stageCollection(json({ context, collection }));
    const result = iosResearchStatusSchema.parse(JSON.parse(await moduleOrThrow().start(true, true)));
    lastId = result.active?.id ?? null;
    if (!lastId || e !== epoch || id !== owner) { if (lastId) await moduleOrThrow().stop(lastId); throw new Error('Research access changed.'); }
    return null;
  },
  async driveStartIdentity(config) { return moduleOrThrow().driveStartIdentity(config); },
  async clearDriveStartIdentity() { await moduleOrThrow().clearDriveStartIdentity(); return null; },
  async startDriveMonitoring(config, runtime) { const value = await library();
    if (value.selected && value.blocks[value.selected]?.session.preset_id === motorcyclePreset.id) throw new Error('Motorcycle collection saves originals without the RC classifier.');
    await adapter.start(config); await moduleOrThrow().startResearchMonitoring(runtime); return null; },
  async configureDriveUpload(config) { await moduleOrThrow().configureDriveUpload(config); return null; },
  async driveUploadStatus() { return moduleOrThrow().driveUploadStatus(); },
  async stop() { const status = iosResearchStatusSchema.parse(JSON.parse(await moduleOrThrow().status())); if (status.active) { lastId = status.active.id; await moduleOrThrow().stop(lastId); } return null; },
  async status() {
    const check = JSON.parse(await moduleOrThrow().checkStatus()) as Pick<NativeRecorderState, 'checking' | 'setup_check' | 'setup_progress' | 'setup_check_error'>;
    // Do not scan/decrypt the saved library on the 100 ms stillness polling path.
    if (check.checking) return json({ active: false, preparing: false, error: null, current: null, ...check });
    const status = iosResearchStatusSchema.parse(JSON.parse(await moduleOrThrow().status()));
    const monitoring = JSON.parse(await moduleOrThrow().driveUploadStatus()) as Pick<NativeRecorderState, 'monitoring' | 'monitoring_session_id' | 'monitoring_paired' | 'monitoring_gaps'>;
    return json({ active: status.running, preparing: false, error: status.error, current: status.active ? await record(status.active.id, status.active) : lastId ? await record(lastId) : null, ...check, ...monitoring });
  },
  async collectionPage(offset, filter) {
    const result = iosResearchStatusSchema.parse(JSON.parse(await moduleOrThrow().status())), value = await library();
    const block = value.selected ? value.blocks[value.selected] : null;
    const records: NativeRecording[] = [];
    for (const item of result.records) { const r = await record(item.id, item); if (filter === 'all' || (filter === 'pilot' && r.collection) || (filter === 'current' && r.collection?.session.id === block?.session.id)) records.push(r); }
    const page = Math.max(0, Math.min(Math.floor(offset / 10) * 10, Math.max(0, Math.ceil(records.length / 10) - 1) * 10));
    return json({ records: records.slice(page, page + 10), total: records.length, offset: page, limit: 10 });
  },
  async listCollection(offset, filter) { return json(JSON.parse(await adapter.collectionPage(offset, filter)).records); },
  async list(offset) { return adapter.listCollection(offset, 'all'); },
  async details(id) { return json(await record(id)); },
  async collection(id) { const m = await metadata(id); return json({ ...m.collection, observations: m.observations, sync: m.sync }); },
  async saveObservation(id, config) {
    const input = observationInputSchema.parse(JSON.parse(config)), meta = await metadata(id), previous = meta.observations ?? [];
    if (input.base_revision !== previous.length) throw new Error('Observations changed. Reopen this recording.');
    if (input.initial_deviation && !['LC', 'SW', 'SWL', 'HSWL', 'SWR', 'HSWR'].includes(meta.collection.protocol_code)) throw new Error('This exercise does not use an initial deviation.');
    const { base_revision, ...values } = input;
    meta.observations = [...previous, { ...values, id: uuid(), revision: base_revision + 1, reported_at: date() }];
    await moduleOrThrow().saveMetadata(id, json(meta)); return adapter.collection(id);
  },
  async collectionReceipt(id, config) { const meta = await metadata(id); meta.sync = JSON.parse(config); await moduleOrThrow().saveMetadata(id, json(meta)); return null; },
  async exportManifest(id) { return moduleOrThrow().exportManifest(id); },
  async exportChunk(id, channel, index) { return moduleOrThrow().exportChunk(id, channel, index); },
  async setTransfer(id, config) { const meta = await metadata(id); meta.transfer = JSON.parse(config); await moduleOrThrow().saveMetadata(id, json(meta)); return null; },
  async delete(id) { await moduleOrThrow().delete(id); if (lastId === id) lastId = null; return null; },
};
export default native && typeof native.readLibrary === 'function' ? adapter : null;
