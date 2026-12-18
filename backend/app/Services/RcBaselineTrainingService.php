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
            'model_sha256' => RcDemoInferenceService::MODEL_SHA256];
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

    public function examples(bool $includeScaled = false): array
    {
        $this->inventory();
        $rows = [];
        foreach ($this->export->streamFrozenDevelopment(self::SNAPSHOT, self::SNAPSHOT_SHA256) as $row) {
            $example = ['id' => $row['interval_id'], 'group' => $row['session_id'], 'target' => $row['target'], 'features' => $this->features->extract($row['samples'])];
            if ($includeScaled) {
                // Derived prepared signals only: never rewrite originals or scale time.
                $samples = array_map(function ($sample) {
                    foreach (range(1, 6) as $axis) {
                        $sample[$axis] *= 86;
                    }

                    return $sample;
                }, $row['samples']);
                $example['scaled_features'] = $this->features->extract($samples);
            }
            $rows[] = $example;
        }

        return $rows;
    }
}
