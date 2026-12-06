<?php

namespace App\Services;

use App\Models\RcAnnotationRevision;
use App\Models\RcNativeRecording;
use App\Models\RcObservationRevision;
use App\Models\RcProcessingRun;
use App\Models\User;
use App\Support\RcNativeProtocol;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;

class RcModelDatasetService
{
    public function eligible(User $owner): Builder
    {
        abort_unless($owner->is_active && $owner->hasRole('admin'), 403);

        return RcNativeRecording::where('state', 'verified')->where('capture_state', 'stopped')
            ->whereHas('collectionContext')->whereHas('latestAnnotation', fn ($q) => $q->where('state', 'reviewed'))
            ->whereHas('latestObservation')->with(['collectionContext', 'latestAnnotation', 'latestObservation']);
    }

    public function freeze(User $owner, array $ids, bool $partial = false): array
    {
        $records = $this->eligible($owner)->whereIn('id', $ids)->get()->keyBy('id');
        if ($records->count() !== count($ids)) {
            $this->invalid('Select verified RC recordings with reviewed labels and observations.');
        }
        $annotations = RcAnnotationRevision::whereIn('id', $records->pluck('latestAnnotation.id'))->get()->keyBy('id');
        $observations = RcObservationRevision::whereIn('id', $records->pluck('latestObservation.id'))->get()->keyBy('id');
        $runs = RcProcessingRun::whereIn('recording_id', $ids)->where('cutoff_hz', 5)->whereNotNull('reference_run_id')
            ->orderByDesc('created_at')->orderByDesc('id')->get()->groupBy('recording_id');
        $selection = [];
        foreach ($ids as $id) {
            $record = $records[$id];
            $context = $record->collectionContext->payload;
            $a = $annotations[$record->latestAnnotation->id];
            $o = $observations[$record->latestObservation->id];
            $run = $runs->get($id)?->first();
            if ($a->manifest_sha256 !== $record->manifest_sha256 || ($context['session']['preset_id'] ?? null) !== 'mn82s_roof_v1' || ! $run || $run->version !== RcMotionProcessing::REUSE_VERSION || $a->intervals === []
                || ($o->payload['completed_as_planned'] ?? null) !== true || array_diff($o->payload['flags'] ?? [], ['steering_corrections'])) {
                $this->invalid('Select completed RC trials with a prepared 5 Hz reference and no unresolved deviation.');
            }
            $selection[] = ['recording_id' => $id, 'manifest_sha256' => $record->manifest_sha256, 'session_id' => $context['session']['id'],
                'annotation_id' => $a->id, 'annotation_fingerprint' => $a->fingerprint, 'observation_id' => $o->id, 'observation_sha256' => $o->content_sha256,
                'processing_id' => $run->id, 'processing_sha256' => $run->payload_sha256];
        }
        if (! $partial && count(array_unique(array_column($selection, 'session_id'))) < 3) {
            $this->invalid('Select recordings from at least three research sessions.');
        }

        return $selection;
    }

