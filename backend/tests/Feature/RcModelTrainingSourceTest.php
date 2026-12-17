<?php

use App\Models\RcAnnotationRevision;
use App\Models\RcCollectionContext;
use App\Models\RcCollectionSession;
use App\Models\RcModelVersion;
use App\Models\RcMountVersion;
use App\Models\RcNativeRecording;
use App\Models\RcObservationRevision;
use App\Models\RcProcessingRun;
use App\Models\User;
use App\Services\RcBaselineTrainingService;
use App\Services\RcFroudeTrainingService;
use App\Services\RcModelDatasetService;
use App\Services\RcModelTrainingService;
use App\Services\RcModelTrainingSourceService;
use App\Services\RcMotionProcessing;
use App\Services\RcPilotTrainingService;
use App\Support\RcNativeProtocol;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

uses(RefreshDatabase::class);
beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    Storage::fake('local');
    config(['telematics.calibration_profile' => 'rc_demo']);
    $this->actor = User::factory()->create(['is_active' => true]);
    $this->actor->assignRole('admin');
    $this->inventory = ['recording_ids' => [(string) Str::uuid(), (string) Str::uuid()], 'examples' => 353, 'reserved_ids' => [(string) Str::uuid()], 'reserved_sessions' => [(string) Str::uuid()]];
    $this->baseline = $this->mock(RcBaselineTrainingService::class);
    $this->baseline->shouldReceive('inventory')->andReturn($this->inventory);
});
function sourceModel(User $actor, array $selection, ?array $basis = null): RcModelVersion
{
    return RcModelVersion::create(['user_id' => $actor->id, 'name' => 'RC version one', 'state' => 'ready', 'selection' => $selection, 'training_basis' => $basis, 'recipe_sha256' => str_repeat('a', 64), 'dataset_sha256' => str_repeat('b', 64), 'model_sha256' => str_repeat('c', 64)]);
}
function sourceRecording(User $owner, ?string $sessionId = null, ?string $recordId = null): RcNativeRecording
{
    $sessionId ??= (string) Str::uuid();
    $mountId = (string) Str::uuid();
    RcCollectionSession::firstOrCreate(['id' => $sessionId], ['user_id' => $owner->id, 'device_profile_id' => (string) Str::uuid(), 'session_number' => 1, 'payload' => [], 'content_sha256' => str_repeat('a', 64)]);
    RcMountVersion::create(['id' => $mountId, 'session_id' => $sessionId, 'mount_number' => 1, 'payload' => [], 'content_sha256' => str_repeat('a', 64)]);
    $record = RcNativeRecording::create(['id' => $recordId ?? (string) Str::uuid(), 'user_id' => $owner->id, 'client_recording_id' => (string) Str::uuid(), 'name' => 'Synthetic trial', 'surface' => 'Tiles', 'state' => 'verified', 'capture_state' => 'stopped', 'manifest_path' => 'synthetic', 'manifest_sha256' => str_repeat('b', 64), 'expected_chunks' => 0, 'expected_bytes' => 0, 'duration_ms' => 10000, 'started_at' => now()]);
    RcCollectionContext::create(['recording_id' => $record->id, 'mount_id' => $mountId, 'preflight_id' => (string) Str::uuid(), 'capture_number' => 1, 'display_code' => 'S01-FSS-R001', 'payload' => ['session' => ['id' => $sessionId, 'preset_id' => 'mn82s_roof_v1']], 'content_sha256' => str_repeat('a', 64)]);
    RcAnnotationRevision::create(['recording_id' => $record->id, 'reviewer_id' => $owner->id, 'revision' => 1, 'state' => 'reviewed', 'manifest_sha256' => $record->manifest_sha256, 'fingerprint' => str_repeat('c', 64), 'intervals' => [['movement' => 'braking']], 'created_at' => now()]);
    RcObservationRevision::create(['id' => (string) Str::uuid(), 'recording_id' => $record->id, 'user_id' => $owner->id, 'revision' => 1, 'payload' => ['completed_as_planned' => true, 'flags' => []], 'content_sha256' => str_repeat('d', 64), 'created_at' => now()]);
    $reference = RcProcessingRun::create(['recording_id' => $record->id, 'version' => RcMotionProcessing::VERSION, 'cutoff_hz' => 5, 'fingerprint' => str_repeat('e', 64), 'payload_path' => 'synthetic', 'payload_sha256' => str_repeat('f', 64)]);
    RcProcessingRun::create(['recording_id' => $record->id, 'reference_run_id' => $reference->id, 'version' => RcMotionProcessing::REUSE_VERSION, 'cutoff_hz' => 5, 'fingerprint' => str_repeat('f', 64), 'payload_path' => 'synthetic', 'payload_sha256' => str_repeat('e', 64)]);

    return $record;
}
it('offers the original baseline by model name with counts and no private paths', function () {
    $this->actingAs($this->actor, 'web')->getJson('/admin/rc-research/model-versions/training-sources')->assertOk()->assertJsonPath('data.0.id', 'baseline')->assertJsonPath('data.0.available', true)->assertJsonPath('data.0.recording_count', 2)->assertJsonMissingPath('data.0.selection')->assertJsonMissingPath('data.0.path');
});
it('inherits a previous model snapshot and excludes included and reserved records from additions', function () {
    $owner = User::factory()->create(['is_active' => true]);
    $owner->assignRole('admin');
    $included = sourceRecording($owner);
    $new = sourceRecording($owner);
    $reserved = sourceRecording($owner, $this->inventory['reserved_sessions'][0], $this->inventory['reserved_ids'][0]);
    $model = sourceModel($this->actor, [['recording_id' => $included->id, 'session_id' => (string) Str::uuid()]], ['baseline_snapshot_sha256' => RcBaselineTrainingService::SNAPSHOT_SHA256, 'baseline_recording_count' => 2]);
    $this->actingAs($this->actor, 'web')->getJson('/admin/rc-research/model-versions/recordings?base_model_id='.$model->id)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $new->id);
    $resolved = app(RcModelTrainingSourceService::class)->resolve($this->actor, $model->id);
    expect($resolved['recording_count'])->toBe(3)->and($resolved['selection'])->toBe($model->selection);
});
it('freezes the base dataset and allows one additional shared recording', function () {
    $owner = User::factory()->create(['is_active' => true]);
    $owner->assignRole('admin');
    $new = sourceRecording($owner);
    $old = ['recording_id' => (string) Str::uuid(), 'session_id' => (string) Str::uuid(), 'annotation_id' => (string) Str::uuid(), 'annotation_fingerprint' => str_repeat('f', 64)];
    $model = sourceModel($this->actor, [$old], ['baseline_snapshot_sha256' => RcBaselineTrainingService::SNAPSHOT_SHA256, 'baseline_recording_count' => 2]);
    $service = Mockery::mock(RcModelTrainingService::class, [app(RcModelDatasetService::class), app(RcModelTrainingSourceService::class)])->makePartial();
    $service->shouldReceive('available')->andReturn(true);
    $this->app->instance(RcModelTrainingService::class, $service);
    $response = $this->actingAs($this->actor, 'web')->postJson('/admin/rc-research/model-versions', ['name' => 'Combined version', 'base_model_id' => $model->id, 'recording_ids' => [$new->id], 'approved' => true])->assertStatus(202)->assertJsonPath('data.recording_count', 4)->assertJsonPath('data.training_source.inherited_recording_count', 3)->assertJsonPath('data.training_source.additional_recording_count', 1);
    $child = RcModelVersion::findOrFail($response->json('data.id'));
    expect(collect($child->selection)->firstWhere('recording_id', $old['recording_id']))->toBe($old)->and($child->training_basis['baseline_snapshot_sha256'])->toBe(RcBaselineTrainingService::SNAPSHOT_SHA256);
    expect($model->fresh()->selection)->toBe([$old]);
});
it('rejects duplicate inherited recordings and reserved evaluation sessions before queueing', function () {
    $service = Mockery::mock(RcModelTrainingService::class, [app(RcModelDatasetService::class), app(RcModelTrainingSourceService::class)])->makePartial();
    $service->shouldReceive('available')->andReturn(true);
    $this->app->instance(RcModelTrainingService::class, $service);
    $this->actingAs($this->actor, 'web');
    $input = ['name' => 'Candidate', 'base_model_id' => 'baseline', 'approved' => true];
    $this->postJson('/admin/rc-research/model-versions', [...$input, 'recording_ids' => [$this->inventory['recording_ids'][0]]])->assertUnprocessable()->assertJsonValidationErrors('recording_ids');
    $reserved = sourceRecording($this->actor, $this->inventory['reserved_sessions'][0]);
    $this->postJson('/admin/rc-research/model-versions', [...$input, 'recording_ids' => [$reserved->id]])->assertUnprocessable()->assertJsonValidationErrors('recording_ids');
    $this->assertDatabaseCount('rc_model_versions', 0);
});
it('keeps another Admin model version private while sharing approved recording reads', function () {
    $other = User::factory()->create(['is_active' => true]);
    $other->assignRole('admin');
    $model = sourceModel($other, []);
    $this->actingAs($this->actor, 'web')->getJson('/admin/rc-research/model-versions/recordings?base_model_id='.$model->id)->assertNotFound();
});
it('does not silently substitute all old recordings when the baseline export is missing', function () {
    $this->app->forgetInstance(RcBaselineTrainingService::class);
    $baseline = Mockery::mock(RcBaselineTrainingService::class);
    $baseline->shouldReceive('inventory')->andThrow(new RuntimeException('private-path-fixture'));
    $this->app->instance(RcBaselineTrainingService::class, $baseline);
    $this->actingAs($this->actor, 'web')->getJson('/admin/rc-research/model-versions/training-sources')->assertOk()->assertJsonPath('data.0.available', false)->assertJsonMissing(['reason' => 'private-path-fixture']);
});
it('combines inherited baseline classes before enforcing total session and class coverage', function () {
    $rows = [];
    foreach (range(1, 3) as $group) {
        foreach (RcPilotTrainingService::CLASSES_V2 as $target) {
            $rows[] = ['id' => "$group-$target", 'group' => "session-$group", 'target' => $target];
        }
    }
    $service = app(RcModelDatasetService::class);
    $service->validateCoverage($rows);
    expect(fn () => $service->validateCoverage([...$rows, $rows[0]]))->toThrow(ValidationException::class);
});

