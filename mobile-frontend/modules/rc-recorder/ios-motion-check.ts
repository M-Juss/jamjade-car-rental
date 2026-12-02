import { requireOptionalNativeModule } from 'expo';
import { z } from 'zod';

const channelSchema = z.object({
  count: z.number().int().nonnegative(), background_count: z.number().int().nonnegative(),
  invalid_count: z.number().int().nonnegative(), stale_count: z.number().int().nonnegative(),
  clock_drops: z.number().int().nonnegative(), gaps: z.number().int().nonnegative(), max_gap_ms: z.number().finite().nonnegative(),
});
export const iosMotionCheckSchema = z.object({
  version: z.literal(4), running: z.boolean(),
  reason: z.enum(['not_started', 'running', 'stopped', 'completed', 'sensor_error', 'location_error']),
  elapsed_ms: z.number().finite().min(0).max(600000), duration_ms: z.union([z.literal(60000), z.literal(600000)]), requested_hz: z.literal(50),
  channels: z.object({ accelerometer: channelSchema.optional(), gyroscope: channelSchema.optional(), device_motion: channelSchema.optional() }),
  gps: z.object({ enabled: z.boolean(), fix_count: z.number().int().nonnegative(), background_fix_count: z.number().int().nonnegative(),
    max_gap_ms: z.number().finite().nonnegative(), last_accuracy_m: z.number().finite().nonnegative().nullable() }),
}).refine(value => value.elapsed_ms <= value.duration_ms && (value.duration_ms === 60000 || value.gps.enabled), {
  message: 'Invalid diagnostic duration or GPS mode.',
});
export type IosMotionCheck = z.infer<typeof iosMotionCheckSchema>;
export default requireOptionalNativeModule<{
  start(consent: boolean, gpsConsent: boolean, durationSeconds: 60 | 600): Promise<unknown>;
  status(): Promise<unknown>;
  stop(): Promise<unknown>;
  clear(): Promise<void>;
}>('JamJadeIosMotionCheck');
