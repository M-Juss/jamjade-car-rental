<?php

namespace App\Services;

use Throwable;

class RcDemoInferenceService
{
    public const MODEL_SHA256 = '4812bc8090d396b414db06ed9e6373b078ba610d43e4adf5e7fbf54133c14d18';

    public function predict(array $input, ?string $modelHash = null): array
    {
        abort_unless(app()->isLocal() || (config('telematics.hosted_rc_demo') && app(RcResearchAccessService::class)->enabled()), 503, 'RC demo inference is unavailable.');
        try {
            return app(RcRuntimeForestService::class)->predict($input, $modelHash ?? self::MODEL_SHA256);
        } catch (Throwable) {
            abort(503, 'Drive Monitoring classification is unavailable. Check the private model and retry.');
        }
    }
}
