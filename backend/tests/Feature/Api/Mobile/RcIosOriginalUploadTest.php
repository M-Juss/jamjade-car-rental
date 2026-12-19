<?php

use App\Models\RcNativeRecording;
use App\Models\User;
use App\Services\RcCollectionService;
use App\Services\RcNativeResearchService;
use App\Support\RcNativeProtocol;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;

uses(RefreshDatabase::class);

function iosOriginalFixture(): array
{
    $payloads = $chunks = $channels = [];
    foreach (['accelerometer' => 'g', 'gyroscope' => 'rad/s', 'device_motion' => 'core_motion_composite', 'events' => 'journal'] as $channel => $unit) {
        $rows = [];
        for ($i = 0; $i < 4; $i++) {
            $rows[] = $channel === 'events' ? ['kind' => 'entered_background', 'elapsed_ns' => '20000000'] : [
                'sequence' => $i, 'sensor_timestamp_s' => 500000.25 + $i * 0.02, 'received_elapsed_ns' => (string) (10000000 + $i * 20000000),
                'values' => $channel === 'device_motion' ? [0, 0, -1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 1] : [0.1, 0, -1],
                'background' => true, 'segment' => 0, 'flags' => [],
            ];
        }
        $payloads[$channel] = implode("\n", array_map(fn ($row) => json_encode($row, JSON_THROW_ON_ERROR), $rows))."\n";
        $chunks[] = ['channel' => $channel, 'chunk_index' => 0, 'sealed' => true, 'event_count' => 4,
            'logical_bytes' => strlen($payloads[$channel]), 'sha256' => hash('sha256', $payloads[$channel])];
        if ($channel !== 'events') {
            $channels[$channel] = ['unit' => $unit, 'availability' => 'available', 'value_layout' => ['x', 'y', 'z']];
        }
    }
    $manifest = ['protocol_version' => 3, 'source' => 'ios_core_motion_v3', 'coordinate_frame' => 'core_motion_device',
        'recording_id' => (string) Str::uuid(), 'collection_session_id' => (string) Str::uuid(), 'state' => 'stopped',
        'integrity' => 'sealed', 'consent_version' => 3, 'sensor_origin_s' => 500000.25,
        'started_elapsed_ns' => '0', 'ended_elapsed_ns' => '80000000', 'collection_started_elapsed_ns' => '1234567890000',
        'duration_ms' => 80, 'started_at_utc' => now()->subSecond()->toISOString(),
        'context' => ['name' => 'Synthetic iOS reference', 'surface' => 'Tiles', 'slope' => 'level', 'recording_kind' => 'forward_reference',
            'mount_method' => 'Adjustable screw', 'consent' => true, 'gps_consent' => true],
        'channels' => $channels, 'chunks' => $chunks, 'chunk_inventory_sha256' => hash('sha256', RcNativeProtocol::canonical($chunks))];

    return [$manifest, $payloads];
}

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    config(['telematics.calibration_profile' => 'rc_demo']);
    Storage::fake('local');
    $this->admin = User::factory()->create(['is_active' => true]);
    $this->admin->assignRole('admin');
    $this->token = $this->admin->createToken('research', ['rc-research'], now()->addHour())->plainTextToken;
});

