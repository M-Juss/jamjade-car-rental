<?php

use App\Mail\OwnerVerificationMail;
use App\Models\Booking;
use App\Models\DeliveryPricingSetting;
use App\Models\RcNativeRecording;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    Mail::fake();
});

function managementRoleUser(string $role): User
{
    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($role);

    return $user;
}

it('allows an Owner-only account to log in and retain business access without Admin membership', function () {
    $owner = managementRoleUser('owner');
    $owner->update(['password' => 'SecurePassword123!']);
    $this->postJson('/api/management/auth/login', ['email' => $owner->email, 'password' => 'SecurePassword123!'])->assertOk()
        ->assertJsonPath('data.user.roles', ['owner']);
    $this->getJson('/api/management/owner/bookings')->assertOk();
    $this->getJson('/api/management/owner/personnel')->assertOk();
    $this->getJson('/api/management/admin/technical-dashboard')->assertNotFound();
    $this->getJson('/api/management/admin/rc-research/native-recordings')->assertForbidden();
});

it('denies obsolete direct business grants to a technical Admin', function (string $url) {
    $admin = managementRoleUser('admin');
    $admin->givePermissionTo(['manage bookings', 'manage vehicles', 'manage personnel', 'view personnel', 'view reports', 'manage delivery pricing']);
    expect($admin->can('manage bookings'))->toBeFalse();
    $this->actingAs($admin)->getJson($url)->assertForbidden();
})->with(['/api/management/owner/bookings', '/api/management/owner/vehicles', '/api/management/owner/personnel', '/api/management/owner/reports', '/api/management/owner/delivery-pricing']);

it('keeps technical views available without exposing financial or document access', function () {
    $admin = managementRoleUser('admin');
    $this->actingAs($admin)->getJson('/api/management/admin/technical-dashboard')->assertNotFound();
    $this->getJson('/api/management/admin/geofences')->assertOk();
    $this->getJson('/api/management/admin/fleet-tracker')->assertOk();
    $this->getJson('/api/management/admin/driving-analysis')->assertOk();
    $this->getJson('/api/management/admin/errors')->assertOk();
    $this->getJson('/api/management/owner/self-drive-verification/customers')->assertForbidden();
    $this->getJson('/api/management/owner/dashboard?start=2026-11-01&end=2026-11-30')->assertForbidden();
    $this->putJson('/api/management/owner/fee-pricing', [])->assertForbidden();
    Mail::assertNothingSent();
});

it('uses Owner precedence for any retained mixed Owner Admin membership', function () {
    $owner = managementRoleUser('owner');
    $owner->assignRole('admin');
    expect($owner->can('manage bookings'))->toBeTrue()->and($owner->can('view research'))->toBeFalse();
    $this->actingAs($owner)->getJson('/api/management/auth/me')->assertOk();
    $this->getJson('/api/management/admin/technical-dashboard')->assertNotFound();
});

it('lets Staff read only the Driver directory and denies account mutations', function () {
    $staff = managementRoleUser('staff');
    $driver = createDriverUser();
    managementRoleUser('admin');
    managementRoleUser('staff');
    $this->actingAs($staff)->getJson('/api/management/staff/personnel')->assertOk()
        ->assertJsonCount(1, 'data.users')->assertJsonPath('data.users.0.id', $driver->id)
        ->assertJsonPath('data.users.0.availableNow', true);
    $this->postJson('/api/management/staff/personnel/users', [])->assertForbidden();
    $this->putJson('/api/management/staff/personnel/users/'.$driver->id, [])->assertForbidden();
    $this->deleteJson('/api/management/staff/personnel/users/'.$driver->id)->assertForbidden();
    $this->deleteJson('/api/management/staff/personnel/users/'.$driver->id.'/photo')->assertForbidden();
    $this->getJson('/api/management/staff/personnel?role=staff')->assertUnprocessable();
});