    public function examples(array $selection, int $owner, bool $checkCoverage = true): array
    {
        $actor = User::findOrFail($owner);
        abort_unless($actor->is_active && $actor->hasRole('admin'), 403);
        $rows = [];
        foreach ($selection as $entry) {
            $record = RcNativeRecording::findOrFail($entry['recording_id']);
            abort_unless($record->state === 'verified' && $record->capture_state === 'stopped' && hash_equals($record->manifest_sha256, $entry['manifest_sha256']), 409, 'A training source changed.');
            $annotation = RcAnnotationRevision::where('recording_id', $record->id)->findOrFail($entry['annotation_id']);
            $observation = RcObservationRevision::where('recording_id', $record->id)->findOrFail($entry['observation_id']);
            $run = RcProcessingRun::where('recording_id', $record->id)->findOrFail($entry['processing_id']);
            abort_unless($annotation->manifest_sha256 === $record->manifest_sha256 && $annotation->state === 'reviewed' && hash_equals($annotation->fingerprint, $entry['annotation_fingerprint']) && hash_equals($observation->content_sha256, $entry['observation_sha256'])
                && hash_equals($run->payload_sha256, $entry['processing_sha256']), 409, 'A training revision changed.');
            $research = app(RcNativeResearchService::class);
            $manifest = $research->manifest($record);
            $result = app(RcProcessingRunService::class)->result($run);
            $reference = $run->referenceRun()->firstOrFail();
            $resolved = app(RcReferenceReuseService::class)->resolve($record, $manifest, $reference, app(RcProcessingRunService::class)->result($reference));
            abort_unless($run->version === RcMotionProcessing::REUSE_VERSION
                && ($result['source']['recording_id'] ?? null) === $record->id
                && ($result['source']['manifest_sha256'] ?? null) === $record->manifest_sha256
                && ($result['source']['chunk_inventory_sha256'] ?? null) === $manifest['chunk_inventory_sha256']
                && ($result['settings']['grid_ms'] ?? null) === 20 && ($result['config']['cutoff_hz'] ?? null) === 5
                && RcNativeProtocol::canonical($result['reference_origin'] ?? []) === RcNativeProtocol::canonical($resolved['origin']), 409, 'Processing source or reference changed.');
            foreach (['accelerometer', 'gyroscope'] as $channel) {
                $research->processingWindow($record, $channel, $result['config']['start_ms'], $result['config']['end_ms']);
            }
            foreach ($annotation->intervals as $index => $label) {
                if ($label['movement'] === 'stationary') {
                    continue;
                }
                if ($record->collectionContext?->isLegacyLaneChange() && $label['movement'] === 'swerving') {
                    $label['movement'] = 'lane_change';
                }
                $target = $this->target($label);
                if ($target === null) {
                    $this->invalid('Every selected moving interval needs a reviewed movement, direction and severity.');
                }
                $selected = [...$label, 'annotation_index' => $index, 'target' => $target, 'role' => 'supervised_target', 'selection_basis' => 'reviewed_interval',
                    'paired_rows' => (int) ceil($label['end_ms'] / 20) - (int) ceil($label['start_ms'] / 20)];
                $interval = app(RcPilotDatasetExportService::class)->interval($selected, $result, $record->id, $annotation->id);
                $rows[] = ['id' => $interval['id'], 'group' => $entry['session_id'], 'target' => $target,
                    'features' => app(DriveMonitoringFeatureService::class)->extract($interval['samples'])];
                if (count($rows) > 10000) {
                    $this->invalid('Select at most 10,000 labeled intervals.');
                }
            }
        }
        if ($checkCoverage) {
            $this->validateCoverage($rows);
        }

        return $rows;
    }

    public function validateCoverage(array $rows): void
    {
        if (count($rows) > 10000 || count(array_unique(array_column($rows, 'id'))) !== count($rows)) {
            $this->invalid('The training set exceeds its limit or contains duplicate intervals.');
        }
        if (count(array_unique(array_column($rows, 'group'))) < 3) {
            $this->invalid('Training needs at least three research sessions in the combined dataset.');
        }
        foreach (RcPilotTrainingService::CLASSES_V2 as $target) {
            $groups = array_unique(array_column(array_filter($rows, fn ($row) => $row['target'] === $target), 'group'));
            if (count($groups) < 2) {
                $this->invalid('Every maneuver needs reviewed examples from at least two research sessions.');
            }
        }

    }

    public function target(array $label): ?string
    {
        if (($label['certainty'] ?? null) !== 'reviewed' || ! in_array($label['source'] ?? null, ['observed', 'operator_report'], true)
            || ! in_array($label['direction'] ?? null, ['forward', 'reverse'], true)) {
            return null;
        }
        $m = $label['movement'];
        $s = $label['severity'];

        return match (true) {
            $m === 'lane_change' && $s === 'normal' => 'lane_change',
            $m === 'swerving' && in_array($s, ['normal', 'harsh'], true) => $s.'_swerve',
            $s === 'normal' && in_array($m, ['driving', 'acceleration', 'braking', 'left_turn', 'right_turn'], true) => 'normal_motion',
            $s === 'harsh' && in_array($m, ['left_turn', 'right_turn'], true) => 'harsh_cornering',
            $s === 'harsh' && in_array($m, ['acceleration', 'braking'], true) => 'harsh_'.$m,
            default => null,
        };
    }

    private function invalid(string $message): never
    {
        throw ValidationException::withMessages(['recording_ids' => $message]);
    }
}
