import { DeviceMotion } from 'expo-sensors';
import { AppState, Platform } from 'react-native';
import { isLocationForeground } from '@/lib/telematics/location-monitoring';
import { prepareRentalBackgroundAccess } from './background-location-access';

import nativeCheck, { iosMotionCheckSchema } from '@/modules/rc-recorder/ios-motion-check';

export class IosMotionCheckIssue extends Error {}
let operations: Promise<unknown> = Promise.resolve();
function serial<T>(operation: () => Promise<T>) {
  const result = operations.then(operation, operation);
  operations = result.catch(() => {});
  return result;
}

export const iosMotionCheckAvailable = Platform.OS === 'ios' && nativeCheck !== null
  && typeof nativeCheck.start === 'function' && typeof nativeCheck.status === 'function'
  && typeof nativeCheck.stop === 'function' && typeof nativeCheck.clear === 'function';

export async function foregroundAfterPermission(isCurrent: () => boolean) {
  if (!isCurrent()) return false;
  if (AppState.currentState !== 'inactive') return AppState.currentState === 'active';
  return new Promise<boolean>(resolve => {
    const finish = (active: boolean) => { clearTimeout(timeout); subscription.remove(); resolve(active && isCurrent()); };
    const timeout = setTimeout(() => finish(false), 5000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' || state === 'background') finish(state === 'active');
    });
    // Do not miss a transition that happened while the subscription was installed.
    if (AppState.currentState !== 'inactive') finish(AppState.currentState === 'active');
  });
}

// Diagnostic summaries only: optional consented GPS never exposes/stores coordinates.
export async function startIosMotionCheck(isCurrent: () => boolean, includeGps = false, durationSeconds: 60 | 600 = 60) {
  if (![60, 600].includes(durationSeconds) || (durationSeconds === 600 && !includeGps)) {
    throw new IosMotionCheckIssue('Choose a 60-second check or a 10-minute GPS and motion check.');
  }
  if (!iosMotionCheckAvailable || !nativeCheck) throw new IosMotionCheckIssue('Install the updated iOS app to run the motion check.');
  const check = nativeCheck;
  if (!isCurrent() || AppState.currentState !== 'active') return null;
  const status = iosMotionCheckSchema.safeParse(await check.status());
  if (!status.success) throw new IosMotionCheckIssue('Install the updated iOS app for this check mode.');
  if (!isCurrent() || AppState.currentState !== 'active') return null;
  if (status.data.running) throw new IosMotionCheckIssue('Stop the current motion check before starting another.');
  const permission = await DeviceMotion.requestPermissionsAsync();
  if (!await foregroundAfterPermission(isCurrent)) return null;
  if (!permission.granted) throw new IosMotionCheckIssue('Allow Motion & Fitness access in Settings, then try again.');
  if (includeGps) {
    const access = await prepareRentalBackgroundAccess(() => isCurrent() && isLocationForeground(AppState.currentState, Platform.OS));
    if (!await foregroundAfterPermission(isCurrent) || !access) return null;
    if (access.status !== 'ready') throw new IosMotionCheckIssue(access.status === 'services_disabled'
      ? 'Enable location services in Settings, then try again.' : 'Allow Always location access in Settings before the GPS and motion check.');
  }
  return serial(async () => {
    if (!isCurrent() || AppState.currentState !== 'active') return null;
    try {
      const result = iosMotionCheckSchema.parse(await check.start(true, includeGps, durationSeconds));
      if (result.gps.enabled !== includeGps || result.duration_ms !== durationSeconds * 1000) {
        throw new IosMotionCheckIssue('Install the updated iOS app for this check mode.');
      }
      if (!isCurrent()) { await check.clear(); return null; }
      return result;
    } catch (failure) {
      await check.clear().catch(() => {});
      throw failure;
    }
  });
}

export async function readIosMotionCheck() {
  if (!iosMotionCheckAvailable || !nativeCheck) return null;
  return iosMotionCheckSchema.parse(await nativeCheck.status());
}

export function stopIosMotionCheck() {
  return serial(async () => nativeCheck ? iosMotionCheckSchema.parse(await nativeCheck.stop()) : null);
}

export function clearIosMotionCheck() {
  return serial(async () => { await nativeCheck?.clear(); });
}
