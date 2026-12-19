<?php

use App\Enums\BookingStatus;
use App\Enums\RentalType;
use App\Models\Booking;
use App\Models\DriveMonitoringSession;
use App\Models\RentalDrivingReport;
use App\Models\User;
use App\Services\RentalDrivingScoreService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);
beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    $this->actingAs($admin);
});

function remarkedRental(User $operator, ?int $score, array $attributes = []): Booking
{
    $booking = Booking::create([
        'booking_code' => 'BK-REMARK-'.Str::upper(Str::random(8)), 'user_id' => customerUser()->id, 'vehicle_id' => availableVehicle()->id,
        'rental_type' => RentalType::SelfDrive, 'status' => BookingStatus::Completed, 'completed_at' => now()->subHour(),
        'rental_start_at' => now()->subDays(2), 'rental_end_at' => now()->subDay(), 'pickup_location_type' => 'shop',
        'pickup_location' => 'Garage', 'return_location' => 'Garage', 'price_per_day' => 1500, 'duration_days' => 1, 'subtotal' => 1500, 'total_amount' => 1500, ...$attributes,
    ]);
    $booking->telematicsTrips()->create(['operator_user_id' => $operator->id, 'status' => 'ended']);
    $grade = app(RentalDrivingScoreService::class)->calculate([]);
    RentalDrivingReport::create(['booking_id' => $booking->id, 'score' => $score, 'confirmed_events' => 0, 'finalized_at' => now(),
        'snapshot' => ['session_status' => 'stopped', 'sync_pending' => false, 'latest_received_at' => null, 'coverage' => ['status' => 'unavailable'], 'event_summary' => ['detected' => 0, 'needs_review' => 0, 'pending' => 0], 'maneuvers' => [], 'grading' => [...$grade, 'score' => $score, 'status' => $score === null ? 'not_graded' : 'final', 'sync_incomplete' => true]]]);

    return $booking;
}

it('filters rental remarks before pagination with matching summaries and immutable snapshots', function () {
    $operator = customerUser();
    $bookings = [];
    foreach ([100, 90, 89, 75, 74, 60, 59, 0, null] as $score) {
        $bookings[$score ?? 'null'] = remarkedRental($operator, $score);
    }
    foreach (['great', 'good', 'average', 'poor'] as $remark) {
        $data = $this->getJson('/api/management/admin/driving-analysis?per_page=1&remarks='.$remark)->assertOk()->assertJsonPath('meta.total', 2)->assertJsonCount(1, 'data')->json();
        foreach ($data['meta']['driving_grades'] as $grade) {
            expect($grade['remarks'])->toBe($remark)->and($grade['remark_bands'])->toHaveCount(4);
        }
        $this->getJson('/api/management/admin/driving-analysis?per_page=1&page=2&remarks='.$remark)->assertOk()->assertJsonCount(1, 'data');
    }
    $booking = $bookings[89];
    $this->getJson('/api/management/admin/bookings/'.$booking->id.'/driving-analysis')->assertOk()->assertJsonPath('data.grading.remarks', 'good')->assertJsonPath('data.grading.display_score', 89)->assertJsonCount(4, 'data.grading.remark_bands');
    expect(RentalDrivingReport::where('booking_id', $booking->id)->sole()->snapshot['grading'])->not->toHaveKey('remarks');
    $this->getJson('/api/management/admin/driving-analysis?remarks=good&vehicle_id='.$booking->vehicle_id.'&search='.$booking->booking_code)->assertOk()->assertJsonPath('meta.total', 1);
    $this->getJson('/api/management/admin/driving-analysis?remarks=great&search=no-match')->assertOk()->assertJsonPath('meta.total', 0);
    $this->getJson('/api/management/admin/driving-analysis?remarks=great')->assertOk()->assertJsonPath('meta.summary.average_score', 95)->assertJsonPath('meta.summary.remarks', 'great');
});