it('uploads exact Core Motion originals and journals with idempotent encrypted storage and correct source', function () {
    [$manifest, $payloads] = iosOriginalFixture();
    $json = json_encode($manifest, JSON_THROW_ON_ERROR);
    $url = '/api/mobile/rc-research/native-recordings';
    $id = $this->withToken($this->token)->postJson($url, ['manifest_json' => $json])->assertOk()
        ->assertJsonPath('data.protocol_version', 3)->assertJsonPath('data.source', 'ios_core_motion_v3')->json('data.id');
    $this->postJson($url, ['manifest_json' => $json])->assertOk()->assertJsonPath('data.id', $id);
    $this->postJson("$url/$id/finalize")->assertConflict();
    foreach ($payloads as $channel => $payload) {
        for ($attempt = 0; $attempt < 2; $attempt++) {
            $this->postJson("$url/$id/chunks", ['channel' => $channel, 'chunk_index' => 0, 'payload' => $payload])->assertOk();
        }
    }
    $this->postJson("$url/$id/finalize")->assertOk()->assertJsonPath('data.state', 'verified')
        ->assertJsonPath('data.summary.device_motion.event_count', 4);
    $record = RcNativeRecording::findOrFail($id);
    foreach ($record->chunks as $chunk) {
        expect(Crypt::decryptString(Storage::disk('local')->get($chunk->payload_path)))->toBe($payloads[$chunk->channel]);
    }
    $service = app(RcNativeResearchService::class);
    $original = $service->window($record, 'accelerometer', 0, 80)['events'][0];
    expect($original['sensor_timestamp_s'])->toBe(500000.25)->and($original['sensor_timestamp_ns'])->toBe('0')
        ->and($original['received_elapsed_ns'])->toBe('10000000')->and($original['values'])->toBe([0.1, 0, -1]);
    $canonical = $service->processingWindow($record, 'accelerometer', 0, 80)['events'][0];
    expect($canonical['values'][0])->toBe(0.980665)->and($canonical['values'][2])->toBe(9.80665);
    $this->withHeader('Authorization', '')->actingAs($this->admin, 'web')->getJson("/api/management/admin/rc-research/native-recordings/$id")->assertOk()->assertJsonPath('data.manifest.source', 'ios_core_motion_v3');
});

it('rejects mismatched source frames units and inventory hashes', function (string $field, mixed $value) {
    [$manifest] = iosOriginalFixture();
    data_set($manifest, $field, $value);
    $this->withToken($this->token)->postJson('/api/mobile/rc-research/native-recordings', ['manifest_json' => json_encode($manifest)])->assertUnprocessable();
})->with([
    ['source', 'android_sensor_manager_v2'], ['coordinate_frame', 'android_device_natural'],
    ['channels.accelerometer.unit', 'm/s²'], ['chunk_inventory_sha256', str_repeat('a', 64)],
    ['context.gps_consent', false], ['ended_elapsed_ns', '1'],
]);

it('rejects malformed iPhone originals even when the declared hash matches', function (string $kind) {
    [$manifest, $payloads] = iosOriginalFixture();
    $rows = array_map(fn ($line) => json_decode($line, true), explode("\n", trim($payloads['accelerometer'])));
    match ($kind) {
        'numeric_value_string' => $rows[1]['values'][0] = '0.1',
        'receipt_outside' => $rows[1]['received_elapsed_ns'] = '90000000',
        'bad_sequence' => $rows[1]['sequence'] = 0,
        'wrong_width' => $rows[1]['values'] = [1, 2],
        default => null,
    };
    $payload = $kind === 'invalid_json' ? "{bad json}\n" : implode("\n", array_map(fn ($row) => json_encode($row), $rows))."\n";
    $manifest['chunks'][0]['sha256'] = hash('sha256', $payload);
    $manifest['chunks'][0]['logical_bytes'] = strlen($payload);
    $manifest['chunk_inventory_sha256'] = hash('sha256', RcNativeProtocol::canonical($manifest['chunks']));
    $id = $this->withToken($this->token)->postJson('/api/mobile/rc-research/native-recordings', ['manifest_json' => json_encode($manifest)])->assertOk()->json('data.id');
    $this->postJson("/api/mobile/rc-research/native-recordings/$id/chunks", ['channel' => 'accelerometer', 'chunk_index' => 0, 'payload' => $payload])->assertUnprocessable();
    $this->assertDatabaseCount('rc_native_recording_chunks', 0);
})->with(['numeric_value_string', 'receipt_outside', 'bad_sequence', 'wrong_width', 'invalid_json']);

it('keeps iPhone originals owner bound during upload', function () {
    [$manifest, $payloads] = iosOriginalFixture();
    $url = '/api/mobile/rc-research/native-recordings';
    $id = $this->withToken($this->token)->postJson($url, ['manifest_json' => json_encode($manifest)])->assertOk()->json('data.id');
    $other = User::factory()->create(['is_active' => true]);
    $other->assignRole('admin');
    $token = $other->createToken('research', ['rc-research'], now()->addHour())->plainTextToken;
    $this->app['auth']->forgetGuards();
    $this->withToken($token)->postJson("$url/$id/chunks", ['channel' => 'accelerometer', 'chunk_index' => 0, 'payload' => $payloads['accelerometer']])->assertNotFound();
    $this->postJson("$url/$id/finalize")->assertNotFound();
});

