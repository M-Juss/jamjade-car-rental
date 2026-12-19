<?php

use App\Enums\RentalType;
use App\Models\Booking;
use App\Models\User;
use App\Services\FleetLocationAddressService;
use Carbon\CarbonImmutable;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);
beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-12-08T04:00:00Z'));
    Cache::flush();
    config(['services.geoapify.key' => 'fake-provider-key']);
    Http::preventStrayRequests();

});
afterEach(fn () => CarbonImmutable::setTestNow());

function fakeAddressLookup(): void
{
    Http::fake(['api.geoapify.com/*' => Http::response(['results' => [[
        'formatted' => 'Sample Street, Sample City',
        'datasource' => ['attribution' => '© OpenStreetMap contributors', 'url' => 'https://www.openstreetmap.org/copyright'],
    ]]])]);
}

function addressBooking(): Booking
{
    $booking = Booking::create([
        'booking_code' => 'BK-ADDRESS-'.bin2hex(random_bytes(4)),
        'user_id' => customerUser()->id, 'vehicle_id' => availableVehicle()->id,
        'rental_type' => RentalType::SelfDrive, 'driver_option' => 'self_drive',
        'rental_start_at' => now()->subHour(), 'rental_end_at' => now()->addDay(),
        'pickup_location_type' => 'shop', 'pickup_location' => 'Test garage', 'return_location' => 'Test garage',
        'status' => 'ongoing', 'payment_status' => 'paid', 'price_per_day' => 3500,
        'duration_days' => 1, 'subtotal' => 3500, 'total_amount' => 3500, 'remaining_balance' => 0,
    ]);
    $booking->telematicsSetupSession()->create(['status' => 'released', 'released_at' => now()->subHour()]);
    $booking->telematicsTrips()->create([
        'operator_user_id' => $booking->user_id, 'status' => 'started', 'started_at' => now()->subHour(),
        'location_consent_at' => now()->subHour(), 'location_consent_version' => 3,
        'last_location_at' => now(), 'latest_location' => ['latitude' => 14.5995, 'longitude' => 120.9842, 'accuracy' => 5],
    ]);

    return $booking;
}

it('resolves the stored point and shares encrypted results across viewers', function () {
    fakeAddressLookup();
    $booking = addressBooking();
    $url = '/api/management/owner/fleet-tracker/'.$booking->booking_code.'/location-address';
    $this->actingAs(vehicleManagerUser())->getJson($url.'?lat=0&lon=0')->assertOk()
        ->assertJsonPath('data.address', 'Sample Street, Sample City')->assertJsonPath('data.location.latitude', 14.5995)
        ->assertJsonPath('data.locationAt', now()->toISOString())->assertJsonPath('data.attribution.0.text', 'Powered by Geoapify')
        ->assertJsonPath('data.attribution.1.text', '© OpenStreetMap contributors')->assertHeader('Cache-Control', 'no-store, private');
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    $this->actingAs($admin)->getJson(str_replace('/api/management/owner/', '/api/management/admin/', $url))->assertOk()->assertJsonPath('data.address', 'Sample Street, Sample City');
    Http::assertSentCount(1);
    Http::assertSent(fn ($r) => $r['lat'] === 14.5995 && $r['lon'] === 120.9842 && $r['apiKey'] === 'fake-provider-key');
    $cached = Cache::get('fleet-address:'.$booking->id);
    expect($cached)->not->toContain('Sample Street');
    expect(json_decode(Crypt::decryptString($cached), true)['address'])->toBe('Sample Street, Sample City');
    expect($booking->telematicsTrip->locationPoints()->count())->toBe(0);
});

it('bounds moving points to one provider call per minute and replaces the cached result', function () {
    fakeAddressLookup();
    $booking = addressBooking();
    $url = '/api/management/owner/fleet-tracker/'.$booking->booking_code.'/location-address';
    $this->actingAs(vehicleManagerUser())->getJson($url)->assertOk();
    $booking->telematicsTrip->update(['latest_location' => ['latitude' => 14.6, 'longitude' => 120.99, 'accuracy' => 5]]);
    $this->travel(59)->seconds();
    $this->getJson($url)->assertOk()->assertJsonPath('data.address', null)->assertJsonPath('data.retryAfterSeconds', 1);
    expect(Cache::has('fleet-address:'.$booking->id))->toBeFalse();
    Http::assertSentCount(1);
    $this->travel(1)->seconds();
    $this->getJson($url)->assertOk()->assertJsonPath('data.address', 'Sample Street, Sample City')->assertJsonPath('data.location.latitude', 14.6);
    Http::assertSentCount(2);
});

