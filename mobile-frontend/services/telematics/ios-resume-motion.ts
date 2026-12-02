import type { DeviceMotionMeasurement } from 'expo-sensors';
import native, { assertRentalMotionBuild } from '@/modules/rc-recorder/rental-motion';

type Reading = Pick<DeviceMotionMeasurement, 'acceleration' | 'accelerationIncludingGravity' | 'rotationRate'>;
// Canonical native XYZ rates intentionally map to the shared accumulator's XYZ
// aliases, rather than Expo iOS's different alpha/beta/gamma field ordering.
export function subscribeIosResumeMotion(onReading: (value: Reading) => void, onError: (error: Error) => void) {
  assertRentalMotionBuild();
  if (!native?.beginRentalMotion || !native.readRentalMotion || !native.cancelRentalMotion) throw new Error('Install the updated iOS app to check motion.');
  const module = native;
  let cancelled = false, id: string | null = null, next = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const remove = () => { cancelled = true; clearTimeout(timer); if (id) void module.cancelRentalMotion?.(id).catch(() => {}); };
  const fail = (error: unknown) => { if (!cancelled) { remove(); onError(error instanceof Error ? error : new Error('Motion check was interrupted.')); } };
  const read = async () => {
    if (cancelled || !id) return;
    try {
      const batch = JSON.parse(await module.readRentalMotion!(id)) as { rows: number[][] };
      if (cancelled) return;
      for (const [ms, ax, ay, az, gx, gy, gz, ux, uy, uz] of batch.rows) {
        if (ms < next) continue;
        next = Number.isFinite(next) ? next + 50 : ms + 50;
        if (next <= ms) next = ms + 50;
        const timestamp = ms / 1000, degrees = 180 / Math.PI;
        onReading({ acceleration: { x: ax - ux, y: ay - uy, z: az - uz, timestamp },
          accelerationIncludingGravity: { x: ax - 2 * ux, y: ay - 2 * uy, z: az - 2 * uz, timestamp },
          rotationRate: { alpha: gx * degrees, beta: gy * degrees, gamma: gz * degrees, timestamp } });
        if (cancelled) return;
      }
      timer = setTimeout(() => void read(), 50);
    } catch (error) { fail(error); }
  };
  void module.beginRentalMotion!(0).then(captureId => {
    id = captureId;
    if (cancelled) void module.cancelRentalMotion?.(id).catch(() => {});
    else void read();
  }).catch(fail);
  return { remove };
}