it('filters operator averages after aggregation while keeping all group rentals and ungraded counts', function () {
    $operator = customerUser(['name' => 'Mixed Grades']);
    $low = remarkedRental($operator, 60);
    $high = remarkedRental($operator, 100);
    remarkedRental($operator, null);
    remarkedRental(customerUser(['name' => 'Poor Operator']), 59);
    $this->getJson('/api/management/admin/driving-analysis/operators?remarks=good')->assertOk()->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $operator->id)->assertJsonPath('data.0.average_score', 80)->assertJsonPath('data.0.remarks', 'good')
        ->assertJsonPath('data.0.completed_rentals', 3)->assertJsonPath('data.0.monitored_rentals', 2)
        ->assertJsonPath('meta.summary.completed_rentals', 3)->assertJsonPath('meta.summary.average_score', 80)->assertJsonPath('meta.summary.remarks', 'good');
    $this->getJson('/api/management/admin/driving-analysis?operator_id='.$operator->id)->assertOk()->assertJsonPath('meta.total', 3);
    $this->getJson('/api/management/admin/driving-analysis/operators?remarks=good&search=Poor')->assertOk()->assertJsonPath('meta.total', 0);
    $this->getJson('/api/management/admin/driving-analysis/operators?remarks=average&vehicle_id='.$low->vehicle_id)->assertOk()->assertJsonPath('data.0.average_score', 60);
    $this->getJson('/api/management/admin/driving-analysis/operators?remarks=great&vehicle_id='.$high->vehicle_id)->assertOk()->assertJsonPath('data.0.average_score', 100);
});

it('matches decimal average boundaries and paginates matching operators', function () {
    foreach ([[59, 60, 'average'], [74, 75, 'good'], [89, 90, 'great']] as [$below,$at,$remark]) {
        $operator = customerUser(['name' => 'Boundary '.$at]);
        foreach (range(1, 20) as $index) {
            remarkedRental($operator, $index === 1 ? $below : $at);
        }
        $this->getJson('/api/management/admin/driving-analysis/operators?remarks='.$remark.'&search=Boundary%20'.$at)->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.average_score', $at)->assertJsonPath('data.0.remarks', $remark);
    }
    foreach (range(1, 11) as $index) {
        remarkedRental(customerUser(['name' => 'Page Operator '.$index]), 90);
    }
    $this->getJson('/api/management/admin/driving-analysis/operators?remarks=great&search=Page%20Operator&per_page=10&page=2')->assertOk()->assertJsonPath('meta.total', 11)->assertJsonCount(1, 'data')->assertJsonPath('meta.last_page', 2);
});

it('preserves operator types and excludes ungraded unfinished deleted and pending rentals from remark filters', function () {
    $operator = customerUser();
    remarkedRental($operator, 90);
    remarkedRental($operator, 50, ['rental_type' => RentalType::OwnersDriver]);
    remarkedRental($operator, 100, ['status' => BookingStatus::Ongoing]);
    remarkedRental($operator, 100)->delete();
    remarkedRental(customerUser(), null);
    $pending = remarkedRental(customerUser(), null);
    RentalDrivingReport::where('booking_id', $pending->id)->delete();
    $trip = $pending->telematicsTrips()->first();
    DriveMonitoringSession::create(['user_id' => $trip->operator_user_id, 'telematics_trip_id' => $trip->id, 'client_session_id' => (string) Str::uuid(), 'status' => 'stopped', 'model_sha256' => str_repeat('a', 64), 'consented_at' => now()]);
    $grades = $this->getJson('/api/management/admin/driving-analysis')->assertOk()->json('meta.driving_grades');
    expect($grades[(string) $pending->id]['status'])->toBe('pending')->and($grades[(string) $pending->id]['remarks'])->toBeNull();
    $this->getJson('/api/management/admin/driving-analysis/operators?remarks=poor&operator_type=driver')->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.operator_type', 'driver');
    $this->getJson('/api/management/admin/driving-analysis/operators?remarks=great&operator_type=customer')->assertOk()->assertJsonPath('meta.total', 1);
    foreach (['bad', 'all', '90', ['great']] as $invalid) {
        $this->getJson('/api/management/admin/driving-analysis?'.http_build_query(['remarks' => $invalid]))->assertUnprocessable()->assertJsonValidationErrors('remarks');
    }
    $this->actingAs(customerUser())->getJson('/api/management/admin/driving-analysis?remarks=great')->assertForbidden();
});
