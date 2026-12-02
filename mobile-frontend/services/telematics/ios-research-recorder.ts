import { DeviceMotion } from 'expo-sensors';
import { AppState, Platform } from 'react-native';
import { z } from 'zod';

import { isLocationForeground } from '@/lib/telematics/location-monitoring';
import native, { iosResearchStatusSchema } from '@/modules/rc-recorder/ios-research-recorder';
import { apiGet } from '@/services/http';
import { prepareRentalBackgroundAccess } from './background-location-access';
import { foregroundAfterPermission } from './ios-motion-check';

export class IosResearchRecordingIssue extends Error {}
let revision = 0;
let owner: number | null = null;
let operations: Promise<unknown> = Promise.resolve();
const leaseSchema = z.object({ owner_id: z.string().regex(/^\d{1,20}$/), valid_for_seconds: z.number().finite().int().min(1).max(28800) });
const idSchema = z.uuid();
const parse = (value: string) => iosResearchStatusSchema.parse(JSON.parse(value));
function serial<T>(operation: () => Promise<T>) {
  const result = operations.then(operation, operation); operations = result.catch(() => {}); return result;
}
export const iosResearchRecordingAvailable = Platform.OS === 'ios' && native !== null
  && ['unlock', 'start', 'status', 'stop', 'verify', 'delete', 'lock'].every(key => typeof native?.[key as keyof NonNullable<typeof native>] === 'function');
function moduleOrThrow() {
  if (!iosResearchRecordingAvailable || !native) throw new IosResearchRecordingIssue('Install the updated iOS app for saved recordings.');
  return native;
}
function current(epoch: number, isCurrent: () => boolean) { return revision === epoch && isCurrent(); }

// The existing native-access read supplies an owner-bound, expiring research
// lease. Its protocol-2 upload advertisement does not authorize uploading iOS
// protocol-3 originals; this adapter has no upload API.
export async function unlockIosResearchRecording(ownerId: number, isCurrent: () => boolean) {
  const module = moduleOrThrow(), epoch = revision;
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) throw new IosResearchRecordingIssue('Sign in with your research account again.');
  if (!current(epoch, isCurrent) || AppState.currentState !== 'active') return null;
  const started = performance.now();
  const { data } = await apiGet<unknown>('/mobile/rc-research/native-access');
  const lease = leaseSchema.parse(data);
  const seconds = Math.floor(lease.valid_for_seconds - (performance.now() - started) / 1000);
  if (lease.owner_id !== String(ownerId) || seconds < 1) throw new IosResearchRecordingIssue('Research access expired. Sign in again.');
  return serial(async () => {
    if (!current(epoch, isCurrent) || AppState.currentState !== 'active') return null;
    let result;
    try { result = parse(await module.unlock(lease.owner_id, seconds)); }
    catch (error) { await module.lock().catch(() => {}); throw error; }
    if (!current(epoch, isCurrent)) { await module.lock(); return null; }
    owner = ownerId;
    return result;
  });
}

export async function startIosResearchRecording(ownerId: number, isCurrent: () => boolean) {
  const module = moduleOrThrow(), epoch = revision;
  const authorized = await unlockIosResearchRecording(ownerId, isCurrent);
  if (!authorized || !current(epoch, isCurrent)) return null;
  if (authorized.running) throw new IosResearchRecordingIssue('Stop the current recording first.');
  const motion = await DeviceMotion.requestPermissionsAsync();
  if (!await foregroundAfterPermission(() => current(epoch, isCurrent))) return null;
  if (!motion.granted) throw new IosResearchRecordingIssue('Allow Motion & Fitness access in Settings, then try again.');
  const access = await prepareRentalBackgroundAccess(() => current(epoch, isCurrent) && isLocationForeground(AppState.currentState, Platform.OS));
  if (!await foregroundAfterPermission(() => current(epoch, isCurrent)) || !access) return null;
  if (access.status !== 'ready') throw new IosResearchRecordingIssue('Allow Always location access and enable location services before recording.');
  return serial(async () => {
    if (!current(epoch, isCurrent) || owner !== ownerId || AppState.currentState !== 'active') return null;
    let id: string | undefined;
    try {
      const result = parse(await module.start(true, true));
      id = result.active?.id;
      if (!result.running || !id) throw new IosResearchRecordingIssue('Recording did not start.');
      if (!current(epoch, isCurrent)) { await module.stop(id); return null; }
      return result;
    } catch (error) {
      // A malformed response may arrive after native startup. Revoke capture
      // before releasing serialization; a later account/start cannot be stopped.
      if (id) await module.stop(id).catch(() => {});
      else await module.lock().catch(() => {});
      throw error;
    }
  });
}

export function readIosResearchRecording(ownerId: number) {
  const epoch = revision;
  return serial(async () => {
    if (epoch !== revision || owner !== ownerId) return null;
    const result = parse(await moduleOrThrow().status());
    return epoch === revision && owner === ownerId ? result : null;
  });
}
export function stopIosResearchRecording(ownerId: number, id: string) {
  idSchema.parse(id);
  const epoch = revision;
  return serial(async () => epoch === revision && owner === ownerId ? parse(await moduleOrThrow().stop(id)) : null);
}
export function inspectIosResearchRecording(ownerId: number, id: string, action: 'verify' | 'delete') {
  idSchema.parse(id);
  const epoch = revision;
  return serial(async () => {
    if (epoch !== revision || owner !== ownerId || AppState.currentState !== 'active') return null;
    return parse(await moduleOrThrow()[action](id));
  });
}
export function lockIosResearchRecorder() {
  revision++; owner = null;
  return serial(async () => { await native?.lock(); });
}