it('limits Staff to operational report sections and denies financial exports', function () {
    $this->actingAs(managementRoleUser('staff'));
    foreach (['bookings', 'telematics'] as $section) {
        $response = $this->getJson('/api/management/staff/reports?section='.$section)->assertOk();
        expect(collect($response->json('data.metrics'))->pluck('format')->all())->not->toContain('money');
    }
    foreach (['overview', 'revenue', 'customers', 'fleet'] as $section) {
        $this->getJson('/api/management/staff/reports?section='.$section)->assertForbidden();
        $this->getJson('/api/management/staff/reports/csv?section='.$section)->assertForbidden();
    }
    $this->getJson('/api/management/staff/reports?range=all_time')->assertForbidden();
    $this->getJson('/api/management/staff/reports/pdf')->assertForbidden();
    $this->getJson('/api/management/staff/reports/excel')->assertForbidden();
    $this->getJson('/api/management/staff/dashboard?start=2026-11-01&end=2026-11-30')->assertOk()
        ->assertJsonPath('data.summary.monthRevenue', null)->assertJsonPath('data.overview.balances', null);
});

it('holds a sensitive Staff edit until the Owner code succeeds and audits the approval', function () {
    $owner = managementRoleUser('owner');
    $staff = managementRoleUser('staff');
    $before = DeliveryPricingSetting::current()->minimum_fee;
    $data = ['minimum_fee' => 888, 'included_km' => 2, 'per_km_rate' => 40];
    $this->actingAs($staff)->putJson('/api/management/staff/delivery-pricing', $data)->assertStatus(428);
    $issued = $this->withHeaders(['X-Owner-Verification' => 'request'])->putJson('/api/management/staff/delivery-pricing', $data)->assertOk();
    expect(DeliveryPricingSetting::current()->minimum_fee)->toBe($before);
    $mail = Mail::sent(OwnerVerificationMail::class)->last();
    expect($mail->hasTo($owner->email))->toBeTrue();
    $this->flushHeaders();
    $this->withHeaders(['X-Owner-Verification-Id' => $issued->json('data.verificationId'), 'X-Owner-Code' => $mail->code])
        ->putJson('/api/management/staff/delivery-pricing', $data)->assertOk();
    expect((float) DeliveryPricingSetting::current()->minimum_fee)->toBe(888.0);
    $this->assertDatabaseHas('activity_log', ['event' => 'owner_verified_change', 'causer_id' => $staff->id]);
    expect(DB::table('activity_log')->where('event', 'owner_verified_change')->value('properties'))->not->toContain($mail->code);
});

it('permits ordinary Staff vehicle edits but requires verification for a rate change', function () {
    managementRoleUser('owner');
    $vehicle = availableVehicle();
    $this->actingAs(managementRoleUser('staff'))->putJson('/api/management/staff/vehicles/'.$vehicle->id, ['description' => 'Updated rental details'])->assertOk();
    $this->putJson('/api/management/staff/vehicles/'.$vehicle->id, ['price_per_day' => 4000])->assertStatus(428);
    expect($vehicle->fresh()->description)->toBe('Updated rental details')->and((float) $vehicle->fresh()->price_per_day)->not->toBe(4000.0);
    $this->postJson('/api/management/staff/vehicles', [])->assertForbidden();
    $this->deleteJson('/api/management/staff/vehicles/'.$vehicle->id)->assertForbidden();
    $this->postJson('/api/management/staff/geofences', [])->assertForbidden();
    $this->postJson('/api/management/staff/maintenance-plans', [])->assertForbidden();
});

it('returns only driving-analysis fields to the technical Admin', function () {
    $customer = customerUser();
    $booking = Booking::create([
        'booking_code' => 'ROLE-ANALYSIS', 'user_id' => $customer->id, 'vehicle_id' => availableVehicle()->id,
        'status' => 'completed', 'rental_type' => 'self_drive', 'payment_status' => 'paid',
        'rental_start_at' => now()->subDays(2), 'rental_end_at' => now()->subDay(),
        'duration_days' => 1, 'price_per_day' => 3500, 'subtotal' => 3500, 'total_amount' => 3500,
        'remaining_balance' => 0, 'pickup_location_type' => 'shop', 'pickup_location' => 'Garage', 'return_location' => 'Garage',
        'admin_notes' => 'Private operational note',
    ]);
    $this->actingAs(managementRoleUser('admin'))->getJson('/api/management/admin/driving-analysis/bookings/'.$booking->id)
        ->assertOk()->assertJsonPath('data.bookingCode', 'ROLE-ANALYSIS')->assertJsonMissingPath('data.totalAmount')
        ->assertJsonMissingPath('data.customer.email')->assertJsonMissingPath('data.payments')
        ->assertJsonMissingPath('data.adminNotes')->assertJsonMissingPath('data.inspections');
    $this->getJson('/api/management/owner/bookings/'.$booking->id)->assertForbidden();
});

