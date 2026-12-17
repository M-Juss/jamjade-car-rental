<?php

namespace App\Console\Commands;

use App\Models\RcModelVersion;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\RcBaselineTrainingService;
use App\Services\RcModelRegistry;
use App\Services\RcModelTrainingService;
use App\Services\RcModelTrainingSourceService;
use App\Services\RcResearchAccessService;
use App\Services\RcVehicleModelService;
use Illuminate\Console\Command;

class TrainScaledMotionExperiment extends Command
{
    protected $signature = 'rc:models:scale-experiment {vehicle : Existing demo vehicle ID} {admin : Technical Admin ID}
        {--compare= : Recalculate matching-scale validation for an owned experiment without replacing its forest or assignment}
        {--assign= : Assign an already trained experiment version instead of training}
        {--clear : Remove the assignment for future monitoring sessions}
        {--remove= : Remove one augmentation version and its assignment, preserving historical session artifacts}';

    protected $description = 'Train and bind a separate x86 motion experiment from the locked RC development corpus';

    public function handle(RcModelTrainingService $training, RcVehicleModelService $vehicles, RcModelTrainingSourceService $sources): int
    {
        $actor = User::findOrFail($this->argument('admin'));
        $vehicle = Vehicle::findOrFail($this->argument('vehicle'));
        abort_unless($actor->is_active && $actor->hasRole('admin') && app(RcResearchAccessService::class)->enabled(), 403);
        abort_if(count(array_filter([$this->option('clear'), $this->option('assign'), $this->option('remove'), $this->option('compare')])) > 1,
            422, 'Choose only one of assign, clear, remove or compare.');
        if ($this->option('compare')) {
            $model = RcModelVersion::where('user_id', $actor->id)->where('state', 'ready')->findOrFail($this->option('compare'));
            abort_unless(($model->training_basis['experiment']['augmentation'] ?? null) === RcModelTrainingService::SCALE_EXPERIMENT
                && ($model->training_basis['experiment']['vehicle_id'] ?? null) === $vehicle->id
                && ($model->training_basis['baseline_snapshot_sha256'] ?? null) === RcBaselineTrainingService::SNAPSHOT_SHA256
                && $model->selection === [], 422, 'Choose this vehicle’s locked-corpus ×86 experiment.');
            app(RcModelRegistry::class)->artifact($model->model_sha256);
            $result = $training->train($sources->examples($model->training_basis), RcModelTrainingService::SCALE_EXPERIMENT);
            // Recalculate evidence only. The original RC and this candidate's forest stay immutable.
            abort_unless(hash_equals($model->model_sha256, $result['forest']['model_sha256']), 409, 'The refit differs from the saved experiment.');
            $metrics = $model->metrics;
            $metrics['validation']['scaled_input_comparison'] = $result['validation']['scaled_input_comparison'];
            $metrics['comparison_recipe_sha256'] = $training->recipeHash();
            $model->update(['metrics' => $metrics]);
            $this->showComparison($model);

            return self::SUCCESS;
        }
        if ($this->option('remove')) {
            $vehicles->removeExperiment($actor, $vehicle, $this->option('remove'));
            $this->info('Experimental augmentation model removed from the Models list and vehicle assignments.');
            $this->line('The original RC model is unchanged. Existing sessions retain their model for sync and history.');

            return self::SUCCESS;
        }
        if ($this->option('clear')) {
            $vehicles->assign($actor, $vehicle, null);
            $this->info('Assignment removed for future monitoring sessions.');

            return self::SUCCESS;
        }
        $model = $this->option('assign') ? RcModelVersion::findOrFail($this->option('assign')) : $training->request($actor, [
            'name' => 'Experimental RC motion ×86', 'base_model_id' => 'baseline', 'recording_ids' => [],
        ], $vehicle->id, RcModelTrainingService::SCALE_EXPERIMENT);
        if (! $this->option('assign')) {
            $training->runNext($model->id);
            $model->refresh();
        }
        abort_unless(($model->training_basis['experiment']['augmentation'] ?? null) === RcModelTrainingService::SCALE_EXPERIMENT, 422, 'Choose a separate ×86 experiment.');
        if ($model->state !== 'ready') {
            $this->error($model->error ?? 'The candidate is not ready.');

            return self::FAILURE;
        }
        $vehicles->assign($actor, $vehicle, $model);
        $this->info('Experimental model '.$model->id.' assigned to vehicle '.$vehicle->id.'. Motorcycle accuracy remains unverified.');
        $this->showComparison($model);

        return self::SUCCESS;
    }

    private function showComparison(RcModelVersion $model): void
    {
        $validation = $model->metrics['validation'];
        $this->line('Unscaled RC grouped validation accuracy: '.round($validation['accuracy'] * 100, 2).'%; unaugmented comparison: '.round($validation['unaugmented_comparison']['accuracy'] * 100, 2).'%.');

        $this->line('Macro F1: '.round($validation['macro_f1_fixed_seven_classes'] * 100, 2).'%; unscaled comparator: '.round($validation['unaugmented_comparison']['macro_f1_fixed_seven_classes'] * 100, 2).'%.');
        $this->table(['Class', 'Unscaled fit recall', '×86 fit recall'], collect($validation['per_class'])->map(fn ($metrics, $class) => [
            $class, round($validation['unaugmented_comparison']['per_class'][$class]['recall'] * 100, 2).'%', round($metrics['recall'] * 100, 2).'%',
        ])->values()->all());

        if ($scaled = $validation['scaled_input_comparison'] ?? null) {
            $this->line('Matched ×86 held-out RC accuracy: '.round($scaled['accuracy'] * 100, 2).'%; macro F1: '.round($scaled['macro_f1_fixed_seven_classes'] * 100, 2).'%.');
            $this->table(['Class', 'Original-scale recall', 'Matched ×86 recall'], collect($scaled['per_class'])->map(fn ($metrics, $class) => [
                $class, round($validation['unaugmented_comparison']['per_class'][$class]['recall'] * 100, 2).'%', round($metrics['recall'] * 100, 2).'%',
            ])->values()->all());
            $this->line('Matched-scale experiment only. Live phone readings are unchanged; real-vehicle accuracy remains unverified.');
        }
    }
}
