<?php

namespace App\Services;

use App\Models\RcModelVersion;
use App\Models\User;
use App\Support\RcRuntimeArtifact;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class RcModelRegistry
{
    public function state(): array
    {
        $state = DB::table('rc_model_state')->where('id', 1)->firstOrFail();
        $model = $state->active_version_id ? RcModelVersion::findOrFail($state->active_version_id) : null;

        return ['version_id' => $model?->id, 'name' => $model?->name ?? 'RC baseline', 'model_sha256' => $model?->model_sha256 ?? RcDemoInferenceService::MODEL_SHA256, 'revision' => (int) $state->revision];
    }

    public function currentHash(): string
    {
        return $this->state()['model_sha256'];
    }

    public function artifact(string $hash): array
    {
        // Historical and pending sessions retain access to their exact removed model.
        $model = RcModelVersion::withTrashed()->where('model_sha256', $hash)->where('state', 'ready')->firstOrFail();
        try {
            $json = Crypt::decryptString(Storage::disk('local')->get($model->artifact_path));
            abort_unless(hash_equals($model->runtime_sha256, hash('sha256', $json)), 503, 'The model could not be verified.');
            $forest = json_decode($json, true, 64, JSON_THROW_ON_ERROR);
            RcRuntimeArtifact::validate($forest, $hash);

            return $forest;
        } catch (\Throwable) {
            abort(503, 'The model could not be verified.');
        }
    }

    public function activate(User $actor, array $input): array
    {
        abort_unless($actor->is_active && $actor->hasRole('admin'), 403);

        return DB::transaction(function () use ($actor, $input) {
            $state = DB::table('rc_model_state')->where('id', 1)->lockForUpdate()->firstOrFail();
            abort_unless((int) $state->revision === $input['base_revision'], 409, 'The active model changed. Refresh and review again.');
            if ($input['version_id']) {
                $model = RcModelVersion::where('user_id', $actor->id)->where('state', 'ready')->findOrFail($input['version_id']);
                abort_if(isset($model->training_basis['experiment']), 422, 'Experimental models require a vehicle-specific assignment.');
                abort_unless(($model->metrics['validation']['group_count'] ?? 0) >= 3, 422, 'Review a completed validation result before activation.');
                $this->artifact($model->model_sha256);
            }
            if (! $input['version_id']) {
                app(RcRuntimeForestService::class)->probabilities([array_fill(0, 35, 0)]);
            }
            DB::table('rc_model_state')->where('id', 1)->update(['active_version_id' => $input['version_id'], 'revision' => $state->revision + 1, 'updated_at' => now()]);
            activity()->causedBy($actor)->event('rc_model_activated')->withProperties(['version_id' => $input['version_id']])->log('RC model activated for future sessions.');

            return $this->state();
        });
    }
}
