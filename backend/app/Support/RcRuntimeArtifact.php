<?php

namespace App\Support;

use App\Services\RcPilotTrainingService;
use RuntimeException;

class RcRuntimeArtifact
{
    public static function validate(array $forest, string $hash): void
    {
        $classes = RcPilotTrainingService::CLASSES_V2;
        sort($classes);
        $ok = ($forest['version'] ?? null) === 'rc-runtime-forest-v1' && ($forest['feature_count'] ?? null) === 35 && ($forest['model_sha256'] ?? null) === $hash
            && ($forest['classes'] ?? null) === $classes && is_array($forest['trees'] ?? null) && count($forest['trees']) === 300;
        if (! $ok) {
            throw new RuntimeException('Model contract differs.');
        }
        foreach ($forest['trees'] as $tree) {
            $n = count($tree['left'] ?? []);
            if ($n < 1 || $n > 127) {
                throw new RuntimeException('Model tree size differs.');
            }
            foreach (['left', 'right', 'feature', 'threshold', 'value'] as $key) {
                if (! is_array($tree[$key] ?? null) || ! array_is_list($tree[$key]) || count($tree[$key]) !== $n) {
                    throw new RuntimeException('Model node layout differs.');
                }
            }
            for ($i = 0; $i < $n; $i++) {
                $left = $tree['left'][$i];
                $right = $tree['right'][$i];
                $feature = $tree['feature'][$i];
                $threshold = $tree['threshold'][$i];
                $values = $tree['value'][$i];
                if (! is_int($left) || ! is_int($right) || ! is_int($feature) || ! is_numeric($threshold) || ! is_finite((float) $threshold)
                    || ! is_array($values) || ! array_is_list($values) || count($values) !== 7 || count(array_filter($values, fn ($v) => (is_int($v) || is_float($v)) && is_finite((float) $v) && $v >= 0)) !== 7 || array_sum($values) <= 0
                    || ($left === -1 ? $right !== -1 : ($left <= $i || $right <= $i || $left >= $n || $right >= $n || $feature < 0 || $feature >= 35))) {
                    throw new RuntimeException('Model node is invalid.');
                }
            }
        }
    }
}
