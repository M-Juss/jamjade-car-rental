import { ensureMotionNotificationPermission } from './native-recorder';
import nativeRecorder, { assertRentalMotionBuild } from '@/modules/rc-recorder/rental-motion';
import { AppState, Platform } from 'react-native';
import { prepareIosRentalMotion } from './ios-rental-motion-access';
import { getRentalMotion, startRentalMotion, stopRentalMotion } from '@/services/api/rental-motion.service';
import { z } from 'zod';
import { apiGet } from '@/services/http';
import { getApiAuthToken } from '@/services/http/auth-token';
import { API_BASE_URL } from '@/services/http/config';
export type RentalMotionStatus = {
  active: boolean; booking_code: string | null; error: string | null; state: string;
  pending_batches: number; unfinished: { id: string; booking_code: string }[];
};
export async function rentalMotionStatus(owner: number): Promise<RentalMotionStatus | null> {
  if (!nativeRecorder?.rentalMonitoringStatus) return null;
  return JSON.parse(await nativeRecorder.rentalMonitoringStatus(String(owner))) as RentalMotionStatus;
}
async function transfer(owner: number, booking: string, session: string) {
  const token = await getApiAuthToken();
  if (!token) throw new Error('Sign in again to start monitoring.');
  const url = new URL(`${API_BASE_URL}/mobile/bookings/${encodeURIComponent(booking)}/motion-monitoring/sessions/${encodeURIComponent(session)}/batches`);
  if (url.protocol !== 'https:') throw new Error('Motion monitoring requires a secure backend connection.');
  const model = nativeRecorder?.modelRegistryVersion?.() === 1
    ? z.object({ model_sha256: z.string().regex(/^[a-f0-9]{64}$/) }).parse((await apiGet(`/mobile/bookings/${encodeURIComponent(booking)}/motion-monitoring/sessions/${encodeURIComponent(session)}`)).data) : {};
  return { ...model, owner_id: String(owner), booking_code: booking, session_id: session, api_url: url.toString(), token };
}
export async function beginRentalDriveMonitoring(owner: number, booking: string, isCurrent: () => boolean = () => true): Promise<void> {
  assertRentalMotionBuild();
  if (!nativeRecorder?.rentalMonitoringPrepare || !nativeRecorder.rentalMonitoringStart) throw new Error('Install the updated app to use rental motion monitoring.');
  if (Platform.OS === 'ios') await prepareIosRentalMotion(isCurrent);
  else await ensureMotionNotificationPermission('monitoring');
  if (!isCurrent()) throw new Error('Monitoring start was cancelled.');
  const previous = await rentalMotionStatus(owner);
  for (const pending of previous?.unfinished ?? []) {
    if (!isCurrent()) throw new Error('Monitoring start was cancelled.');
    try { await discardCompletedRentalMotion(owner, pending.booking_code, pending.id, isCurrent); }
    catch { /* Never discard when the server cannot confirm completion. */ }
  }
  if (!isCurrent()) throw new Error('Monitoring start was cancelled.');
  const clientId = await nativeRecorder.rentalMonitoringPrepare(String(owner), booking);
  if (!isCurrent()) { await nativeRecorder.rentalMonitoringDiscardStart?.(); throw new Error('Monitoring start was cancelled.'); }
  const session = await startRentalMotion(booking, { client_session_id: clientId,
    model_contract_version: nativeRecorder.modelRegistryVersion?.() === 1 ? 'rc-model-registry-v1' : undefined,
    consent_version: Platform.OS === 'ios' ? 'rental-rc-motion-ios-v1' : 'rental-rc-motion-v1', consent: true, same_mount_confirmed: true });
  if (session.status !== 'active') {
    await nativeRecorder.rentalMonitoringDiscardStart?.();
    throw new Error('The previous start was closed. Resume monitoring to try again.');
  }
  try {
    if (!isCurrent()) throw new Error('Monitoring start was cancelled.');
    const destination = await transfer(owner, booking, session.id);
    if (!isCurrent()) throw new Error('Monitoring start was cancelled.');
    await nativeRecorder.rentalMonitoringStart(JSON.stringify({ ...destination, reference: session.runtime_reference }));
    for (let attempt = 0; attempt < 15; attempt++) {
      const status = await rentalMotionStatus(owner);
      if (!isCurrent()) throw new Error('Monitoring start was cancelled.');
      if (status?.active && status.booking_code === booking) return;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error('Motion capture could not start. Check device access and retry.');
  } catch (error) {
    await nativeRecorder.rentalMonitoringStop?.();
    const pending = await rentalMotionStatus(owner).catch(() => null);
    if (pending && pending.pending_batches === 0) {
      try { await stopRentalMotion(booking, session.id); await nativeRecorder.rentalMonitoringDiscardStart?.(); } catch { /* Stable start identity permits recovery. */ }
    }
    throw error;
  }
}
export async function pauseRentalDriveMonitoring(): Promise<void> { await nativeRecorder?.rentalMonitoringStop?.(); }
export async function lockRentalDriveMonitoring(): Promise<void> { await nativeRecorder?.rentalMonitoringLock?.(); }
export async function recoverRentalDriveMonitoring(owner: number, booking: string, id: string, isCurrent: () => boolean = () => true): Promise<void> {
  if (!nativeRecorder?.rentalMonitoringRecover) throw new Error('Install the updated app first.');
  const destination = await transfer(owner, booking, id);
  if (!isCurrent() || AppState.currentState !== 'active') return;
  await nativeRecorder.rentalMonitoringRecover(JSON.stringify(destination));
}

/** The server is authoritative; an offline or failed check never deletes readings. */
export async function discardCompletedRentalMotion(owner: number, booking: string, session: string, isCurrent: () => boolean = () => true): Promise<boolean> {
  if (!nativeRecorder?.rentalMonitoringDiscardCompleted) return false;
  const state = await getRentalMotion(booking);
  if (state.report_sync_closed !== true || !isCurrent()) return false;
  await nativeRecorder.rentalMonitoringDiscardCompleted(String(owner), booking, session);
  return true;
}