it('keeps technical activity account-bound and excludes business activity', function () {
    $admin = managementRoleUser('admin');
    $other = managementRoleUser('admin');
    foreach ([$admin, $other] as $actor) {
        RcNativeRecording::create([
            'user_id' => $actor->id, 'client_recording_id' => (string) Str::uuid(),
            'name' => 'Synthetic recording', 'surface' => 'test', 'capture_state' => 'sealed',
            'manifest_path' => 'research-test/manifest', 'manifest_sha256' => str_repeat('a', 64),
            'expected_chunks' => 1, 'expected_bytes' => 1, 'duration_ms' => 1000, 'started_at' => now(),
        ]);
        activity()->causedBy($actor)->event('mobile_rc_research_login')->log('Synthetic research sign-in.');
        activity()->causedBy($actor)->event('vehicle_created')->log('Private business details.');
    }
    $this->actingAs($admin);
    $response = $this->getJson('/api/management/admin/errors')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.total', 2);
    expect(collect($response->json('data'))->pluck('performedBy')->unique()->all())->toBe([$admin->name]);
    expect($response->getContent())->not->toContain('Private business details', 'manifest_path', $other->name);
    $this->getJson('/api/management/admin/errors?status=failed')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson('/api/management/admin/errors?search=upload')->assertOk()->assertJsonCount(1, 'data');
    $this->getJson('/api/management/admin/errors?module=bookings')->assertOk()->assertJsonCount(0, 'data');
});

it('leaves a sensitive Staff edit unchanged when approval email cannot be delivered', function () {
    $owner = managementRoleUser('owner');
    $before = DeliveryPricingSetting::current()->minimum_fee;
    Mail::shouldReceive('to')->once()->with($owner->email)->andThrow(new RuntimeException('Synthetic delivery failure'));
    $this->actingAs(managementRoleUser('staff'))->withHeaders(['X-Owner-Verification' => 'request'])
        ->putJson('/api/management/staff/delivery-pricing', ['minimum_fee' => 999, 'included_km' => 2, 'per_km_rate' => 40])->assertStatus(503);
    expect(DeliveryPricingSetting::current()->minimum_fee)->toBe($before);
    $this->assertDatabaseCount('owner_verifications', 0);
});

it('fails closed for Staff when an approval Owner is missing or ambiguous', function () {
    $this->actingAs(managementRoleUser('staff'));
    $values = ['minimum_fee' => 999, 'included_km' => 2, 'per_km_rate' => 40];
    $this->putJson('/api/management/staff/delivery-pricing', $values)->assertStatus(503);
    managementRoleUser('owner');
    managementRoleUser('owner');
    $this->putJson('/api/management/staff/delivery-pricing', $values)->assertStatus(503);
    Mail::assertNothingSent();
});

it('migrates existing memberships and can restore the saved permission snapshot', function () {
    $owner = managementRoleUser('owner');
    $owner->assignRole('admin');
    $adminRole = Role::findByName('admin');
    $migration = require database_path('migrations/2026_11_23_000001_separate_management_role_permissions.php');
    // RefreshDatabase has already applied it; re-run against a representative legacy state.
    $migration->down();
    $adminRole->syncPermissions(['manage bookings']);
    $migration->up();
    expect($owner->fresh()->hasRole('admin'))->toBeFalse()->and($owner->fresh()->hasRole('owner'))->toBeTrue();
    $migration->down();
    expect($owner->fresh()->hasRole('admin'))->toBeTrue()
        ->and(Role::findByName('admin')->permissions->pluck('name')->all())->toBe(['manage bookings']);
    $migration->up();
});

it('removes dashboard permission from technical Admins even when old role and direct grants remain', function () {
    $admin = managementRoleUser('admin');
    $admin->givePermissionTo('view dashboard');
    Role::findByName('admin')->givePermissionTo('view dashboard');

    expect($admin->can('view dashboard'))->toBeFalse();
    $response = $this->actingAs($admin)->getJson('/api/management/auth/me')->assertOk();
    expect($response->json('data.user.permissions'))->not->toContain('view dashboard');
    $this->getJson('/api/management/owner/dashboard?start=2026-11-01&end=2026-11-30')->assertForbidden();
    $this->getJson('/api/management/admin/technical-dashboard')->assertNotFound();
});
