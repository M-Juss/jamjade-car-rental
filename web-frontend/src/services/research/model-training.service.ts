import { apiGet, apiPost } from '@/services/http';
import { trainRcModelSchema, activateRcModelSchema, type TrainRcModelValues } from '@/validations/research/model-training';
import type { NativeRecording } from './native-types';
export type RcModelVersion = {
  id: string; name: string; state: 'queued' | 'running' | 'ready' | 'failed'; recording_count: number; model_sha256: string | null;
  training_source?: { model_name: string; inherited_recording_count: number; additional_recording_count: number } | null;
  error: string | null; created_at: string; finished_at: string | null;
  metrics: { examples: number; feature_count: 35; classes: string[]; validation: {
    accuracy: number; macro_f1_fixed_seven_classes: number; group_count: number; folds: number;
    per_class: Record<string, { precision: number; recall: number; f1: number; support: number }>;
  } } | null;
};
export type RcTrainingSource = { id: string; name: string; created_at?: string | null; available: boolean; recording_count: number | null; reason: string | null };
export type RcModelState = { version_id: string | null; name: string; model_sha256: string; revision: number };
export type RcModelLibrary = {
  active: RcModelState;
  baseline: { id: 'baseline'; name: string; recording_count: number | null; model_sha256: string;
    evaluation?: { method: 'reserved-final-evaluation'; accuracy: number; macro_f1: number; examples: number; recordings: number } | null };
  training_available: boolean;
  versions: RcModelVersion[];
};
export type RcModelEntry = {
  id: string; name: string; recording_count: number | null; activated: boolean; version: RcModelVersion | null;
  // Reserved test for the frozen baseline; grouped cross-validation for trained versions.
  score: { accuracy: number; macroF1: number; method: 'Reserved test' | 'Cross-validation' } | null;
};
export function getRcModelEntries(library: RcModelLibrary): RcModelEntry[] {
  return [
    { id: library.baseline.id, name: library.baseline.name, recording_count: library.baseline.recording_count,
      activated: library.active.version_id === null, version: null,
      score: library.baseline.evaluation ? { accuracy: library.baseline.evaluation.accuracy, macroF1: library.baseline.evaluation.macro_f1, method: 'Reserved test' } : null },
    ...library.versions.map(version => ({ id: version.id, name: version.name, recording_count: version.recording_count,
      activated: library.active.version_id === version.id, version,
      score: version.metrics ? { accuracy: version.metrics.validation.accuracy, macroF1: version.metrics.validation.macro_f1_fixed_seven_classes, method: 'Cross-validation' as const } : null })),
  ];
}
const path = '/api/management/admin/rc-research/model-versions';
export async function getRcModels(signal?: AbortSignal) { return (await apiGet<RcModelLibrary>(path, { signal, cache: 'no-store' })).data; }
export async function getRcTrainingSources(signal?: AbortSignal) { return (await apiGet<RcTrainingSource[]>(`${path}/training-sources`, { signal, cache: 'no-store' })).data; }
export async function getRcTrainingRecordings(page: number, source: string, signal?: AbortSignal) {
  const response = await apiGet<NativeRecording[]>(`${path}/recordings?page=${page}&per_page=10&base_model_id=${encodeURIComponent(source)}`, { signal, cache: 'no-store' });
  return { records: response.data, page: Number(response.meta?.current_page ?? 1), lastPage: Number(response.meta?.last_page ?? 1), total: Number(response.meta?.total ?? 0) };
}
export async function trainRcModel(values: TrainRcModelValues) { return (await apiPost<RcModelVersion>(path, trainRcModelSchema.parse(values))).data; }
export async function activateRcModel(version: string | null, revision: number) {
  return (await apiPost<RcModelState>(`${path}/activate`, activateRcModelSchema.parse({ version_id: version, base_revision: revision, reviewed: true }))).data;
}