it('shows canonical previews with gap markers but refuses processing across an interruption', function () {
    [$manifest, $payloads] = iosOriginalFixture();
    $rows = array_map(fn ($line) => json_decode($line, true), explode("\n", trim($payloads['device_motion'])));
    $rows[2]['segment'] = $rows[3]['segment'] = 1;
    $rows[2]['flags'] = ['receipt_gap'];
    $payloads['device_motion'] = implode("\n", array_map(fn ($row) => json_encode($row), $rows))."\n";
    $manifest['chunks'][2]['sha256'] = hash('sha256', $payloads['device_motion']);
    $manifest['chunks'][2]['logical_bytes'] = strlen($payloads['device_motion']);
    $manifest['chunk_inventory_sha256'] = hash('sha256', RcNativeProtocol::canonical($manifest['chunks']));
    $url = '/api/mobile/rc-research/native-recordings';
    $id = $this->withToken($this->token)->postJson($url, ['manifest_json' => json_encode($manifest)])->assertOk()->json('data.id');
    foreach ($payloads as $channel => $payload) {
        $this->postJson("$url/$id/chunks", ['channel' => $channel, 'chunk_index' => 0, 'payload' => $payload])->assertOk();
    }
    $this->postJson("$url/$id/finalize")->assertOk();
    $this->withHeader('Authorization', '')->actingAs($this->admin, 'web')
        ->getJson("/api/management/admin/rc-research/native-recordings/$id/window?channel=accelerometer&start_ms=0&end_ms=80&signal_space=canonical")
        ->assertOk()->assertJsonPath('data.unit', 'm/s²')->assertJsonPath('data.events.2.flags.0', 'receipt_gap');
    expect(fn () => app(RcNativeResearchService::class)->processingWindow(RcNativeRecording::findOrFail($id), 'accelerometer', 0, 80))
        ->toThrow(HttpException::class);
});

