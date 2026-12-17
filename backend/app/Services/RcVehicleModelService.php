<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\RcModelVersion;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Support\Facades\DB;

class RcVehicleModelService
{
    public function modelHash(Booking $booking, bool $supportsRegistry): string
    {
        $assignment = DB::table('rc_vehicle_models')->where('vehicle_id', $booking->vehicle_id)->first();
        if (! $assignment) {
            return $supportsRegistry ? app(RcModelRegistry::class)->currentHash() : RcDemoInferenceService::MODEL_SHA256;
        }
        abort_unless($supportsRegistry, 422, 'Update the app to use this rental’s experimental motion model.');
        $model = RcModelVersion::where('state', 'ready')->find($assignment->model_version_id);
        abort_unless($model && ($model->training_basis['experiment']['vehicle_id'] ?? null) === (int) $booking->vehicle_id,
            503, 'The assigned motion model is unavailable.');
        app(RcModelRegistry::class)->artifact($model->model_sha256);

        return $model->model_sha256;
    }

    public function removeExperiment(User $actor, Vehicle $vehicle, string $versionId): void
    {
        abort_unless($actor->is_active && $actor->hasRole('admin') && app(RcResearchAccessService::class)->enabled(), 403);
        DB::transaction(function () use ($actor, $vehicle, $versionId) {
            Vehicle::whereKey($vehicle->id)->lockForUpdate()->firstOrFail();
            $model = RcModelVersion::withTrashed()->where('user_id', $actor->id)->lockForUpdate()->findOrFail($versionId);
            abort_unless(($model->training_basis['experiment']['vehicle_id'] ?? null) === $vehicle->id
                && in_array($model->training_basis['experiment']['augmentation'] ?? null, ['acceleration-scale-5pct-v1', RcModelTrainingService::SCALE_EXPERIMENT, RcFroudeTrainingService::RECIPE], true),
                422, 'Only this vehicle’s experimental augmentation model can be removed here.');
            abort_if($model->model_sha256 === RcDemoInferenceService::MODEL_SHA256
                || DB::table('rc_model_state')->where('active_version_id', $model->id)->exists(),
                422, 'The shared RC model cannot be removed.');
            abort_if(in_array($model->state, ['queued', 'running'], true), 409, 'Wait for training to finish before removing this experiment.');
            DB::table('rc_vehicle_models')->where('model_version_id', $model->id)->delete();
            if (! $model->trashed()) {
                $model->delete();
                activity()->causedBy($actor)->performedOn($vehicle)->event('rc_model_experiment_removed')
                    ->withProperties(['model_version_id' => $model->id])->log('Experimental augmentation model removed from use.');
            }
        });
    }

    public function assign(User $actor, Vehicle $vehicle, ?RcModelVersion $model): void
    {
        abort_unless($actor->is_active && $actor->hasRole('admin') && app(RcResearchAccessService::class)->enabled(), 403);
        DB::transaction(function () use ($actor, $vehicle, $model) {
            Vehicle::whereKey($vehicle->id)->lockForUpdate()->firstOrFail();
            if ($model) {
                $model = RcModelVersion::where('user_id', $actor->id)->where('state', 'ready')->findOrFail($model->id);
                abort_unless(($model->training_basis['experiment']['vehicle_id'] ?? null) === $vehicle->id
                    && in_array($model->training_basis['experiment']['augmentation'] ?? null, ['acceleration-scale-5pct-v1', RcModelTrainingService::SCALE_EXPERIMENT, RcFroudeTrainingService::RECIPE], true)
                    && ($model->metrics['validation']['group_count'] ?? 0) >= 3, 422, 'Review a completed experiment for this vehicle.');
                app(RcModelRegistry::class)->artifact($model->model_sha256);
                DB::table('rc_vehicle_models')->upsert([['vehicle_id' => $vehicle->id, 'model_version_id' => $model->id,
                    'assigned_by' => $actor->id, 'created_at' => now(), 'updated_at' => now()]], ['vehicle_id'], ['model_version_id', 'assigned_by', 'updated_at']);
            } else {
                DB::table('rc_vehicle_models')->where('vehicle_id', $vehicle->id)->delete();
            }
            activity()->causedBy($actor)->performedOn($vehicle)->event('rc_vehicle_model_assigned')
                ->withProperties(['model_version_id' => $model?->id])->log('Experimental rental motion model assignment updated.');
        });
    }
}