it('retains an independent training set option and validates its minimum selection', function () {
    $this->actingAs($this->actor, 'web')->getJson('/admin/rc-research/model-versions/training-sources')->assertOk()->assertJsonPath('data.1.id', 'new')->assertJsonPath('data.1.recording_count', 0);
    $this->postJson('/admin/rc-research/model-versions', ['name' => 'Independent', 'base_model_id' => 'new', 'recording_ids' => [(string) Str::uuid()], 'approved' => true])->assertUnprocessable()->assertJsonValidationErrors('recording_ids');
});
it('does not treat an unknown inherited snapshot as a baseline-free model', function () {
    $model = sourceModel($this->actor, [], ['baseline_snapshot_sha256' => str_repeat('f', 64)]);
    $this->actingAs($this->actor, 'web')->getJson('/admin/rc-research/model-versions/recordings?base_model_id='.$model->id)->assertUnprocessable()->assertJsonValidationErrors('base_model_id');
});

it('keeps an experimental augmented model out of ordinary inherited RC training', function () {
    $model = sourceModel($this->actor, [], ['experiment' => ['vehicle_id' => 5, 'augmentation' => 'acceleration-scale-5pct-v1']]);
    expect(fn () => app(RcModelTrainingSourceService::class)->resolve($this->actor, $model->id))->toThrow(ValidationException::class);
    $this->actingAs($this->actor, 'web')->getJson('/admin/rc-research/model-versions/recordings?base_model_id='.$model->id)
        ->assertUnprocessable()->assertJsonValidationErrors('base_model_id');
});

