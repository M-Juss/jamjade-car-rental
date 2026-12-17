<?php

namespace App\Services;

use App\Models\RcModelVersion;
use App\Models\User;
use Illuminate\Validation\ValidationException;

class RcModelTrainingSourceService
{
    private array $models = [];

    public function __construct(private readonly RcBaselineTrainingService $baseline) {}

    public function options(User $actor): array
    {
        $this->authorize($actor);
        $saved = RcModelVersion::where('user_id', $actor->id)->where('state', 'ready')->latest()->limit(100)->get();
        foreach ($saved as $model) {
            $this->models[$actor->id.':'.$model->id] = $model;
        }
        $models = [['id' => 'baseline', 'name' => 'RC baseline', 'created_at' => null], ...$saved->map(fn ($model) => ['id' => $model->id, 'name' => $model->name, 'created_at' => $model->created_at->toISOString()])->all(), ['id' => 'new', 'name' => 'New training set', 'created_at' => null]];

        return array_map(function ($entry) use ($actor) {
            try {
                $source = $this->resolve($actor, $entry['id']);

                return [...$entry, 'available' => true, 'recording_count' => $source['recording_count'], 'reason' => null];
            } catch (\Throwable) {
                return [...$entry, 'available' => false, 'recording_count' => null, 'reason' => 'Saved training data is unavailable.'];
            }
        }, $models);
    }

    public function resolve(User $actor, string $id): array
    {
        $this->authorize($actor);
        $model = in_array($id, ['baseline', 'new'], true) ? null : ($this->models[$actor->id.':'.$id] ??= RcModelVersion::where('user_id', $actor->id)->where('state', 'ready')->findOrFail($id));
        if (isset($model?->training_basis['experiment'])) {
            throw ValidationException::withMessages(['base_model_id' => 'Experimental augmented models cannot be inherited as ordinary RC training sources.']);
        }
        try {
            $inventory = $this->baseline->inventory();
        } catch (\Throwable) {
            throw ValidationException::withMessages(['base_model_id' => 'The original RC training snapshot is unavailable.']);
        }
        if (($model?->training_basis['baseline_snapshot_sha256'] ?? null) !== null && $model->training_basis['baseline_snapshot_sha256'] !== RcBaselineTrainingService::SNAPSHOT_SHA256) {
            throw ValidationException::withMessages(['base_model_id' => 'The selected model uses an unsupported training snapshot.']);
        }
        $selection = $model?->selection ?? [];
        $usesBaseline = $id === 'baseline' || ($model?->training_basis['baseline_snapshot_sha256'] ?? null) === RcBaselineTrainingService::SNAPSHOT_SHA256;
        $included = array_values(array_unique([...($usesBaseline ? $inventory['recording_ids'] : []), ...array_column($selection, 'recording_id')]));
        $this->guardReserved($selection, $inventory);

        return ['selection' => $selection, 'included_ids' => $included, 'reserved_ids' => $inventory['reserved_ids'], 'reserved_sessions' => $inventory['reserved_sessions'],
            'recording_count' => count($included), 'basis' => ['model_id' => $id, 'model_name' => $model?->name ?? ($id === 'new' ? 'New training set' : 'RC baseline'), 'model_sha256' => $model?->model_sha256 ?? ($id === 'new' ? null : RcDemoInferenceService::MODEL_SHA256),
                'baseline_snapshot_sha256' => $usesBaseline ? RcBaselineTrainingService::SNAPSHOT_SHA256 : null,
                'baseline_recording_count' => $usesBaseline ? count($inventory['recording_ids']) : 0, 'inherited_recording_count' => count($included)]];
    }

    public function guardReserved(array $selection, array $inventory): void
    {
        if (array_intersect(array_column($selection, 'recording_id'), $inventory['reserved_ids']) || array_intersect(array_column($selection, 'session_id'), $inventory['reserved_sessions'])) {
            throw ValidationException::withMessages(['recording_ids' => 'Reserved evaluation recordings cannot be included in training.']);
        }
    }

    public function examples(?array $basis): array
    {
        if (! $basis || ! ($basis['baseline_snapshot_sha256'] ?? null)) {
            return [];
        }
        abort_unless(hash_equals(RcBaselineTrainingService::SNAPSHOT_SHA256, $basis['baseline_snapshot_sha256']), 409, 'The baseline snapshot changed.');

        if (($basis['experiment']['augmentation'] ?? null) === RcFroudeTrainingService::RECIPE) {
            return app(RcFroudeTrainingService::class)->examples();
        }

        return ($basis['experiment']['augmentation'] ?? null) === RcModelTrainingService::SCALE_EXPERIMENT
            ? $this->baseline->examples(true) : $this->baseline->examples();
    }

    private function authorize(User $actor): void
    {
        abort_unless($actor->is_active && $actor->hasRole('admin') && app(RcResearchAccessService::class)->enabled(), 403);
    }
}
