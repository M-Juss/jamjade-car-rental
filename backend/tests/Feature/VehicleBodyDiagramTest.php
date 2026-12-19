<?php

use App\Enums\VehicleBodyDiagram;
use App\Services\VehicleInspectionService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    Storage::fake('local');
});

it('selects the initial diagram from saved type and ignores client diagram overrides', function (?string $vehicleType, int $seats, string $diagram) {
    $vehicle = availableVehicle(['vehicle_type' => $vehicleType, 'seats' => $seats]);
    $this->actingAs(vehicleManagerUser())->postJson("/api/management/owner/vehicles/{$vehicle->id}/initial-condition", [
        'condition' => vehicleConditionPayload(['body_diagram' => $diagram === 'car' ? 'van' : 'car']),
    ])->assertCreated()->assertJsonPath('data.bodyDiagram', $diagram);

    expect($vehicle->fresh()->currentCondition->body_diagram->value)->toBe($diagram);
})->with([
    ['Sedan', 12, 'car'], ['SUV', 12, 'car'], ['Van', 5, 'van'],
    [' van ', 7, 'van'], ['sUv', 10, 'car'],
    [null, 9, 'car'], [null, 10, 'van'], [null, 11, 'van'], [null, 20, 'van'],
    ['Pickup', 5, 'car'], ['Custom bus', 20, 'van'],
]);

it('keeps history frozen while a manual reinspection uses the current vehicle type', function () {
    $vehicle = availableVehicle(['vehicle_type' => 'Van', 'seats' => 5]);
    $actor = vehicleManagerUser();
    $initial = app(VehicleInspectionService::class)->configureInitial($vehicle, vehicleConditionPayload(), $actor);
    $vehicle->update(['vehicle_type' => 'SUV']);

    $this->actingAs($actor)->postJson("/api/management/owner/vehicles/{$vehicle->id}/condition-updates", [
        'reason' => 'issue_discovered',
        'condition' => vehicleConditionPayload(['body_diagram' => 'car']),
    ])->assertCreated()->assertJsonPath('data.bodyDiagram', 'car');

    $this->getJson("/api/management/owner/vehicles/{$vehicle->id}/inspections/{$initial->id}")
        ->assertOk()->assertJsonPath('data.bodyDiagram', 'van');
    expect($initial->fresh()->body_diagram)->toBe(VehicleBodyDiagram::Van);
});

it('converts a legacy car baseline to van through a new signed reinspection without rewriting history', function () {
    $vehicle = availableVehicle(['seats' => 9]);
    $actor = vehicleManagerUser();
    $initial = app(VehicleInspectionService::class)->configureInitial($vehicle, vehicleConditionPayload(['markers' => [[
        'sequence_number' => 1, 'panel' => 'left', 'x_position' => 50, 'y_position' => 50,
        'issue_type' => 'scratch', 'description' => 'Old car diagram marker',
    ]]]), $actor);
    $oldSignedAt = $initial->signatures->first()->signed_at;
    $oldPath = $initial->signatures->first()->signature_path;
    $oldBytes = Storage::disk('local')->get($oldPath);
    $vehicle->update(['vehicle_type' => 'Van']);

    $response = $this->actingAs($actor)->postJson("/api/management/owner/vehicles/{$vehicle->id}/condition-updates", [
        'reason' => 'correction_reinspection',
        'condition' => vehicleConditionPayload(['body_diagram' => 'van', 'odometer' => 1300]),
    ])->assertCreated()->assertJsonPath('data.bodyDiagram', 'van')->assertJsonCount(0, 'data.markers');

    $current = $vehicle->fresh()->currentCondition;
    expect($current->id)->toBe((int) $response->json('data.id'))
        ->and($current->based_on_inspection_id)->toBe($initial->id)
        ->and($initial->fresh()->body_diagram)->toBe(VehicleBodyDiagram::Car)
        ->and($initial->fresh()->markers)->toHaveCount(1)
        ->and($initial->fresh()->odometer)->toBe(1250)
        ->and($initial->fresh()->signatures->first()->signed_at->equalTo($oldSignedAt))->toBeTrue()
        ->and(Storage::disk('local')->get($oldPath))->toBe($oldBytes)
        ->and($current->signatures->first()->id)->not->toBe($initial->signatures->first()->id);
});

it('rejects stale body reviews and preserves the current inspection and private signatures', function ($bodyDiagram) {
    $vehicle = availableVehicle(['seats' => 9]);
    $actor = vehicleManagerUser();
    $initial = app(VehicleInspectionService::class)->configureInitial($vehicle, vehicleConditionPayload(), $actor);
    $files = Storage::disk('local')->allFiles();
    $vehicle->update(['vehicle_type' => 'Van']);
    $condition = vehicleConditionPayload();
    if ($bodyDiagram !== null) {
        $condition['body_diagram'] = $bodyDiagram;
    }

    $this->actingAs($actor)->postJson("/api/management/owner/vehicles/{$vehicle->id}/condition-updates", [
        'reason' => 'correction_reinspection', 'condition' => $condition,
    ])->assertUnprocessable()->assertJsonValidationErrors('condition.body_diagram');

    expect($vehicle->fresh()->current_condition_inspection_id)->toBe($initial->id)
        ->and($vehicle->inspections()->count())->toBe(1)
        ->and(Storage::disk('local')->allFiles())->toBe($files);
})->with([null, 'car', 'bus']);

it('rechecks the reviewed diagram for direct service calls', function () {
    $vehicle = availableVehicle(['seats' => 9]);
    $actor = vehicleManagerUser();
    $initial = app(VehicleInspectionService::class)->configureInitial($vehicle, vehicleConditionPayload(), $actor);
    $vehicle->update(['vehicle_type' => 'Van']);
    $files = Storage::disk('local')->allFiles();

    expect(fn () => app(VehicleInspectionService::class)->updateCurrentCondition(
        $vehicle, vehicleConditionPayload(['body_diagram' => 'car']), 'correction_reinspection', null, $actor,
    ))->toThrow(ValidationException::class);
    expect($vehicle->fresh()->current_condition_inspection_id)->toBe($initial->id)
        ->and(Storage::disk('local')->allFiles())->toBe($files);
});
