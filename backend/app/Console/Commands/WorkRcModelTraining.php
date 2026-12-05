<?php

namespace App\Console\Commands;

use App\Models\RcModelVersion;
use App\Services\RcModelTrainingService;
use Illuminate\Console\Command;

class WorkRcModelTraining extends Command
{
    protected $signature = 'rc:models:work {--once : Process at most one queued model}';

    protected $description = 'Process queued RC model versions in the project Python environment';

    public function handle(RcModelTrainingService $training): int
    {
        if (! $training->available()) {
            $this->error('The project training environment is unavailable.');

            return self::FAILURE;
        }
        RcModelVersion::where('state', 'running')->where('started_at', '<', now()->subMinutes(10))->update(['state' => 'failed', 'error' => 'Training was interrupted. Start a new version.', 'finished_at' => now()]);
        do {
            $worked = $training->runNext();
            if (! $worked && ! $this->option('once')) {
                usleep(1000000);
            }
        } while (! $this->option('once'));

        return self::SUCCESS;
    }
}
