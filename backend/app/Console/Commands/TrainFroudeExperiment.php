<?php

namespace App\Console\Commands;

use App\Models\RcModelVersion;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\RcFroudeTrainingService;
use App\Services\RcModelTrainingService;
use App\Services\RcResearchAccessService;
use App\Services\RcVehicleModelService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class TrainFroudeExperiment extends Command
{
    protected $signature = 'rc:models:froude-experiment {vehicle : Demo booking vehicle ID} {admin : Technical Admin ID}
        {--assign= : Use an existing ready Froude candidate instead of training}';

    protected $description = 'Train a separate Giorno wheelbase Froude experiment and replace the vehicle’s x86 assignment';

    public function handle(RcModelTrainingService $training, RcVehicleModelService $vehicles): int
    {
        $actor = User::findOrFail($this->argument('admin'));
        $vehicle = Vehicle::findOrFail($this->argument('vehicle'));
        abort_unless($actor->is_active && $actor->hasRole('admin') && app(RcResearchAccessService::class)->enabled(), 403);
        $model = $this->option('assign') ? RcModelVersion::where('user_id', $actor->id)->findOrFail($this->option('assign')) : $training->request($actor, [
            'name' => 'Experimental Froude-derived RC — Giorno+', 'base_model_id' => 'baseline', 'recording_ids' => [],
        ], $vehicle->id, RcFroudeTrainingService::RECIPE);
        if (! $this->option('assign')) {
            $training->runNext($model->id);
            $model->refresh();
        }
        if ($model->state !== 'ready') {
            $this->error($model->error ?? 'The candidate is not ready. Existing assignments are retained.');

            return self::FAILURE;
        }
        abort_unless(($model->training_basis['experiment']['augmentation'] ?? null) === RcFroudeTrainingService::RECIPE, 422);
        DB::transaction(function () use ($actor, $vehicle, $model, $vehicles) {
            $vehicles->assign($actor, $vehicle, $model);
            foreach (RcModelVersion::where('user_id', $actor->id)->where('state', 'ready')->get() as $old) {
                if (($old->training_basis['experiment']['augmentation'] ?? null) === RcModelTrainingService::SCALE_EXPERIMENT
                    && ($old->training_basis['experiment']['vehicle_id'] ?? null) === $vehicle->id) {
                    $vehicles->removeExperiment($actor, $vehicle, $old->id);
                }
            }
        });
        $this->info('Froude experiment '.$model->id.' assigned to vehicle '.$vehicle->id.'. Matching x86 versions removed from selection.');
        $validation = $model->metrics['validation'];
        $baseline = $validation['unaugmented_comparison'];
        $derived = $validation['scaled_input_comparison'];
        $this->table(['Evaluation', 'Accuracy', 'Macro F1'], array_map(fn ($label, $result) => [
            $label, round($result['accuracy'] * 100, 2).'%', round($result['macro_f1_fixed_seven_classes'] * 100, 2).'%',
        ], ['Original fit / original RC', 'Froude fit / original RC', 'Froude fit / derived RC'], [$baseline, $validation, $derived]));
        $this->line('Live readings remain unchanged at 50 Hz. Motorcycle accuracy and walking false-positive performance are unverified.');

        return self::SUCCESS;
    }
}
