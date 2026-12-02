import { DeviceMotion } from 'expo-sensors';
import { AppState, Platform } from 'react-native';

import { CalibrationAccumulator, movementCaptureComplete, rotationAxes, stationaryWithinRange, type CalibrationReading, type ForwardCalibrationLimits, type MountReference, type MovementCompletion, type Vector3 } from '@/lib/telematics/calibration';
import type { StationaryResumeSettings, StationaryResumeSummary } from '@/lib/telematics/stationary-resume';
import { subscribeIosResumeMotion } from './ios-resume-motion';

export class CalibrationCaptureAccessError extends Error {
  constructor(readonly hardwareAvailable: boolean) {
    super('Motion access is unavailable. Run device setup again after reviewing device settings.');
  }
}

export async function captureCalibration(seconds: number, reference: MountReference | null, signal: AbortSignal,
  callbacks: { onReady?: () => void; onReading?: (reading: CalibrationReading) => void; forwardLimits?: ForwardCalibrationLimits; completion?: MovementCompletion;
    stationaryWindow?: { limits: StationaryResumeSettings['stationaryLimits']; accepts: (summary: StationaryResumeSummary) => boolean } } = {},
) {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') throw new Error('Calibration requires the mobile app.');
  if (!Number.isFinite(seconds) || seconds < 3 || seconds > 30) throw new Error('Calibration settings could not be loaded. Refresh and try again.');
  const limits = callbacks.forwardLimits;
  const completion = callbacks.completion;
  const stationary = callbacks.stationaryWindow;
  const durationMs = seconds * 1000;
  if (completion && (!reference || !limits || !Object.values(completion.quality).every(Number.isFinite)
    || completion.quality.minimumDurationMs <= 0 || completion.quality.minimumDurationMs > seconds * 1000
    || completion.quality.minimumCoverage <= 0 || completion.quality.minimumCoverage > 1
    || completion.quality.minimumSamplesPerSecond <= 0 || completion.quality.minimumSamplesPerSecond > 30
    || !Number.isFinite(completion.maxGapMs) || completion.maxGapMs <= 0
    || typeof completion.movement.forwardAccelerationOnly !== 'boolean'
    || ![completion.movement.tiltDegrees, completion.movement.rotationPeak, completion.movement.yawDegrees,
      completion.movement.brakingAcceleration, completion.movement.turnDegrees,
      completion.movement.oppositeTurnDegrees, completion.movement.turnDominance].every(Number.isFinite))) throw new Error('Calibration settings could not be loaded. Refresh and try again.');
  if (limits && (![limits.acceleration, limits.durationMs, limits.coherence, limits.samples].every(Number.isFinite)
    || limits.acceleration <= 0 || limits.acceleration > 100 || limits.durationMs < 0 || limits.durationMs > 1000
    || limits.coherence < 0 || limits.coherence > 1 || !Number.isInteger(limits.samples) || limits.samples < 1 || limits.samples > 40)) throw new Error('Calibration settings could not be loaded. Refresh and try again.');
  const [available, permission] = await Promise.all([DeviceMotion.isAvailableAsync(), DeviceMotion.getPermissionsAsync()]);
  if (!available || !permission.granted) throw new CalibrationCaptureAccessError(available);
  if (signal.aborted || AppState.currentState !== 'active') throw new Error('Calibration paused. Return to this screen and start again while parked.');

  return new Promise<ReturnType<CalibrationAccumulator['summary']> & { started_at: string; ended_at: string }>((resolve, reject) => {
    let accumulator = new CalibrationAccumulator(reference, limits);
    let streamReady = false;
    let start: number | null = null;
    let startedAt: string | null = null;
    let lastTimestamp: number | null = null;
    let previous: { timestamp: number; arrival: number } | null = null;
    let steadySince = 0;
    let lastFeedback = -Infinity;
    let finished = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let motionSubscription: Pick<ReturnType<typeof DeviceMotion.addListener>, 'remove'> | undefined;
    let appSubscription: ReturnType<typeof AppState.addEventListener> | undefined;
    const evidence = (elapsed: number, from: string) => ({
      ...accumulator.summary(elapsed), started_at: from,
      ended_at: stationary ? new Date(Date.parse(from) + elapsed).toISOString() : new Date().toISOString(),
    });
    const finish = (error?: Error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      motionSubscription?.remove();
      appSubscription?.remove();
      signal.removeEventListener('abort', cancel);
      if (error) { reject(error); return; }
      const captureStart = start;
      if (captureStart === null || startedAt === null) { reject(new Error('No fresh motion stream was received. Keep the phone secured and try again.')); return; }
      try { resolve(evidence(performance.now() - captureStart, startedAt)); }
      catch (failure) { reject(failure); }
    };
    const cancel = () => finish(new Error('Calibration paused. Park safely before starting this step again.'));
    const watchForReadings = () => {
      clearTimeout(timer);
      timer = setTimeout(() => finish(new Error('Motion readings did not stabilize. Keep the phone secured and try again.')), 3000);
    };
    signal.addEventListener('abort', cancel, { once: true });
    appSubscription = AppState.addEventListener('change', (state) => { if (state !== 'active') cancel(); });
    try {
      if (Platform.OS === 'android') DeviceMotion.setUpdateInterval(50);
      watchForReadings();
      const listen = (callback: Parameters<typeof subscribeIosResumeMotion>[0]) => Platform.OS === 'ios'
        ? subscribeIosResumeMotion(callback, finish) : DeviceMotion.addListener(callback);
      motionSubscription = listen((measurement) => {
        if (finished) return;
        const { acceleration, accelerationIncludingGravity: includingGravity, rotationRate } = measurement;
        if (!acceleration || !rotationRate || !includingGravity) return;
        if (Math.abs(acceleration.timestamp - rotationRate.timestamp) > 0.1 || Math.abs(acceleration.timestamp - includingGravity.timestamp) > 0.1) return;
        if (![acceleration.timestamp, rotationRate.timestamp, includingGravity.timestamp,
          acceleration.x, acceleration.y, acceleration.z, includingGravity.x, includingGravity.y, includingGravity.z,
          rotationRate.alpha, rotationRate.beta, rotationRate.gamma].every(Number.isFinite)) return;
        const arrival = performance.now();
        const linear: Vector3 = [acceleration.x, acceleration.y, acceleration.z];
        const gravity: Vector3 = [includingGravity.x - acceleration.x, includingGravity.y - acceleration.y, includingGravity.z - acceleration.z];
        try {
          const timestamp = acceleration.timestamp;
          const gap = previous ? Math.max(arrival - previous.arrival, (timestamp - previous.timestamp) * 1000) : 0;
          if (stationary && timestamp > (lastTimestamp ?? previous?.timestamp ?? -Infinity)) watchForReadings();
          if (!streamReady) {
            // Expo Android retains the last sensor events between subscriptions.
            // Require 200 ms of advancing timestamps that track arrival time;
            // a cached packet or a jump resets startup rather than capture quality.
            const sensorDelta = previous ? (acceleration.timestamp - previous.timestamp) * 1000 : 0;
            const arrivalDelta = previous ? arrival - previous.arrival : 0;
            if (!previous || sensorDelta <= 0 || sensorDelta > 250 || arrivalDelta > 250 || Math.abs(sensorDelta - arrivalDelta) > 100) steadySince = arrival;
            previous = { timestamp: acceleration.timestamp, arrival };
            if (arrival - steadySince < 200) return;
            streamReady = true;
            start = arrival;
            startedAt = new Date().toISOString();
            if (!stationary) {
              clearTimeout(timer);
              timer = setTimeout(() => finish(), durationMs);
            }
            callbacks.onReady?.();
          }
          if (finished) return;
          if (lastTimestamp !== null && acceleration.timestamp <= lastTimestamp) return;
          lastTimestamp = acceleration.timestamp;
          const rotation = rotationAxes(rotationRate);
          if (stationary) {
            previous = { timestamp, arrival };
            const reading: CalibrationReading = {
              elapsedMs: 0, durationMs, acceleration: Math.hypot(...linear), rotation: Math.hypot(...rotation),
              tilt: 0, yaw: 0, maxGapMs: gap,
            };
            const valid = Math.hypot(...gravity) >= 8 && Math.hypot(...gravity) <= 12 && stationaryWithinRange(reading, stationary.limits);
            if (valid) {
              start ??= arrival;
              startedAt ??= new Date().toISOString();
              reading.elapsedMs = arrival - start;
              accumulator.add(linear, gravity, rotation, timestamp, reading.elapsedMs);
              const summary = accumulator.summary(reading.elapsedMs);
              reading.tilt = summary.max_tilt_degrees;
              reading.yaw = summary.yaw_left_degrees + summary.yaw_right_degrees;
              if (stationaryWithinRange(reading, stationary.limits)) {
                if (reading.elapsedMs >= durationMs && stationary.accepts(evidence(reading.elapsedMs, startedAt))) {
                  callbacks.onReading?.(reading);
                  finish();
                  return;
                }
                if (reading.elapsedMs < durationMs) {
                  if (arrival - lastFeedback >= 200) {
                    lastFeedback = arrival;
                    callbacks.onReading?.(reading);
                  }
                  return;
                }
              }
            }
            const hadProgress = start !== null;
            if (hadProgress) accumulator = new CalibrationAccumulator(reference, limits);
            start = null;
            startedAt = null;
            if (hadProgress || arrival - lastFeedback >= 200) {
              lastFeedback = arrival;
              callbacks.onReading?.({ ...reading, elapsedMs: 0 });
            }
            return;
          }
          if (start === null) return;
          const elapsed = arrival - start;
          accumulator.add(linear, gravity, rotation, acceleration.timestamp, elapsed);
          if (arrival - lastFeedback >= 200) {
            const summary = accumulator.summary(elapsed);
            const vertical = reference ? linear.reduce((sum, value, index) => sum + value * reference.down[index], 0) : 0;
            callbacks.onReading?.({ elapsedMs: elapsed, durationMs: seconds * 1000,
              acceleration: summary.linear_rms, rotation: summary.rotation_peak,
              tilt: summary.max_tilt_degrees, yaw: summary.yaw_left_degrees + summary.yaw_right_degrees,
              maxGapMs: summary.max_gap_ms,
              ...(reference ? { movement: {
                braking: Math.max(0, -summary.longitudinal_min),
                leftDegrees: summary.yaw_left_degrees, rightDegrees: summary.yaw_right_degrees,
              } } : {}),
              ...(reference && reference.forward === null ? { forward: {
                acceleration: Math.hypot(...linear.map((value, index) => value - vertical * reference.down[index])),
                meanAcceleration: Math.hypot(summary.forward_x, summary.forward_y, summary.forward_z),
                durationMs: summary.forward_duration_ms, coherence: summary.forward_coherence, samples: summary.forward_sample_count,
              } } : {}),
            });
            lastFeedback = arrival;
            if (!finished && completion && reference && limits && movementCaptureComplete(summary, elapsed, reference, completion, limits)) finish();
          }
        }
        catch (error) { finish(error instanceof Error ? error : new Error('Motion capture failed. Repeat this step.')); }
      });
      if (signal.aborted) cancel();
    } catch { finish(new Error('Motion capture could not start. Check motion access and repeat this step.')); }
  });
}