it('syncs iPhone collection and observations using the preflight clock separately from source-relative sensor time', function (string $preset) {
    $motorcycle = $preset === RcNativeProtocol::MOTORCYCLE_PRESET;
    $catalog = $motorcycle ? RcNativeProtocol::MOTORCYCLE_CATALOG : 'rc-exercises-v6';
    [$manifest, $payloads] = iosOriginalFixture();
    $sid = (string) Str::uuid();
    $mid = (string) Str::uuid();
    $pid = (string) Str::uuid();
    $clock = (string) Str::uuid();
    $group = (string) Str::uuid();
    $protocol = collect(app(RcCollectionService::class)->catalog($catalog)['protocols'])->firstWhere('code', 'FR');
    $hash = hash('sha256', RcNativeProtocol::canonical($protocol));
    if ($motorcycle) {
        $manifest['context'] += ['preset_id' => $preset, 'vehicle_kind' => 'motorcycle', 'mount_orientation' => 'portrait'];
    }
    $manifest['context'] += ['recording_group_id' => $group, 'recording_number' => 1, 'recording_group_name' => 'Tiles - Level - Group 01'];
    $manifest['collection_binding'] = ['contract_version' => 'rc-collection-v1', 'research_session_id' => $sid,
        'mount_version_id' => $mid, 'preflight_id' => $pid, 'clock_context_id' => $clock, 'catalog_version' => $catalog, 'protocol_code' => 'FR', 'protocol_sha256' => $hash];
    $url = '/api/mobile/rc-research/native-recordings';
    $id = $this->withToken($this->token)->postJson($url, ['manifest_json' => json_encode($manifest)])->assertOk()->json('data.id');
    foreach ($payloads as $channel => $payload) {
        $this->postJson("$url/$id/chunks", ['channel' => $channel, 'chunk_index' => 0, 'payload' => $payload])->assertOk();
    }
    $this->postJson("$url/$id/finalize")->assertOk();
    $stats = ['count' => 251, 'rejected_count' => 0, 'mean' => [0, 0, 9.80665], 'std' => [0.01, 0.01, 0.01], 'rms' => 9.80665, 'rate_hz' => 50, 'max_gap_ms' => 20];
    $input = ['contract_version' => 'rc-collection-v1', 'recording_id' => $manifest['recording_id'], 'manifest_sha256' => RcNativeRecording::findOrFail($id)->manifest_sha256,
        'session' => ['id' => $sid, 'device_profile_id' => (string) Str::uuid(), 'session_number' => 1, 'recording_group_id' => $group,
            'opened_at' => now()->subSeconds(20)->toISOString(), 'conditions' => ['surface' => 'Tiles', 'slope' => 'level'], 'preset_id' => $preset, 'catalog_version' => $catalog, 'operator_code' => 'OP01'],
        'mount' => ['id' => $mid, 'research_session_id' => $sid, 'mount_number' => 1, 'reason' => 'initial', 'created_at' => now()->subSeconds(19)->toISOString(), 'preset_id' => $preset, 'alignment_status' => 'pending'],
        'preflight' => ['id' => $pid, 'mount_version_id' => $mid, 'clock_context_id' => $clock, 'consent_version' => 'rc-preflight-v1',
            'consented_at' => now()->subSeconds(15)->toISOString(), 'started_at' => now()->subSeconds(14)->toISOString(), 'start_elapsed_ns' => '1000000000', 'end_elapsed_ns' => '6000000000', 'window_ms' => 5000,
            'summary_method_version' => 'rest-welford-v1', 'criteria_version' => null, 'holder_locked' => true, 'phone_top_forward' => true, 'rc_still' => true,
            'measurements' => ['accelerometer' => $stats, 'gyroscope' => [...$stats, 'mean' => [0, 0, 0], 'rms' => 0.001]],
            'checks' => ['sensors' => 'passed', 'timing' => 'inconclusive', 'orientation' => 'inconclusive', 'stability' => 'inconclusive'], 'result' => 'inconclusive'],
        'capture_number' => 1, 'protocol_code' => 'FR', 'catalog_version' => $catalog, 'protocol_sha256' => $hash];
    if ($motorcycle) {
        unset($input['preflight']['phone_top_forward'], $input['preflight']['rc_still']);
        $input['preflight'] += ['portrait_mount_confirmed' => true, 'vehicle_still' => true];
        $input['preflight']['consent_version'] = 'motorcycle-preflight-v1';
        $wrong = $input;
        $wrong['mount']['preset_id'] = 'mn82s_roof_v1';
        $this->postJson("$url/$id/context", $wrong)->assertUnprocessable()->assertJsonValidationErrors('session.preset_id');
        $wrong = $input;
        $wrong['preflight']['phone_top_forward'] = true;
        $this->postJson("$url/$id/context", $wrong)->assertUnprocessable();
    }
    $this->postJson("$url/$id/context", $input)->assertOk()->assertJsonPath('data.context_synced', true);
    $this->withHeader('Authorization', '')->actingAs($this->admin, 'web');
    $this->getJson('/api/management/admin/rc-research/native-recordings')->assertOk()
        ->assertJsonPath('data.0.presentation.recording_number', 1)
        ->assertJsonPath('data.0.presentation.group_name', 'Tiles - Level - Group 01')
        ->assertJsonPath('data.0.presentation.slope', 'level')
        ->assertJsonMissingPath('data.0.manifest')->assertJsonMissingPath('data.0.presentation.preflight');
    $this->getJson("/api/management/admin/rc-research/native-recordings/$id")->assertOk()
        ->assertJsonPath('data.recording.presentation.group_name', 'Tiles - Level - Group 01');
    $this->withToken($this->token);

    $this->postJson("$url/$id/observations", ['id' => (string) Str::uuid(), 'base_revision' => 0, 'reported_at' => now()->toISOString(),
        'completed_as_planned' => true, 'source' => 'operator_report', 'observer_code' => null, 'flags' => [], 'actual_stop_method' => 'brake_applied', 'notes' => null])
        ->assertOk()->assertJsonPath('data.observation_revision', 1);
})->with(['RC' => ['mn82s_roof_v1'], 'motorcycle' => [RcNativeProtocol::MOTORCYCLE_PRESET]]);