it('rejects a reviewed motorcycle recording from the RC training corpus', function () {
    $record = sourceRecording($this->actor);
    $context = $record->collectionContext;
    $payload = $context->payload;
    $payload['session']['preset_id'] = RcNativeProtocol::MOTORCYCLE_PRESET;
    $context->update(['payload' => $payload]);
    expect(fn () => app(RcModelDatasetService::class)->freeze($this->actor, [$record->id], partial: true))
        ->toThrow(ValidationException::class);
});

it('freezes a separate x86 candidate from the baseline without additions or live scaling', function () {
    $vehicle = availableVehicle();
    $service = Mockery::mock(RcModelTrainingService::class, [app(RcModelDatasetService::class), app(RcModelTrainingSourceService::class)])->makePartial();
    $service->shouldReceive('available')->andReturn(true);
    $candidate = $service->request($this->actor, ['name' => 'Synthetic ×86 experiment', 'base_model_id' => 'baseline', 'recording_ids' => []], $vehicle->id, RcModelTrainingService::SCALE_EXPERIMENT);
    expect($candidate->selection)->toBe([])
        ->and($candidate->training_basis['baseline_snapshot_sha256'])->toBe(RcBaselineTrainingService::SNAPSHOT_SHA256)
        ->and($candidate->training_basis['experiment']['factor'])->toBe(86)
        ->and($candidate->training_basis['experiment']['live_scaling'])->toBeFalse()
        ->and($candidate->training_basis['experiment']['vehicle_id'])->toBe($vehicle->id);
    $this->baseline->shouldReceive('examples')->once()->with(true)->andReturn([['synthetic' => true]]);
    expect(app(RcModelTrainingSourceService::class)->examples($candidate->training_basis))->toBe([['synthetic' => true]]);
    expect(fn () => $service->request($this->actor, ['name' => 'Invalid', 'base_model_id' => 'new', 'recording_ids' => []], $vehicle->id, RcModelTrainingService::SCALE_EXPERIMENT))->toThrow(HttpException::class);
});

