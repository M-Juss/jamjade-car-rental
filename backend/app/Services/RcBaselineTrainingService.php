<?php

namespace App\Services;

use RuntimeException;

class RcBaselineTrainingService
{
    public const SNAPSHOT = 'pilot-split-v3';

    public const SNAPSHOT_SHA256 = '7cc3b2efe0f3284af6bea681c879db0497890bdca92a69e112b6d5845dff7498';

    private ?array $inventory = null;

    public function __construct(private readonly RcPilotDatasetExportService $export, private readonly DriveMonitoringFeatureService $features) {}

    /** Safe library metadata; do not load original sensor samples or model weights. */
    // Reserved final evaluation of the frozen baseline (see docs/telematics-master-plan.md,
    // "Reserved evaluation of the 35-feature forest"). Bound to MODEL_SHA256; the model is immutable.
    // This is a held-out test, not the grouped cross-validation recorded for trained versions.
    public const FROZEN_EVALUATION = [
        'method' => 'reserved-final-evaluation',
        'accuracy' => 197 / 201,
        'macro_f1' => 0.9545,
        'examples' => 201,
        'recordings' => 76,
    ];

    public function modelSummary(): array
    {
        $recordingCount = null;
        try {
            $partitions = $this->export->frozenSelectionInventory(self::SNAPSHOT, self::SNAPSHOT_SHA256);
            $recordingCount = count(array_filter($partitions, fn ($entry) => $entry['partition'] === 'development'));
        } catch (\Throwable) {
            // Missing private training metadata does not hide the installed baseline.
        }

        return ['id' => 'baseline', 'name' => 'RC baseline', 'recording_count' => $recordingCount,
            'model_sha256' => RcDemoInferenceService::MODEL_SHA256, 'evaluation' => self::FROZEN_EVALUATION];
    }

    public function inventory(): array
    {
        if ($this->inventory !== null) {
            return $this->inventory;
        }
        $partitions = $this->export->frozenSelectionInventory(self::SNAPSHOT, self::SNAPSHOT_SHA256);
        $ids = [];
        $count = 0;
        foreach ($this->export->streamFrozenDevelopment(self::SNAPSHOT, self::SNAPSHOT_SHA256) as $row) {
            if (! in_array($row['target'], RcPilotTrainingService::CLASSES_V2, true)) {
                throw new RuntimeException('Baseline class differs.');
            }
            $ids[$row['recording_id']] = true;
            $count++;
        }
        if ($count !== 353) {
            throw new RuntimeException('Baseline training inventory differs.');
        }
        $reserved = array_values(array_filter($partitions, fn ($entry) => $entry['partition'] === 'final_evaluation'));

        return $this->inventory = ['recording_ids' => array_keys($ids), 'examples' => $count,
            'reserved_ids' => array_column($reserved, 'recording_id'), 'reserved_sessions' => array_values(array_unique(array_column($reserved, 'session_id')))];
    }

    public function examples(): array
    {
        $this->inventory();
        $rows = [];
        foreach ($this->export->streamFrozenDevelopment(self::SNAPSHOT, self::SNAPSHOT_SHA256) as $row) {
            $rows[] = ['id' => $row['interval_id'], 'group' => $row['session_id'], 'target' => $row['target'], 'features' => $this->features->extract($row['samples'])];
        }

        return $rows;
    }
}
