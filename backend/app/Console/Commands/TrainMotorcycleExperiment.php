<?php

namespace App\Console\Commands;

use App\Models\RcModelVersion;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\RcModelTrainingService;
use App\Services\RcResearchAccessService;
use App\Services\RcVehicleModelService;
use Illuminate\Console\Command;

class TrainMotorcycleExperiment extends Command
{
    protected $signature = 'rc:models:motorcycle-experiment {vehicle : Existing demo vehicle ID} {admin : Technical Admin ID}
        {--assign= : Assign an already trained experiment version instead of training}
        {--clear : Remove the assignment for future monitoring sessions}
        {--remove= : Remove one augmentation version and its assignment, preserving historical session artifacts}';

    protected $description = 'Train and bind an experimental RC augmentation model for a motorcycle using a demo booking vehicle';

    public function handle(RcModelTrainingService $training, RcVehicleModelService $vehicles): int
    {
        $actor = User::findOrFail($this->argument('admin'));
        $vehicle = Vehicle::findOrFail($this->argument('vehicle'));
        abort_unless($actor->is_active && $actor->hasRole('admin') && app(RcResearchAccessService::class)->enabled(), 403);
        abort_if(count(array_filter([$this->option('clear'), $this->option('assign'), $this->option('remove')])) > 1,
            422, 'Choose only one of assign, clear or remove.');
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
            'name' => 'Experimental motorcycle RC augmentation', 'base_model_id' => 'baseline', 'recording_ids' => [],
        ], $vehicle->id);
        if (! $this->option('assign')) {
            $training->runNext($model->id);
            $model->refresh();
        }
        if ($model->state !== 'ready') {
            $this->error($model->error ?? 'The candidate is not ready.');

            return self::FAILURE;
        }
        $vehicles->assign($actor, $vehicle, $model);
        $this->info('Experimental model '.$model->id.' assigned to vehicle '.$vehicle->id.'. Motorcycle accuracy remains unverified.');
        $validation = $model->metrics['validation'];
        $this->line('RC grouped validation accuracy: '.round($validation['accuracy'] * 100, 2).'%; unaugmented comparison: '.round($validation['unaugmented_comparison']['accuracy'] * 100, 2).'%.');

        return self::SUCCESS;
    }
}