it('does not geocode locations outside the consent release and retention boundary', function (string $scenario) {
    $booking = addressBooking();
    match ($scenario) {
        'expired' => $booking->telematicsTrip->update(['last_location_at' => now()->subHours(24)]),
        'ended' => $booking->telematicsTrip->update(['status' => 'ended']),
        'no_consent' => $booking->telematicsTrip->update(['location_consent_at' => null]),
        'missing' => $booking->telematicsTrip->update(['latest_location' => null]),
        'unreleased' => $booking->telematicsSetupSession->update(['status' => 'in_progress']),
        'received' => $booking->returnRecord()->create(['vehicle_received_at' => now()]),
    };
    $this->actingAs(vehicleManagerUser())->getJson('/api/management/owner/fleet-tracker/'.$booking->booking_code.'/location-address')
        ->assertOk()->assertJsonPath('data.address', null)->assertJsonPath('data.location', null);
    Http::assertNothingSent();
})->with(['expired', 'ended', 'no_consent', 'missing', 'unreleased', 'received']);

it('requires management authentication permission and an ongoing rental', function () {
    $booking = addressBooking();
    $url = '/api/management/owner/fleet-tracker/'.$booking->booking_code.'/location-address';
    $this->getJson($url)->assertUnauthorized();
    $this->actingAs(customerUser())->getJson($url)->assertForbidden();
    $staff = User::factory()->create();
    $staff->assignRole('staff');
    Role::findByName('staff')->revokePermissionTo('view fleet tracker');
    $this->actingAs($staff)->getJson($url)->assertForbidden();
    $booking->update(['status' => 'completed']);
    $this->actingAs(vehicleManagerUser())->getJson($url)->assertNotFound();
    Http::assertNothingSent();
});

it('fails safely on missing configuration and upstream errors without exposing provider details', function (string $scenario) {
    $booking = addressBooking();
    if ($scenario === 'missing_key') {
        config(['services.geoapify.key' => null]);
    }
    if ($scenario === 'denied') {
        Http::fake(['api.geoapify.com/*' => Http::response(['message' => 'Private provider detail'], 403)]);
    }
    if ($scenario === 'network') {
        Http::fake(fn () => throw new RuntimeException('Private provider URL and key'));
    }
    $url = '/api/management/owner/fleet-tracker/'.$booking->booking_code.'/location-address';
    $this->actingAs(vehicleManagerUser())->getJson($url)->assertStatus(503)
        ->assertJsonPath('message', 'Address lookup is unavailable.')->assertDontSee('Private provider');
    if ($scenario !== 'missing_key') {
        $this->getJson($url)->assertOk()->assertJsonPath('data.address', null)->assertJsonPath('data.retryAfterSeconds', 60);
    }
})->with(['missing_key', 'denied', 'network']);

it('discards provider results when the rental ends or moves during a request', function (bool $ended) {
    $booking = addressBooking();
    Http::fake(function () use ($booking, $ended) {
        if ($ended) {
            $booking->update(['status' => 'completed']);
        } else {
            $booking->telematicsTrip->update(['latest_location' => ['latitude' => 14.7, 'longitude' => 121, 'accuracy' => 5]]);
        }

        return Http::response(['results' => [['formatted' => 'Outdated address']]]);
    });
    $this->actingAs(vehicleManagerUser())->getJson('/api/management/owner/fleet-tracker/'.$booking->booking_code.'/location-address')
        ->assertOk()->assertJsonPath('data.address', null)->assertDontSee('Outdated address');
    expect(Cache::has('fleet-address:'.$booking->id))->toBeFalse();
})->with([true, false]);

it('checks consent before reading cached addresses', function () {
    fakeAddressLookup();
    $booking = addressBooking();
    $service = app(FleetLocationAddressService::class);
    expect($service->forBooking($booking)['address'])->toBe('Sample Street, Sample City');
    $booking->telematicsTrip->update(['location_consent_at' => null]);
    expect($service->forBooking($booking->fresh())['address'])->toBeNull();
    expect(Cache::has('fleet-address:'.$booking->id))->toBeFalse();
    Http::assertSentCount(1);
});