it('freezes separate Froude provenance and routes only its baseline examples through the transform', function () {
    $vehicle = availableVehicle();
    $service = Mockery::mock(RcModelTrainingService::class, [app(RcModelDatasetService::class), app(RcModelTrainingSourceService::class)])->makePartial();
    $service->shouldReceive('available')->andReturn(true);
    $candidate = $service->request($this->actor, ['name' => 'Synthetic Froude experiment', 'base_model_id' => 'baseline', 'recording_ids' => []], $vehicle->id, RcFroudeTrainingService::RECIPE);
    expect($candidate->selection)->toBe([])
        ->and($candidate->training_basis['baseline_snapshot_sha256'])->toBe(RcBaselineTrainingService::SNAPSHOT_SHA256)
        ->and($candidate->training_basis['experiment']['source_wheelbase_mm'])->toBe(213)
        ->and($candidate->training_basis['experiment']['target_wheelbase_mm'])->toBe(1312)
        ->and($candidate->training_basis['experiment']['live_scaling'])->toBeFalse()
        ->and($candidate->training_basis['experiment']['physical_similarity_verified'])->toBeFalse();
    $this->mock(RcFroudeTrainingService::class)->shouldReceive('examples')->once()->andReturn([['derived-synthetic' => true]]);
    expect(app(RcModelTrainingSourceService::class)->examples($candidate->training_basis))->toBe([['derived-synthetic' => true]]);
});
