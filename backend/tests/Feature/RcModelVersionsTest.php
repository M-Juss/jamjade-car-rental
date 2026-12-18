<?php

use App\Models\Booking;
use App\Models\RcAnnotationRevision;
use App\Models\RcCollectionContext;
use App\Models\RcCollectionSession;
use App\Models\RcModelVersion;
use App\Models\RcMountVersion;
use App\Models\RcNativeRecording;
use App\Models\RcObservationRevision;
use App\Models\RcProcessingRun;
use App\Models\User;
use App\Models\VehicleConfigurationOption;
use App\Services\DriveMonitoringFeatureService;
use App\Services\RcBaselineTrainingService;
use App\Services\RcDemoInferenceService;
use App\Services\RcFroudeTrainingService;
use App\Services\RcModelDatasetService;
use App\Services\RcModelRegistry;
use App\Services\RcModelTrainingService;
use App\Services\RcModelTrainingSourceService;
use App\Services\RcMotionProcessing;
use App\Services\RcPilotDatasetExportService;
use App\Services\RcPilotTrainingService;
use App\Services\RcRuntimeForestService;
use App\Services\RcVehicleModelService;
use App\Support\RcRuntimeArtifact;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

uses(RefreshDatabase::class);

it('binds an experimental candidate only to its intended vehicle and protects the global model', function ($recipe) {
    $vehicle = availableVehicle();
    $other = availableVehicle();
    $model = modelVersionFixture($this->admin);
    $model->update(['training_basis' => ['experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => $recipe]]]);
    $service = app(RcVehicleModelService::class);
    $service->assign($this->admin, $vehicle, $model);
    $booking = new Booking(['vehicle_id' => $vehicle->id]);
    expect($service->modelHash($booking, true))->toBe($model->model_sha256)
        ->and($service->modelHash(new Booking(['vehicle_id' => $other->id]), true))->toBe(RcDemoInferenceService::MODEL_SHA256)
        ->and($service->modelHash(new Booking(['vehicle_id' => $other->id]), false))->toBe(RcDemoInferenceService::MODEL_SHA256);
    expect(fn () => $service->modelHash($booking, false))->toThrow(HttpException::class);
    expect(fn () => $service->assign($this->admin, $other, $model))->toThrow(HttpException::class);
    $this->actingAs($this->admin, 'web')->postJson('/admin/rc-research/model-versions/activate', ['version_id' => $model->id, 'base_revision' => 0, 'reviewed' => true])->assertUnprocessable();
    expect(app(RcModelRegistry::class)->state()['version_id'])->toBeNull();
    $service->assign($this->admin, $vehicle, null);
    expect($service->modelHash($booking, true))->toBe(RcDemoInferenceService::MODEL_SHA256);
})->with(['acceleration-scale-5pct-v1', RcModelTrainingService::SCALE_EXPERIMENT, RcFroudeTrainingService::RECIPE]);

it('rejects foreign assignments and fails closed for corrupted assigned artifacts', function () {
    $vehicle = availableVehicle();
    $model = modelVersionFixture($this->admin);
    $model->update(['training_basis' => ['experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => 'acceleration-scale-5pct-v1']]]);
    $service = app(RcVehicleModelService::class);
    $other = User::factory()->create(['is_active' => true]);
    $other->assignRole('admin');
    expect(fn () => $service->assign($other, $vehicle, $model))->toThrow(ModelNotFoundException::class);
    $service->assign($this->admin, $vehicle, $model);
    Storage::disk('local')->put($model->artifact_path, Crypt::encryptString('{}'));
    expect(fn () => $service->modelHash(new Booking(['vehicle_id' => $vehicle->id]), true))->toThrow(HttpException::class);
});

it('matches feature scaling to recomputation from scaled processed acceleration samples', function () {
    $samples = [];
    foreach (range(0, 49) as $i) {
        $samples[] = [$i * 20, sin($i), cos($i), $i * -.01, .1, -.2, sin($i / 5)];
    }
    $service = app(DriveMonitoringFeatureService::class);
    $original = $service->extract($samples);
    foreach ([.95, 1.05] as $factor) {
        $scaled = $service->extract(array_map(function ($row) use ($factor) {
            foreach ([1, 2, 3] as $axis) {
                $row[$axis] *= $factor;
            }

            return $row;
        }, $samples));
        foreach ($scaled as $index => $value) {
            expect(abs($value - $original[$index] * ($index < 15 ? $factor : 1)))->toBeLessThan(1e-12);
        }
    }
});

function modelVersionFixture(User $owner, string $state = 'ready'): RcModelVersion
{
    $hash = hash('sha256', (string) Str::uuid());
    $classes = RcPilotTrainingService::CLASSES_V2;
    sort($classes);
    $tree = ['left' => [-1], 'right' => [-1], 'feature' => [-2], 'threshold' => [-2.0], 'value' => [[1, 1, 1, 1, 1, 1, 1]]];
    $forest = ['version' => 'rc-runtime-forest-v1', 'model_sha256' => $hash, 'feature_count' => 35, 'classes' => $classes, 'trees' => array_fill(0, 300, $tree)];
    $id = (string) Str::uuid();
    $path = "rc-models/$id/forest.json.encrypted";
    $json = json_encode($forest, JSON_THROW_ON_ERROR);
    Storage::disk('local')->put($path, Crypt::encryptString($json));

    return RcModelVersion::create(['id' => $id, 'user_id' => $owner->id, 'name' => 'Synthetic RC candidate', 'state' => $state, 'selection' => [['recording_id' => (string) Str::uuid()]],
        'recipe_sha256' => app(RcModelTrainingService::class)->recipeHash(), 'dataset_sha256' => str_repeat('b', 64), 'model_sha256' => $hash, 'runtime_sha256' => hash('sha256', $json), 'artifact_path' => $path,
        'metrics' => ['examples' => 21, 'feature_count' => 35, 'classes' => $classes, 'validation' => ['group_count' => 3, 'folds' => 3, 'accuracy' => 0.9, 'macro_f1_fixed_seven_classes' => 0.9, 'per_class' => []]]]);
}
beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    config(['telematics.calibration_profile' => 'rc_demo']);
    Storage::fake('local');
    $this->admin = User::factory()->create(['is_active' => true]);
    $this->admin->assignRole('admin');
});
it('keeps baseline as default and exposes no selection or artifact paths', function () {
    modelVersionFixture($this->admin);
    $this->actingAs($this->admin, 'web')->getJson('/admin/rc-research/model-versions')->assertOk()->assertJsonPath('data.active.model_sha256', RcDemoInferenceService::MODEL_SHA256)
        ->assertJsonMissingPath('data.versions.0.selection')->assertJsonMissingPath('data.versions.0.artifact_path');
});
it('activates verified owned versions with revision checks and restores baseline', function () {
    $model = modelVersionFixture($this->admin);
    $this->actingAs($this->admin, 'web');
    $url = '/admin/rc-research/model-versions/activate';
    $this->postJson($url, ['version_id' => $model->id, 'base_revision' => 0, 'reviewed' => true])->assertOk()->assertJsonPath('data.model_sha256', $model->model_sha256);
    $this->postJson($url, ['version_id' => $model->id, 'base_revision' => 0, 'reviewed' => true])->assertConflict();
    expect(app(RcRuntimeForestService::class)->predict(['version' => 'rc-demo-inference-v1', 'windows' => [['id' => 'synthetic', 'features' => array_fill(0, 35, 0)]]], $model->model_sha256)['model_sha256'])->toBe($model->model_sha256);
    $this->mock(RcRuntimeForestService::class)->shouldReceive('probabilities')->once()->andReturn([[1, 0, 0, 0, 0, 0, 0]]);
    $this->postJson($url, ['version_id' => null, 'base_revision' => 1, 'reviewed' => true])->assertOk()->assertJsonPath('data.model_sha256', RcDemoInferenceService::MODEL_SHA256);
});
it('cannot activate another account model, unfinished models, or corrupt files', function () {
    $other = User::factory()->create(['is_active' => true]);
    $other->assignRole('admin');
    $foreign = modelVersionFixture($other);
    $queued = modelVersionFixture($this->admin, 'queued');
    $this->actingAs($this->admin, 'web');
    $url = '/admin/rc-research/model-versions/activate';
    foreach ([$foreign, $queued] as $m) {
        $this->postJson($url, ['version_id' => $m->id, 'base_revision' => 0, 'reviewed' => true])->assertNotFound();
    }
    $model = modelVersionFixture($this->admin);
    Storage::disk('local')->put($model->artifact_path, Crypt::encryptString('{}'));
    $this->postJson($url, ['version_id' => $model->id, 'base_revision' => 0, 'reviewed' => true])->assertStatus(503);
    expect(app(RcModelRegistry::class)->state()['revision'])->toBe(0);
});
it('keeps versions account bound and restricts model writes to technical Admin', function (string $role) {
    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($role);
    $this->actingAs($user, 'web')->getJson('/admin/rc-research/model-versions')->assertForbidden();
    $this->postJson('/admin/rc-research/model-versions', ['name' => 'Candidate', 'recording_ids' => [], 'approved' => true])->assertForbidden();
})->with(['owner', 'staff', 'customer', 'driver']);
it('requires training confirmation and reviewed source ids before queueing', function () {
    $this->actingAs($this->admin, 'web')->postJson('/admin/rc-research/model-versions', ['name' => 'Candidate', 'recording_ids' => [], 'approved' => false])
        ->assertUnprocessable()->assertJsonValidationErrors(['recording_ids', 'approved']);
    $this->assertDatabaseCount('rc_model_versions', 0);
});
it('rejects cyclic or incompatible forest artifacts', function () {
    $model = modelVersionFixture($this->admin);
    $f = app(RcModelRegistry::class)->artifact($model->model_sha256);
    $f['trees'][0]['left'][0] = 0;
    $f['trees'][0]['right'][0] = 0;
    expect(fn () => RcRuntimeArtifact::validate($f, $model->model_sha256))->toThrow(RuntimeException::class);
});
it('maps only reviewed observed or operator-reported intervals into RC targets', function () {
    $service = app(RcModelDatasetService::class);
    $label = ['certainty' => 'reviewed', 'source' => 'observed', 'direction' => 'forward', 'movement' => 'acceleration', 'severity' => 'harsh'];
    expect($service->target($label))->toBe('harsh_acceleration')->and($service->target([...$label, 'source' => 'signal_review']))->toBeNull()
        ->and($service->target([...$label, 'movement' => 'swerving', 'severity' => 'normal']))->toBe('normal_swerve');
});

it('freezes an approved selection, processes one job and does not automatically activate it', function () {
    $ids = [(string) Str::uuid(), (string) Str::uuid(), (string) Str::uuid()];
    $selection = array_map(fn ($id) => ['recording_id' => $id, 'session_id' => $id], $ids);
    $examples = array_map(fn ($id) => ['id' => $id, 'group' => $id, 'target' => 'normal_motion', 'features' => array_fill(0, 35, 0)], $ids);
    $datasets = $this->mock(RcModelDatasetService::class);
    $datasets->shouldReceive('freeze')->once()->andReturn($selection);
    $datasets->shouldReceive('examples')->once()->andReturn($examples);
    $datasets->shouldReceive('validateCoverage')->once();
    $sources = $this->mock(RcModelTrainingSourceService::class);
    $sources->shouldReceive('resolve')->once()->andReturn(['selection' => [], 'included_ids' => [], 'reserved_ids' => [], 'reserved_sessions' => [], 'basis' => ['model_id' => 'baseline', 'model_name' => 'Synthetic base', 'model_sha256' => str_repeat('a', 64), 'baseline_snapshot_sha256' => null, 'baseline_recording_count' => 0, 'inherited_recording_count' => 0]]);
    $sources->shouldReceive('guardReserved')->once();
    $sources->shouldReceive('examples')->once()->andReturn([]);
    $template = modelVersionFixture($this->admin);
    $forest = app(RcModelRegistry::class)->artifact($template->model_sha256);
    $service = Mockery::mock(RcModelTrainingService::class, [$datasets, $sources])->makePartial();
    $service->shouldReceive('available')->andReturn(true);
    $service->shouldReceive('train')->once()->andReturn(['forest' => $forest, 'validation' => [
        ...$template->metrics['validation'], 'method' => 'grouped-session-cross-validation-v1'],
        'parity' => array_map(fn ($row) => ['features' => $row['features'], 'probabilities' => array_fill(0, 7, 1 / 7)], $examples)]);
    $model = $service->request($this->admin, ['base_model_id' => 'baseline', 'name' => 'RC candidate', 'recording_ids' => $ids, 'approved' => true]);
    expect($model->state)->toBe('queued');
    expect(fn () => $service->request($this->admin, ['name' => 'Duplicate', 'recording_ids' => $ids, 'approved' => true]))->toThrow(HttpException::class);
    expect($service->runNext())->toBeTrue()->and($service->runNext())->toBeFalse()
        ->and($model->fresh()->state)->toBe('ready')->and($model->fresh()->metrics['examples'])->toBe(3)
        ->and(app(RcModelRegistry::class)->state()['version_id'])->toBeNull();
    expect(Storage::disk('local')->get($model->fresh()->artifact_path))->not->toContain('rc-runtime-forest-v1');
});
it('fails a changed training recipe without reading originals or replacing the active model', function () {
    $model = modelVersionFixture($this->admin, 'queued');
    $model->update(['recipe_sha256' => str_repeat('0', 64), 'artifact_path' => null, 'metrics' => null, 'model_sha256' => null]);
    $this->mock(RcModelDatasetService::class)->shouldNotReceive('examples');
    expect(app(RcModelTrainingService::class)->runNext())->toBeTrue()
        ->and($model->fresh()->state)->toBe('failed')->and($model->fresh()->artifact_path)->toBeNull()
        ->and(app(RcModelRegistry::class)->state()['version_id'])->toBeNull();
});
it('returns only active type labels to Admin research without exposing vehicles or customers', function () {
    VehicleConfigurationOption::where('section', 'vehicle_type')->where('name', 'Van')->update(['is_active' => false]);
    $this->withToken($this->admin->createToken('research', ['rc-research'])->plainTextToken)
        ->getJson('/api/mobile/rc-research/vehicle-types')->assertOk()->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.name', 'Sedan')->assertJsonMissingPath('data.0.vehicle_id');
});

it('shares reviewed sources between authorized Admins and rejects unrevised or deviated recordings', function () {
    $ids = [];
    foreach (range(1, 3) as $number) {
        $sessionId = (string) Str::uuid();
        $mountId = (string) Str::uuid();
        RcCollectionSession::create(['id' => $sessionId, 'user_id' => $this->admin->id, 'device_profile_id' => (string) Str::uuid(), 'session_number' => $number, 'payload' => [], 'content_sha256' => str_repeat('a', 64)]);
        RcMountVersion::create(['id' => $mountId, 'session_id' => $sessionId, 'mount_number' => 1, 'payload' => [], 'content_sha256' => str_repeat('a', 64)]);
        $record = RcNativeRecording::create(['user_id' => $this->admin->id, 'client_recording_id' => (string) Str::uuid(), 'name' => 'Synthetic trial', 'surface' => 'Tiles', 'state' => 'verified', 'capture_state' => 'stopped', 'manifest_path' => 'synthetic', 'manifest_sha256' => str_repeat('b', 64), 'expected_chunks' => 0, 'expected_bytes' => 0, 'duration_ms' => 10000, 'started_at' => now()]);
        RcCollectionContext::create(['recording_id' => $record->id, 'mount_id' => $mountId, 'preflight_id' => (string) Str::uuid(), 'capture_number' => 1, 'display_code' => 'S'.$number.'-FSS-R001', 'content_sha256' => str_repeat('a', 64), 'payload' => ['session' => ['id' => $sessionId, 'preset_id' => 'mn82s_roof_v1']]]);
        RcAnnotationRevision::create(['recording_id' => $record->id, 'reviewer_id' => $this->admin->id, 'revision' => 1, 'state' => 'reviewed', 'manifest_sha256' => $record->manifest_sha256, 'fingerprint' => str_repeat('c', 64), 'intervals' => [['movement' => 'braking']], 'created_at' => now()]);
        RcObservationRevision::create(['id' => (string) Str::uuid(), 'recording_id' => $record->id, 'user_id' => $this->admin->id, 'revision' => 1, 'content_sha256' => str_repeat('d', 64), 'payload' => ['completed_as_planned' => true, 'flags' => []], 'created_at' => now()]);
        $reference = RcProcessingRun::create(['recording_id' => $record->id, 'version' => RcMotionProcessing::VERSION, 'cutoff_hz' => 5, 'fingerprint' => str_repeat('e', 64), 'payload_path' => 'synthetic', 'payload_sha256' => str_repeat('f', 64)]);
        RcProcessingRun::create(['recording_id' => $record->id, 'version' => RcMotionProcessing::REUSE_VERSION, 'cutoff_hz' => 5, 'reference_run_id' => $reference->id, 'fingerprint' => str_repeat('f', 64), 'payload_path' => 'synthetic', 'payload_sha256' => str_repeat('e', 64)]);
        $ids[] = $record->id;
    }
    $service = app(RcModelDatasetService::class);
    $selection = $service->freeze($this->admin, $ids);
    expect(count($selection))->toBe(3)->and($selection[0]['manifest_sha256'])->toBe(str_repeat('b', 64));
    $foreign = User::factory()->create();
    expect(fn () => $service->freeze($foreign, $ids))->toThrow(HttpException::class);
    $foreign->assignRole('admin');
    expect($service->freeze($foreign, $ids))->toBe($selection);
    $annotation = RcAnnotationRevision::where('recording_id', $ids[0])->first();
    $annotation->replicate()->fill(['id' => (string) Str::uuid(), 'revision' => 2, 'state' => 'draft'])->save();
    expect(fn () => $service->freeze($this->admin, $ids))->toThrow(ValidationException::class);
    $annotation->where('recording_id', $ids[0])->where('revision', 2)->delete();
    $observation = RcObservationRevision::where('recording_id', $ids[0])->first();
    $observation->update(['payload' => ['completed_as_planned' => true, 'flags' => ['collision']]]);
    expect(fn () => $service->freeze($this->admin, $ids))->toThrow(ValidationException::class);
});

it('trains a synthetic 35-feature candidate whose exported probabilities match PHP', function () {
    $service = app(RcModelTrainingService::class);
    if (! $service->available()) {
        $this->markTestSkipped('The project Python environment is required.');
    }
    $examples = [];
    foreach (range(1, 3) as $group) {
        foreach (RcPilotTrainingService::CLASSES_V2 as $index => $class) {
            foreach ([0, 1] as $repeat) {
                $examples[] = ['id' => "$group-$index-$repeat", 'group' => "synthetic-$group", 'target' => $class,
                    'features' => array_map(fn ($feature) => $index * 5.0 + $feature * .1 + $repeat * .01 + $group * .001, range(0, 34))];
            }
        }
    }
    $result = $service->train($examples);
    RcRuntimeArtifact::validate($result['forest'], $result['forest']['model_sha256']);
    $predictions = app(RcRuntimeForestService::class)->probabilitiesWithForest(array_column($examples, 'features'), $result['forest']);
    foreach ($result['parity'] as $i => $check) {
        foreach ($check['probabilities'] as $j => $probability) {
            expect(abs($predictions[$i][$j] - $probability))->toBeLessThan(1e-10);
        }
    }
    expect($result['validation']['group_count'])->toBe(3)->and($result['validation']['folds'])->toBe(3);
});

it('trains with the inherited corpus and one addition instead of learning only from the addition', function () {
    $old = [];
    foreach (range(1, 3) as $group) {
        foreach (RcPilotTrainingService::CLASSES_V2 as $target) {
            $old[] = ['id' => "old-$group-$target", 'group' => "old-$group", 'target' => $target, 'features' => array_fill(0, 35, 0)];
        }
    }
    $new = [['id' => 'new-addition', 'group' => 'new-session', 'target' => 'normal_motion', 'features' => array_fill(0, 35, 0)]];
    $datasets = Mockery::mock(RcModelDatasetService::class)->makePartial();
    $datasets->shouldReceive('examples')->once()->andReturn($new);
    $sources = Mockery::mock(RcModelTrainingSourceService::class);
    $sources->shouldReceive('examples')->once()->andReturn($old);
    $template = modelVersionFixture($this->admin);
    $forest = app(RcModelRegistry::class)->artifact($template->model_sha256);
    $service = Mockery::mock(RcModelTrainingService::class, [$datasets, $sources])->makePartial();
    $service->shouldReceive('train')->once()->withArgs(fn ($rows) => count($rows) === 22 && $rows[0]['id'] === $old[0]['id'] && $rows[21]['id'] === 'new-addition')->andReturn([
        'forest' => $forest, 'validation' => ['method' => 'grouped-session-cross-validation-v1', 'group_count' => 4],
        'parity' => array_map(fn ($row) => ['features' => $row['features'], 'probabilities' => array_fill(0, 7, 1 / 7)], [...$old, ...$new])]);
    $job = RcModelVersion::create(['user_id' => $this->admin->id, 'name' => 'Combined synthetic candidate', 'state' => 'queued', 'selection' => [['recording_id' => (string) Str::uuid()]], 'training_basis' => ['baseline_snapshot_sha256' => RcBaselineTrainingService::SNAPSHOT_SHA256], 'recipe_sha256' => $service->recipeHash(), 'dataset_sha256' => str_repeat('d', 64)]);
    $service->runNext();
    expect($job->fresh()->state)->toBe('ready')->and($job->fresh()->metrics['examples'])->toBe(22)->and(app(RcModelRegistry::class)->state()['version_id'])->toBeNull();
});

it('removes only an owned augmentation experiment while preserving RC models and historical artifact access', function () {
    $vehicle = availableVehicle();
    $original = modelVersionFixture($this->admin);
    $experiment = modelVersionFixture($this->admin);
    $experiment->update(['training_basis' => ['experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => 'acceleration-scale-5pct-v1']]]);
    $service = app(RcVehicleModelService::class);
    $service->assign($this->admin, $vehicle, $experiment);
    $before = app(RcModelRegistry::class)->state();
    $files = Storage::disk('local')->allFiles('rc-models');

    $this->artisan('rc:models:motorcycle-experiment', ['vehicle' => $vehicle->id, 'admin' => $this->admin->id, '--remove' => $experiment->id])
        ->assertSuccessful();
    $this->assertSoftDeleted('rc_model_versions', ['id' => $experiment->id]);
    $this->assertDatabaseMissing('rc_vehicle_models', ['model_version_id' => $experiment->id]);
    expect(RcModelVersion::find($experiment->id))->toBeNull()
        ->and(RcModelVersion::find($original->id))->not->toBeNull()
        ->and(app(RcModelRegistry::class)->state())->toBe($before)
        ->and(app(RcModelRegistry::class)->artifact($experiment->model_sha256)['model_sha256'])->toBe($experiment->model_sha256)
        ->and(Storage::disk('local')->allFiles('rc-models'))->toBe($files)
        ->and($service->modelHash(new Booking(['vehicle_id' => $vehicle->id]), true))->toBe(RcDemoInferenceService::MODEL_SHA256);
    $this->actingAs($this->admin, 'web')->getJson('/admin/rc-research/model-versions')
        ->assertOk()->assertJsonCount(1, 'data.versions')->assertJsonPath('data.versions.0.id', $original->id);
    expect(fn () => $service->assign($this->admin, $vehicle, $experiment))->toThrow(ModelNotFoundException::class);
    $this->postJson('/admin/rc-research/model-versions/activate', ['version_id' => $experiment->id, 'base_revision' => 0, 'reviewed' => true])->assertNotFound();
    $service->removeExperiment($this->admin, $vehicle, $experiment->id);
    expect(app(RcModelRegistry::class)->state())->toBe($before);
});

it('refuses to remove ordinary RC versions or another admin’s experiment', function () {
    $vehicle = availableVehicle();
    $original = modelVersionFixture($this->admin);
    $service = app(RcVehicleModelService::class);
    expect(fn () => $service->removeExperiment($this->admin, $vehicle, $original->id))->toThrow(HttpException::class);
    $experiment = modelVersionFixture($this->admin);
    $experiment->update(['training_basis' => ['experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => 'acceleration-scale-5pct-v1']]]);
    $other = User::factory()->create(['is_active' => true]);
    $other->assignRole('admin');
    expect(fn () => $service->removeExperiment($other, $vehicle, $experiment->id))->toThrow(ModelNotFoundException::class)
        ->and(fn () => $service->removeExperiment($this->admin, availableVehicle(), $experiment->id))->toThrow(HttpException::class);
    expect(RcModelVersion::count())->toBe(2);
});

it('protects queued or running experiments from removal while a worker can still write them', function (string $state) {
    $vehicle = availableVehicle();
    $experiment = modelVersionFixture($this->admin, $state);
    $experiment->update(['training_basis' => ['experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => 'acceleration-scale-5pct-v1']]]);
    expect(fn () => app(RcVehicleModelService::class)->removeExperiment($this->admin, $vehicle, $experiment->id))->toThrow(HttpException::class);
    $this->assertNotSoftDeleted('rc_model_versions', ['id' => $experiment->id]);
})->with(['queued', 'running']);

it('recomputes scaled baseline features from copies while retaining time and original samples', function () {
    $samples = [];
    foreach (range(0, 49) as $i) {
        $samples[] = [$i * 20, sin($i), cos($i), $i * -.01, .1, -.2, sin($i / 5)];
    }
    $export = Mockery::mock(RcPilotDatasetExportService::class);
    $export->shouldReceive('frozenSelectionInventory')->once()->andReturn([]);
    $export->shouldReceive('streamFrozenDevelopment')->twice()->andReturnUsing(function () use ($samples) {
        foreach (range(1, 353) as $i) {
            yield ['interval_id' => (string) $i, 'recording_id' => 'r1', 'session_id' => 's1',
                'target' => RcPilotTrainingService::CLASSES_V2[0], 'samples' => $samples];
        }
    });
    $features = app(DriveMonitoringFeatureService::class);
    $service = new RcBaselineTrainingService($export, $features);
    $rows = $service->examples(true);
    expect(count($rows))->toBe(353)->and($rows[0]['features'])->toBe($features->extract($samples));
    foreach ($rows[0]['scaled_features'] as $i => $value) {
        $factor = $i < 30 || $i === 31 ? 86 : 1;
        expect(abs($value - $rows[0]['features'][$i] * $factor))->toBeLessThan(1e-10);
    }
    expect($samples[49][0])->toBe(980)->and($samples[49][4])->toBe(.1);
});

it('saves matching-scale evidence only for the separate owned experiment without replacing forests or assignments', function () {
    $vehicle = availableVehicle();
    $model = modelVersionFixture($this->admin);
    $metrics = $model->metrics;
    $comparison = ['accuracy' => .9, 'macro_f1_fixed_seven_classes' => .9, 'per_class' => []];
    $metrics['validation']['unaugmented_comparison'] = $comparison;
    $model->update(['selection' => [], 'metrics' => $metrics, 'training_basis' => [
        'baseline_snapshot_sha256' => RcBaselineTrainingService::SNAPSHOT_SHA256,
        'experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => RcModelTrainingService::SCALE_EXPERIMENT],
    ]]);
    $before = $model->getAttributes();
    $cipher = Storage::disk('local')->get($model->artifact_path);
    $this->mock(RcModelTrainingSourceService::class)->shouldReceive('examples')->once()->with($model->training_basis)->andReturn([['synthetic' => true]]);
    $trainer = $this->mock(RcModelTrainingService::class);
    $trainer->shouldReceive('train')->once()->with([['synthetic' => true]], RcModelTrainingService::SCALE_EXPERIMENT)->andReturn([
        'forest' => ['model_sha256' => $model->model_sha256], 'validation' => ['scaled_input_comparison' => $comparison],
    ]);
    $trainer->shouldReceive('recipeHash')->once()->andReturn(str_repeat('e', 64));
    $this->artisan('rc:models:scale-experiment', ['vehicle' => $vehicle->id, 'admin' => $this->admin->id, '--compare' => $model->id])->assertSuccessful();
    $after = $model->fresh();
    expect($after->metrics['validation']['scaled_input_comparison'])->toEqual($comparison)
        ->and($after->metrics['validation']['accuracy'])->toBe($metrics['validation']['accuracy'])
        ->and($after->model_sha256)->toBe($before['model_sha256'])
        ->and($after->runtime_sha256)->toBe($before['runtime_sha256'])
        ->and($after->training_basis)->toBe($model->training_basis)
        ->and(Storage::disk('local')->get($after->artifact_path))->toBe($cipher)
        ->and(DB::table('rc_vehicle_models')->count())->toBe(0)
        ->and(app(RcModelRegistry::class)->currentHash())->toBe(RcDemoInferenceService::MODEL_SHA256);
});

it('refuses recalculation for an ordinary RC version before reading or training data', function () {
    $vehicle = availableVehicle();
    $model = modelVersionFixture($this->admin);
    $this->mock(RcModelTrainingSourceService::class)->shouldNotReceive('examples');
    $this->mock(RcModelTrainingService::class)->shouldNotReceive('train');
    expect(fn () => Artisan::call('rc:models:scale-experiment', ['vehicle' => $vehicle->id, 'admin' => $this->admin->id, '--compare' => $model->id]))->toThrow(HttpException::class);
    expect($model->fresh()->metrics)->toBe($model->metrics);
});

it('replaces only the owned same-vehicle x86 experiment after a Froude candidate is ready', function () {
    $vehicle = availableVehicle();
    $otherVehicle = availableVehicle();
    $old = modelVersionFixture($this->admin);
    $old->update(['training_basis' => ['experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => RcModelTrainingService::SCALE_EXPERIMENT]]]);
    $unrelated = modelVersionFixture($this->admin);
    $unrelated->update(['training_basis' => ['experiment' => ['vehicle_id' => $otherVehicle->id, 'augmentation' => RcModelTrainingService::SCALE_EXPERIMENT]]]);
    app(RcVehicleModelService::class)->assign($this->admin, $vehicle, $old);
    $new = modelVersionFixture($this->admin);
    $metrics = $new->metrics;
    $metrics['validation']['unaugmented_comparison'] = $metrics['validation'];
    $metrics['validation']['scaled_input_comparison'] = $metrics['validation']['unaugmented_comparison'];
    $new->update(['metrics' => $metrics, 'training_basis' => ['experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => RcFroudeTrainingService::RECIPE]]]);
    $this->artisan('rc:models:froude-experiment', ['vehicle' => $vehicle->id, 'admin' => $this->admin->id, '--assign' => $new->id])->assertSuccessful();
    expect($old->fresh()->trashed())->toBeTrue()->and($unrelated->fresh()->trashed())->toBeFalse()
        ->and(app(RcVehicleModelService::class)->modelHash(new Booking(['vehicle_id' => $vehicle->id]), true))->toBe($new->model_sha256)
        ->and(app(RcModelRegistry::class)->artifact($old->model_sha256)['model_sha256'])->toBe($old->model_sha256)
        ->and(app(RcModelRegistry::class)->currentHash())->toBe(RcDemoInferenceService::MODEL_SHA256);
});

it('retains the x86 assignment if the Froude candidate is not ready', function () {
    $vehicle = availableVehicle();
    $old = modelVersionFixture($this->admin);
    $old->update(['training_basis' => ['experiment' => ['vehicle_id' => $vehicle->id, 'augmentation' => RcModelTrainingService::SCALE_EXPERIMENT]]]);
    app(RcVehicleModelService::class)->assign($this->admin, $vehicle, $old);
    $new = modelVersionFixture($this->admin, 'failed');
    $this->artisan('rc:models:froude-experiment', ['vehicle' => $vehicle->id, 'admin' => $this->admin->id, '--assign' => $new->id])->assertFailed();
    expect($old->fresh()->trashed())->toBeFalse()
        ->and(app(RcVehicleModelService::class)->modelHash(new Booking(['vehicle_id' => $vehicle->id]), true))->toBe($old->model_sha256);
});

it('lists the original baseline metadata while excluding experimental, removed and other Admin versions', function () {
    $ordinary = modelVersionFixture($this->admin);
    $experiment = modelVersionFixture($this->admin);
    $experiment->update(['training_basis' => ['experiment' => ['augmentation' => RcFroudeTrainingService::RECIPE, 'vehicle_id' => availableVehicle()->id]]]);
    $removed = modelVersionFixture($this->admin);
    $removed->delete();
    modelVersionFixture(User::factory()->create());

    $this->actingAs($this->admin, 'web')->getJson('/admin/rc-research/model-versions')->assertOk()
        ->assertJsonPath('data.active.version_id', null)
        ->assertJsonPath('data.baseline.id', 'baseline')
        ->assertJsonPath('data.baseline.model_sha256', RcDemoInferenceService::MODEL_SHA256)
        ->assertJsonPath('data.baseline.recording_count', null)
        ->assertJsonCount(1, 'data.versions')->assertJsonPath('data.versions.0.id', $ordinary->id);
});

it('counts only frozen development metadata for the baseline row without loading sensor examples', function () {
    $this->mock(RcPilotDatasetExportService::class, function ($mock) {
        $mock->shouldReceive('frozenSelectionInventory')->once()
            ->with(RcBaselineTrainingService::SNAPSHOT, RcBaselineTrainingService::SNAPSHOT_SHA256)
            ->andReturn([['partition' => 'development'], ['partition' => 'development'], ['partition' => 'final_evaluation']]);
        $mock->shouldNotReceive('streamFrozenDevelopment');
    });
    $this->actingAs($this->admin, 'web')->getJson('/admin/rc-research/model-versions')->assertOk()
        ->assertJsonPath('data.baseline.recording_count', 2)->assertJsonCount(0, 'data.versions');
});
