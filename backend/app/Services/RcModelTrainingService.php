<?php

namespace App\Services;

use App\Models\RcModelVersion;
use App\Models\User;
use App\Models\Vehicle;
use App\Support\RcNativeProtocol;
use App\Support\RcRuntimeArtifact;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Process\Process;
use Throwable;

class RcModelTrainingService
{
    public const SCALE_EXPERIMENT = 'motion-scale-86-v1';

    public function __construct(private readonly RcModelDatasetService $datasets, private readonly RcModelTrainingSourceService $sources) {}

    public function recipeHash(): string
    {
        $files = ['app/Services/RcModelDatasetService.php', 'app/Services/RcModelTrainingSourceService.php', 'app/Services/RcBaselineTrainingService.php', 'app/Services/RcFroudeTrainingService.php', 'app/Services/DriveMonitoringFeatureService.php', 'app/Services/RcPilotFeatureService.php', 'app/Services/RcPilotDatasetExportService.php', 'app/Services/RcMotionProcessing.php', 'ml/train_rc_model_version.py', 'ml/train_pilot_v2.py', 'ml/requirements.txt'];

        return hash('sha256', implode('|', array_map(fn ($file) => hash_file('sha256', base_path($file)), $files)));
    }

    public function available(): bool
    {
        return is_executable(base_path('ml/.venv/bin/python'));
    }

    public function request(User $actor, array $input, ?int $experimentVehicleId = null, string $experimentRecipe = 'acceleration-scale-5pct-v1'): RcModelVersion
    {
        abort_unless($actor->is_active && $actor->hasRole('admin') && app(RcResearchAccessService::class)->enabled(), 403);
        abort_unless($this->available(), 503, 'Training is unavailable on this server.');

        if ($experimentVehicleId !== null) {
            abort_unless(in_array($experimentRecipe, ['acceleration-scale-5pct-v1', self::SCALE_EXPERIMENT, RcFroudeTrainingService::RECIPE], true), 422);
            Vehicle::findOrFail($experimentVehicleId);
            abort_unless($input['base_model_id'] === 'baseline' && $input['recording_ids'] === [], 422);
        }

        return DB::transaction(function () use ($actor, $input, $experimentVehicleId, $experimentRecipe) {
            User::whereKey($actor->id)->lockForUpdate()->firstOrFail();
            abort_if(RcModelVersion::where('user_id', $actor->id)->whereIn('state', ['queued', 'running'])->exists(), 409, 'Wait for the current training job.');
            abort_if(RcModelVersion::where('user_id', $actor->id)->count() >= 100, 409, 'Model version limit reached.');
            $ids = $input['recording_ids'];
            sort($ids);
            $source = $this->sources->resolve($actor, $input['base_model_id']);
            if (array_intersect($ids, $source['included_ids'])) {
                throw ValidationException::withMessages(['recording_ids' => 'These recordings are already included through the selected model.']);
            }
            $added = $this->datasets->freeze($actor, $ids, $input['base_model_id'] !== 'new');
            $this->sources->guardReserved($added, $source);
            $selection = [...$source['selection'], ...$added];
            usort($selection, fn ($a, $b) => strcmp($a['recording_id'], $b['recording_id']));
            abort_if(count($selection) + $source['basis']['baseline_recording_count'] > 1000, 422, 'The combined recording set exceeds its limit.');
            $basis = [...$source['basis'], 'additional_recording_count' => count($added)];
            if ($experimentVehicleId !== null) {
                $basis['experiment'] = ['augmentation' => $experimentRecipe, 'vehicle_id' => $experimentVehicleId,
                    'physical_vehicle' => '125cc motorcycle', 'status' => 'experimental'];
                if ($experimentRecipe === RcFroudeTrainingService::RECIPE) {
                    $basis['experiment'] += RcFroudeTrainingService::definition();
                }
                if ($experimentRecipe === self::SCALE_EXPERIMENT) {
                    $basis['experiment'] += ['factor' => 86, 'channels' => 'six prepared acceleration/rotation axes',
                        'live_scaling' => false, 'validation_input' => 'unscaled held-out sessions'];
                }
            }
            $datasetHash = hash('sha256', RcNativeProtocol::canonical(['selection' => $selection, 'baseline_snapshot_sha256' => $basis['baseline_snapshot_sha256']]));
            if ($experimentVehicleId !== null) {
                $datasetHash = hash('sha256', $datasetHash.RcNativeProtocol::canonical($basis['experiment']));
            }
            abort_if(RcModelVersion::where('user_id', $actor->id)->where('state', 'ready')->where('dataset_sha256', $datasetHash)->exists(), 409, 'This reviewed selection already has a trained version.');

            return RcModelVersion::create(['user_id' => $actor->id, 'name' => $input['name'], 'selection' => $selection, 'training_basis' => $basis,
                'recipe_sha256' => $this->recipeHash(), 'dataset_sha256' => $datasetHash, 'state' => 'queued']);
        });
    }

