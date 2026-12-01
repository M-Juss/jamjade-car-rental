<?php

namespace App\Support;

final class DrivingGradeRemarks
{
    public const BANDS = [
        'great' => ['label' => 'Great', 'minimum' => 90.0, 'maximum' => 100.0],
        'good' => ['label' => 'Good', 'minimum' => 75.0, 'maximum' => 89.9],
        'average' => ['label' => 'Average', 'minimum' => 60.0, 'maximum' => 74.9],
        'poor' => ['label' => 'Poor', 'minimum' => 0.0, 'maximum' => 59.9],
    ];

    public static function rounded(int|float|null $score): ?float
    {
        return $score === null ? null : round($score, 1, PHP_ROUND_HALF_UP);
    }

    public static function forScore(int|float|null $score): ?string
    {
        $rounded = self::rounded($score);
        if ($rounded === null) {
            return null;
        }
        foreach (self::BANDS as $key => $band) {
            if ($rounded >= $band['minimum'] && $rounded <= $band['maximum']) {
                return $key;
            }
        }

        return null;
    }

    /** Presentation fields are calculated on reads; saved scoring snapshots stay immutable. */
    public static function present(array $grade): array
    {
        $score = ($grade['status'] ?? null) === 'pending' ? null : ($grade['score'] ?? null);

        return [...$grade, 'display_score' => self::rounded($score), 'remarks' => self::forScore($score),
            'remark_bands' => collect(self::BANDS)->map(fn ($band, $key) => ['key' => $key, ...$band])->values()->all()];
    }
}
