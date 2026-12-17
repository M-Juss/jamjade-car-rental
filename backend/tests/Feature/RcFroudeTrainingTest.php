<?php

use App\Services\DriveMonitoringFeatureService;
use App\Services\RcBaselineTrainingService;
use App\Services\RcFroudeTrainingService;
use App\Services\RcPilotDatasetExportService;

it('stretches prepared time at a fixed 20 ms grid and scales gyro without multiplying acceleration', function () {
    $samples = array_map(fn ($i) => [1000 + $i * 20, 3.0, -2.0, .5, .2, -.3, 1.2], range(0, 49));
    $before = $samples;
    $service = app(RcFroudeTrainingService::class);
    $definition = $service::definition();
    $derived = $service->transform($samples);
    expect(count($derived))->toBe((int) floor(49 * sqrt(1312 / 213)) + 1)
        ->and($derived[0][0])->toBe(0)->and($derived[1][0])->toBe(20)
        ->and(end($derived)[0])->toBeLessThanOrEqual(980 * $definition['time_factor'])
        ->and($samples)->toBe($before);
    foreach ($derived as $row) {
        expect($row[1])->toBe(3.0)->and($row[2])->toBe(-2.0)->and($row[3])->toBe(.5)
            ->and(abs($row[6] - 1.2 / sqrt(1312 / 213)))->toBeLessThan(1e-12);
    }
    $features = app(DriveMonitoringFeatureService::class)->extract($derived);
    expect(count($features))->toBe(35)->and($features[0])->toBe(3.0)
        ->and(abs($features[25] - 1.2 / sqrt(1312 / 213)))->toBeLessThan(1e-12);
});

it('interpolates within observed support and recomputes duration rather than scaling every feature', function () {
    $samples = array_map(fn ($i) => [$i * 20, $i * .02, 0, 0, 0, 0, $i < 30 ? 1 : -1], range(0, 59));
    $service = app(RcFroudeTrainingService::class);
    $derived = $service->transform($samples);
    $time = sqrt(1312 / 213);
    foreach ($derived as $row) {
        expect(abs($row[1] - $row[0] / 1000 / $time))->toBeLessThan(1e-12);
    }
    $features = app(DriveMonitoringFeatureService::class);
    $old = $features->extract($samples);
    $new = $features->extract($derived);
    expect($new[30])->toBe($old[30])->and($new[33])->toBeGreaterThan($old[33] * 2.3)
        ->and(abs($new[31] - $old[31]))->toBeLessThan(.04);
});

it('rejects gaps nonfinite readings extrapolation and oversized transformed intervals', function () {
    $service = app(RcFroudeTrainingService::class);
    expect(fn () => $service->transform([]))->toThrow(RuntimeException::class);
    expect(fn () => $service->transform([[0, 0, 0, 0, 0, 0, 0], [40, 0, 0, 0, 0, 0, 0]]))->toThrow(RuntimeException::class);
    expect(fn () => $service->transform([[0, 0, 0, 0, 0, 0, 0], [20, INF, 0, 0, 0, 0, 0]]))->toThrow(RuntimeException::class);
    expect(fn () => $service->transform(array_map(fn ($i) => [$i * 20, 0, 0, 0, 0, 0, 0], range(0, 1500))))->toThrow(RuntimeException::class);
});

it('derives examples exclusively from the checksum-bound development corpus retaining identities and labels', function () {
    $baseline = Mockery::mock(RcBaselineTrainingService::class);
    $baseline->shouldReceive('inventory')->once()->andReturn([]);
    $samples = array_map(fn ($i) => [$i * 20, .1, .2, .3, .4, .5, .6], range(0, 19));
    $export = Mockery::mock(RcPilotDatasetExportService::class);
    $export->shouldReceive('streamFrozenDevelopment')->once()->with(RcBaselineTrainingService::SNAPSHOT, RcBaselineTrainingService::SNAPSHOT_SHA256)->andReturnUsing(function () use ($samples) {
        yield ['interval_id' => 'synthetic-interval', 'session_id' => 'synthetic-session', 'target' => 'normal_motion', 'samples' => $samples];
    });
    $features = app(DriveMonitoringFeatureService::class);
    $service = new RcFroudeTrainingService($baseline, $export, $features);
    $rows = $service->examples();
    expect(count($rows))->toBe(1)->and($rows[0]['id'])->toBe('synthetic-interval')
        ->and($rows[0]['group'])->toBe('synthetic-session')->and($rows[0]['target'])->toBe('normal_motion')
        ->and($rows[0]['features'])->toBe($features->extract($samples))
        ->and($rows[0]['scaled_features'])->toBe($features->extract($service->transform($samples)));
});
