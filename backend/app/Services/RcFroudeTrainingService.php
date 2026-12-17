<?php

namespace App\Services;

use RuntimeException;

/** Synthetic prepared-signal experiment; no claim of motorcycle dynamic similarity. */
class RcFroudeTrainingService
{
    public const RECIPE = 'giorno-wheelbase-froude-v1';

    public function __construct(private readonly RcBaselineTrainingService $baseline, private readonly RcPilotDatasetExportService $export, private readonly DriveMonitoringFeatureService $features) {}

    public static function definition(): array
    {
        $length = 1312 / 213;
        $time = sqrt($length);

        return ['target' => 'Honda Giorno+ 125', 'characteristic_length' => 'wheelbase',
            'source_wheelbase_mm' => 213, 'target_wheelbase_mm' => 1312,
            'length_ratio' => $length, 'time_factor' => $time, 'acceleration_factor' => 1,
            'gyroscope_factor' => 1 / $time, 'grid_ms' => 20,
            'resampling' => 'linear interpolation within observed sample support; no extrapolation',
            'live_scaling' => false, 'physical_similarity_verified' => false];
    }

    public function transform(array $samples): array
    {
        $count = count($samples);
        if (! array_is_list($samples) || $count < 2 || $count > 1501) {
            throw new RuntimeException('Unsupported Froude source sample count.');
        }
        $last = null;
        foreach ($samples as $sample) {
            if (! is_array($sample) || ! array_is_list($sample) || count($sample) !== 7) {
                throw new RuntimeException('Froude source layout differs.');
            }
            foreach ($sample as $value) {
                if ((! is_int($value) && ! is_float($value)) || ! is_finite((float) $value)) {
                    throw new RuntimeException('Froude source contains invalid values.');
                }
            }
            if ($last !== null && $sample[0] - $last !== 20 && $sample[0] - $last !== 20.0) {
                throw new RuntimeException('Froude source must use a complete 20 ms grid.');
            }
            $last = $sample[0];
        }
        $definition = self::definition();
        $time = $definition['time_factor'];
        // Local elapsed time removes arbitrary recording offsets. Stop at observed support.
        $outputCount = (int) floor(($count - 1) * $time) + 1;
        if ($outputCount > 1501) {
            throw new RuntimeException('Froude interval exceeds the existing feature limit.');
        }
        $result = [];
        for ($i = 0; $i < $outputCount; $i++) {
            $position = $i / $time;
            $left = (int) floor($position);
            $right = min($left + 1, $count - 1);
            $fraction = $position - $left;
            $row = [$i * 20];
            foreach (range(1, 6) as $axis) {
                $value = $samples[$left][$axis] + $fraction * ($samples[$right][$axis] - $samples[$left][$axis]);
                $row[] = $axis <= 3 ? $value : $value * $definition['gyroscope_factor'];
            }
            $result[] = $row;
        }

        return $result;
    }

    public function examples(): array
    {
        $this->baseline->inventory();
        $result = [];
        foreach ($this->export->streamFrozenDevelopment(RcBaselineTrainingService::SNAPSHOT, RcBaselineTrainingService::SNAPSHOT_SHA256) as $row) {
            $result[] = ['id' => $row['interval_id'], 'group' => $row['session_id'], 'target' => $row['target'],
                'features' => $this->features->extract($row['samples']),
                'scaled_features' => $this->features->extract($this->transform($row['samples']))];
        }

        return $result;
    }
}
