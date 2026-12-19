<?php

use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
});

it('allows monitoring only through the authenticated effective role namespace', function (string $role) {
    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($role);
    $this->actingAs($user);

    foreach (['owner', 'admin', 'staff'] as $portal) {
        $response = $this->getJson('/api/management/'.$portal.'/fleet-tracker');
        $portal === $role ? $response->assertOk() : $response->assertForbidden();
    }
})->with(['owner', 'admin', 'staff']);

it('keeps retained Owner Admin membership in the Owner namespace', function () {
    $owner = User::factory()->create();
    $owner->assignRole(['owner', 'admin']);
    $this->actingAs($owner)->getJson('/api/management/owner/bookings')->assertOk();
    $this->getJson('/api/management/admin/fleet-tracker')->assertForbidden();
    $this->getJson('/api/management/staff/fleet-tracker')->assertForbidden();
    $this->getJson('/api/management/admin/rc-research/native-recordings')->assertForbidden();
});

it('uses shared session authentication for each management role', function (string $role) {
    $user = User::factory()->create(['email' => $role.'@example.test', 'password' => 'Password123!']);
    $user->assignRole($role);
    $this->postJson('/api/management/auth/login', ['email' => strtoupper($user->email), 'password' => 'Password123!'])
        ->assertOk()->assertJsonPath('data.user.roles', [$role]);
    $this->getJson('/api/management/auth/me')->assertOk()->assertJsonPath('data.user.id', $user->id);
    $this->postJson('/api/management/auth/logout')->assertOk();
    $this->getJson('/api/management/auth/me')->assertUnauthorized();
})->with(['owner', 'admin', 'staff']);

it('rejects non-management and inactive accounts at shared sign-in', function (string $role, bool $active) {
    $user = User::factory()->create(['is_active' => $active, 'password' => 'Password123!']);
    $user->assignRole($role);
    $this->postJson('/api/management/auth/login', ['email' => $user->email, 'password' => 'Password123!'])->assertUnprocessable();
    $this->getJson('/api/management/auth/me')->assertUnauthorized();
})->with([['customer', true], ['driver', true], ['owner', false], ['admin', false], ['staff', false]]);

it('denies inactive sessions and mixed Driver management membership', function () {
    $user = User::factory()->create(['is_active' => false]);
    $user->assignRole('owner');
    $this->actingAs($user)->getJson('/api/management/owner/bookings')->assertForbidden();
    $this->getJson('/api/management/auth/me')->assertUnauthorized();

    $user->update(['is_active' => true]);
    $user->assignRole('driver');
    $this->actingAs($user)->getJson('/api/management/owner/fleet-tracker')->assertForbidden();
    $this->getJson('/api/management/auth/me')->assertForbidden();
});

it('retires shared Admin business and authentication endpoints without aliases', function () {
    $owner = User::factory()->create();
    $owner->assignRole('owner');
    $this->actingAs($owner);
    foreach (['bookings', 'vehicles', 'personnel', 'reports', 'dashboard', 'owner-profile', 'me', 'technical-dashboard'] as $path) {
        $this->getJson('/api/management/admin/'.$path)->assertNotFound();
    }
    $this->postJson('/api/management/admin/login', [])->assertNotFound();
    $this->postJson('/api/management/admin/logout')->assertNotFound();
    $this->postJson('/api/management/admin/owner-profile/password', [])->assertNotFound();
    $this->getJson('/api/management/owner/rc-research/native-recordings')->assertNotFound();
    $this->getJson('/api/management/staff/rc-research/native-recordings')->assertNotFound();
});

it('keeps route names unique for deployment route caching', function () {
    $routes = app('router')->getRoutes()->compile();
    expect($routes)->toHaveKeys(['compiled', 'attributes']);
});
