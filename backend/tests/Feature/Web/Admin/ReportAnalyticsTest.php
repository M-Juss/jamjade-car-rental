<?php

use App\Enums\BookingStatus;
use App\Enums\PaymentStatus;
use App\Enums\RentalType;
use App\Enums\UserRole;
use App\Models\Booking;
use App\Models\Payment;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
});

it('returns dashboard calendar data and report analytics', function () {
    $owner = User::factory()->create();
    $owner->assignRole(UserRole::Owner->value);
    $customer = customerUser();
    $vehicle = availableVehicle();
    $booking = Booking::create([
        'booking_code' => 'BK-REPORT-1',
        'user_id' => $customer->id,
        'vehicle_id' => $vehicle->id,
        'rental_type' => RentalType::SelfDrive,
        'rental_start_at' => now()->addDay(),
        'rental_end_at' => now()->addDays(4),
        'pickup_location_type' => 'shop',
        'pickup_location' => 'Jamjade Rent A Car Services',
        'return_location' => 'Jamjade Rent A Car Services',
        'driver_option' => RentalType::SelfDrive->value,
        'status' => BookingStatus::Completed,
        'payment_status' => PaymentStatus::Paid,
        'price_per_day' => 3500,
        'duration_days' => 3,
        'subtotal' => 10500,
        'total_amount' => 10500,
        'completed_at' => now(),
    ]);

    Payment::create([
        'booking_id' => $booking->id,
        'user_id' => $customer->id,
        'payment_method' => 'Cash',
        'payment_status' => PaymentStatus::Paid,
        'amount' => 10500,
        'transaction_id' => 'REPORT-PAYMENT-1',
        'paid_at' => now(),
    ]);

    $dashboardStart = now()->startOfMonth()->toDateString();
    $dashboardEnd = now()->endOfMonth()->toDateString();

    $this->actingAs($owner)->getJson("/api/management/owner/dashboard?start={$dashboardStart}&end={$dashboardEnd}")
        ->assertOk()
        ->assertJsonPath('data.summary.monthRevenue', 10500)
        ->assertJsonPath('data.summary.confirmedBookings', 0)
        ->assertJsonCount(0, 'data.events');

    $this->actingAs($owner)->getJson('/api/management/owner/reports?range=all_time')
        ->assertOk()
        ->assertJsonPath('data.summary.totalRevenue', 10500)
        ->assertJsonPath('data.revenueTransactions.0.bookingId', 'BK-REPORT-1')
        ->assertJsonPath('data.bookings.0.status', 'Completed')
        ->assertJsonMissing(['label' => 'Refund Loss']);
});

it('shows confirmed bookings on the dashboard', function () {
    $owner = User::factory()->create();
    $owner->assignRole(UserRole::Owner->value);
    $customer = customerUser();
    $vehicle = availableVehicle();

    Booking::create([
        'booking_code' => 'BK-CONFIRMED-1',
        'user_id' => $customer->id,
        'vehicle_id' => $vehicle->id,
        'rental_type' => RentalType::SelfDrive,
        'rental_start_at' => now()->addDay(),
        'rental_end_at' => now()->addDays(4),
        'pickup_location_type' => 'shop',
        'pickup_location' => 'Jamjade Rent A Car Services',
        'return_location' => 'Jamjade Rent A Car Services',
        'driver_option' => RentalType::SelfDrive->value,
        'status' => BookingStatus::Confirmed,
        'payment_status' => PaymentStatus::Paid,
        'price_per_day' => 3500,
        'duration_days' => 3,
        'subtotal' => 10500,
        'total_amount' => 10500,
        'confirmed_at' => now(),
    ]);

    $this->actingAs($owner)->getJson('/api/management/owner/dashboard?start='.now()->toDateString().'&end='.now()->addWeek()->toDateString())
        ->assertOk()
        ->assertJsonPath('data.summary.confirmedBookings', 1)
        ->assertJsonPath('data.events.0.bookingCode', 'BK-CONFIRMED-1')
        ->assertJsonPath('data.events.0.status', BookingStatus::Confirmed->value);
});

it('requires a valid dashboard calendar range', function () {
    $owner = User::factory()->create();
    $owner->assignRole(UserRole::Owner->value);

    $this->actingAs($owner)->getJson('/api/management/owner/dashboard')
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['start', 'end']);

    $this->actingAs($owner)->getJson('/api/management/owner/dashboard?start=2026-09-10&end=2026-09-09')
        ->assertUnprocessable()
        ->assertJsonValidationErrors('end');
});

it('downloads PDF and CSV reports', function () {
    $owner = User::factory()->create();
    $owner->assignRole(UserRole::Owner->value);

    $this->actingAs($owner)->get('/api/management/owner/reports/pdf?range=12_months')
        ->assertOk()
        ->assertHeader('content-type', 'application/pdf');

    $this->actingAs($owner)->get('/api/management/owner/reports/excel?range=12_months')
        ->assertOk()
        ->assertHeader('content-type', 'text/csv; charset=UTF-8');
});

it('rejects unsupported report ranges', function () {
    $owner = User::factory()->create();
    $owner->assignRole(UserRole::Owner->value);

    $this->actingAs($owner)
        ->getJson('/api/management/owner/reports?range=custom')
        ->assertUnprocessable()
        ->assertJsonValidationErrors('range');
});
