import { requireOptionalNativeModule } from 'expo';
import { z } from 'zod';

const summary = z.object({
  count: z.number().int().nonnegative(), background_count: z.number().int().nonnegative(),
  invalid_count: z.number().int().nonnegative(), duplicate_count: z.number().int().nonnegative(),
  backward_count: z.number().int().nonnegative(), gaps: z.number().int().nonnegative(),
  max_gap_ms: z.number().finite().nonnegative(), segments: z.number().int().nonnegative(),
});
export const iosSavedRecordingSchema = z.object({
  id: z.uuid(), started_at: z.iso.datetime().nullish(),
  state: z.enum(['recording', 'stopped', 'completed', 'interrupted', 'unavailable']),
  stop_reason: z.string().max(64).nullish(), duration_ms: z.number().finite().min(0).max(600000),
  unknown_tail: z.boolean(), integrity: z.enum(['checkpointed', 'verified', 'recovered', 'unavailable']),
  channels: z.object({ accelerometer: summary.optional(), gyroscope: summary.optional(), device_motion: summary.optional() }),
});
export const iosResearchStatusSchema = z.object({
  version: z.literal(1), source: z.literal('ios_core_motion_v3'), running: z.boolean(),
  active: iosSavedRecordingSchema.nullish(), records: z.array(iosSavedRecordingSchema).max(100), error: z.string().max(250).nullish(),
}).refine(value => value.running === Boolean(value.active) && (!value.active || value.active.state === 'recording'));
export type IosSavedRecording = z.infer<typeof iosSavedRecordingSchema>;
export type IosResearchStatus = z.infer<typeof iosResearchStatusSchema>;
export default requireOptionalNativeModule<{
  motorcycleCollectionVersion?(): number;
  selectCollectionPreset?(preset: string): Promise<void>;
  modelRegistryVersion?(): number;
  newIdentity(): string;
  hash(value: string): Promise<string>;
  driveStartIdentity(config: string): Promise<string>;
  clearDriveStartIdentity(): Promise<void>;
  startResearchMonitoring(config: string): Promise<void>;
  configureDriveUpload(config: string): Promise<void>;
  driveUploadStatus(): Promise<string>;
  readLibrary(): Promise<string>;
  saveLibrary(value: string): Promise<void>;
  metadata(id: string): Promise<string>;
  saveMetadata(id: string, value: string): Promise<void>;
  stageCollection(value: string): Promise<void>;
  exportManifest(id: string): Promise<string>;
  exportChunk(id: string, channel: string, index: number): Promise<string>;
  collectionCheck(mount: string): Promise<string>;
  checkStatus(): Promise<string>;
  cancelCheck(): Promise<void>;
  unlock(owner: string, seconds: number): Promise<string>;
  start(consent: boolean, gpsConsent: boolean): Promise<string>;
  status(): Promise<string>;
  stop(id: string): Promise<string>;
  verify(id: string): Promise<string>;
  delete(id: string): Promise<string>;
  lock(): Promise<void>;
}>('JamJadeIosResearchRecorder');