    public function runNext(?string $versionId = null): bool
    {
        $model = DB::transaction(function () use ($versionId) {
            $next = RcModelVersion::where('state', 'queued')->when($versionId, fn ($query) => $query->whereKey($versionId))->orderBy('created_at')->orderBy('id')->lockForUpdate()->first();
            if ($next) {
                $next->update(['state' => 'running', 'started_at' => now()]);
            }

            return $next;
        });
        if (! $model) {
            return false;
        }
        $path = null;
        try {
            $actor = User::findOrFail($model->user_id);
            abort_unless($actor->is_active && $actor->hasRole('admin') && app(RcResearchAccessService::class)->enabled(), 403);
            abort_unless(hash_equals($model->recipe_sha256, $this->recipeHash()), 409, 'The training recipe changed. Queue a new version.');
            $examples = [...$this->sources->examples($model->training_basis), ...$this->datasets->examples($model->selection, $actor->id, false)];
            $this->datasets->validateCoverage($examples);
            $augmentation = $model->training_basis['experiment']['augmentation'] ?? null;
            $result = $augmentation ? $this->train($examples, $augmentation) : $this->train($examples);
            abort_unless(($result['validation']['augmentation'] ?? null) === $augmentation, 422, 'The augmentation recipe differs.');
            RcRuntimeArtifact::validate($result['forest'], $result['forest']['model_sha256']);
            $json = json_encode($result['forest'], JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION);
            abort_if(strlen($json) > 4194304, 422, 'The candidate model is too large.');
            abort_unless(count($result['parity']) === min(100, count($examples))
                && ($result['validation']['method'] ?? null) === 'grouped-session-cross-validation-v1'
                && ($result['validation']['group_count'] ?? 0) === count(array_unique(array_column($examples, 'group'))), 422, 'Training validation differs.');
            // Validate the native-compatible exported forest against Python predictions.
            foreach (array_chunk($result['parity'], 100) as $checks) {
                $predictions = app(RcRuntimeForestService::class)->probabilitiesWithForest(array_column($checks, 'features'), $result['forest']);
                foreach ($checks as $i => $check) {
                    abort_unless(count($check['probabilities']) === 7, 422, 'Exported prediction layout differs.');
                    foreach ($check['probabilities'] as $j => $value) {
                        abort_if(abs($predictions[$i][$j] - $value) > 1e-10, 422, 'The exported model predictions differ.');
                    }
                }
            }
            $path = 'rc-models/'.$model->id.'/forest.json.encrypted';
            abort_unless(Storage::disk('local')->put($path, Crypt::encryptString($json)), 503, 'Model storage is unavailable.');
            $model->update(['state' => 'ready', 'model_sha256' => $result['forest']['model_sha256'], 'runtime_sha256' => hash('sha256', $json),
                'artifact_path' => $path, 'metrics' => ['validation' => $result['validation'], 'classes' => $result['forest']['classes'],
                    'input_sha256' => hash('sha256', RcNativeProtocol::canonical($examples)), 'examples' => count($examples), 'feature_count' => 35, 'trainer_sha256' => hash_file('sha256', base_path('ml/train_rc_model_version.py'))],
                'finished_at' => now()]);
        } catch (Throwable $error) {
            if ($path) {
                Storage::disk('local')->delete($path);
            }
            $reason = $error instanceof ValidationException ? collect($error->errors())->flatten()->first() : 'Training failed. Check the selected recordings and training environment.';
            $model->update(['state' => 'failed', 'error' => mb_substr($reason, 0, 240), 'finished_at' => now()]);
        }

        return true;
    }

    public function train(array $examples, ?string $augmentation = null): array
    {
        $process = new Process([base_path('ml/.venv/bin/python'), base_path('ml/train_rc_model_version.py')], base_path(), [
            'OPENBLAS_NUM_THREADS' => '1', 'OMP_NUM_THREADS' => '1', 'MKL_NUM_THREADS' => '1', 'PYTHONHASHSEED' => '42', 'PYTHONDONTWRITEBYTECODE' => '1']);
        $process->setInput(json_encode(['version' => 'rc-model-training-v1', 'examples' => $examples, 'augmentation' => $augmentation], JSON_THROW_ON_ERROR))->setTimeout(180)->run();
        abort_unless($process->isSuccessful() && strlen($process->getOutput()) <= 8 * 1024 * 1024, 422, 'Model training could not complete.');

        return json_decode($process->getOutput(), true, 64, JSON_THROW_ON_ERROR);
    }
}
