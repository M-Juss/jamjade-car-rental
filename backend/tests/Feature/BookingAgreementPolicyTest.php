<?php

use App\Enums\BookingStatus;
use App\Enums\PaymentStatus;
use App\Enums\RentalType;
use App\Enums\VehicleStatus;
use App\Models\Booking;
use App\Models\BookingPaymentDocument;
use App\Models\Payment;
use App\Models\User;
use App\Services\BookingCancellationService;
use App\Services\BookingPaymentDocumentService;
use App\Services\BookingService;
use App\Services\PaymentDeadlineService;
use App\Services\PaymentService;
use App\Services\ReportService;
use App\Services\TelematicsHandoverEligibilityService;
use App\Support\BookingAgreement;
use Carbon\CarbonImmutable;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;
use Symfony\Component\HttpKernel\Exception\HttpException;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    Storage::fake('local');
    Mail::fake();
    config(['mail.booking_confirmations_queue' => false]);
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-16T10:00:00+08:00')->utc());
});

afterEach(fn () => CarbonImmutable::setTestNow());

function policyBooking(): Booking
{
    return Booking::create([
        'booking_code' => 'BK-POL-'.strtoupper(bin2hex(random_bytes(3))),
        'user_id' => customerUser()->id, 'vehicle_id' => availableVehicle()->id,
        'rental_type' => RentalType::SelfDrive,
        'rental_start_at' => CarbonImmutable::parse('2026-10-19T14:00:00+08:00')->utc(),
        'rental_end_at' => CarbonImmutable::parse('2026-10-20T14:00:00+08:00')->utc(),
        'pickup_location_type' => 'shop', 'pickup_location' => 'Jamjade Garage', 'return_location' => 'Jamjade Garage',
        'status' => BookingStatus::Confirmed, 'payment_status' => PaymentStatus::Paid,
        'price_per_day' => 3500, 'duration_days' => 1, 'subtotal' => 3500,
        'total_amount' => 3500, 'remaining_balance' => 0,
        'terms_version' => BookingAgreement::VERSION, 'terms_accepted_at' => now(), 'customer_signature' => 'Signed Renter',
    ]);
}

function policyPayment(Booking $booking, float $amount = 3500): Payment
{
    return Payment::create([
        'booking_id' => $booking->id, 'user_id' => $booking->user_id, 'provider' => 'manual',
        'purpose' => 'full_payment', 'status' => 'completed', 'amount' => $amount, 'currency' => 'PHP', 'completed_at' => now(),
    ]);
}

function policyAdmin(): User
{
    if ($existing = User::role('owner')->first()) {
        return $existing;
    }
    $user = User::factory()->create();
    $user->assignRole('owner');

    return $user;
}

it('sets the balance cutoff at the beginning of the rental date in Manila', function () {
    $booking = policyBooking();
    expect(BookingAgreement::balanceDeadline($booking->rental_start_at)->toISOString())->toBe('2026-10-18T16:00:00.000000Z');
    $booking->update(['payment_status' => PaymentStatus::Partial, 'remaining_balance' => 1750, 'balance_due_at' => BookingAgreement::balanceDeadline($booking->rental_start_at)]);
    policyPayment($booking, 1750);
    app(PaymentDeadlineService::class)->process(CarbonImmutable::parse('2026-10-18T23:59:59+08:00'));
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed);
    app(PaymentDeadlineService::class)->process(CarbonImmutable::parse('2026-10-19T00:00:00+08:00'));
    expect($booking->fresh()->status)->toBe(BookingStatus::Cancelled)
        ->and($booking->fresh()->cancellation->kind)->toBe('payment_deadline')
        ->and($booking->successfulCustomerPayments()->sum('amount'))->toBe(1750);
});

it('accepts handover eligibility on a later booked day but never before the start or at the end', function () {
    $booking = policyBooking();
    $service = app(TelematicsHandoverEligibilityService::class);
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-19T13:59:59+08:00')->utc());
    expect($service->evaluate($booking)['rentalPeriodEligible'])->toBeTrue();
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-19T14:00:00+08:00')->utc());
    expect($service->evaluate($booking)['rentalPeriodEligible'])->toBeTrue();
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-20T09:00:00+08:00')->utc());
    expect($service->evaluate($booking)['rentalPeriodEligible'])->toBeTrue();
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-20T14:00:00+08:00')->utc());
    expect($service->evaluate($booking)['rentalPeriodEligible'])->toBeFalse()
        ->and($booking->fresh()->rental_end_at->toISOString())->toBe('2026-10-20T06:00:00.000000Z');
});

it('requires explicit confirmation before retaining payments for a no-show', function () {
    $booking = policyBooking();
    policyPayment($booking);
    $admin = policyAdmin();
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-20T14:00:00+08:00')->utc());
    $this->actingAs($admin)->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'No collection recorded'])
        ->assertUnprocessable()->assertJsonValidationErrors('confirmed');
    $this->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'Reserved period ended, no collection or cancellation recorded', 'confirmed' => true])->assertOk()
        ->assertJsonPath('data.statusKey', 'no_show')->assertJsonPath('data.status', 'No-show')
        ->assertJsonPath('data.cancellation.kind', 'no_show')->assertJsonPath('data.cancellation.refundStatus', 'not_eligible');
    verifiedOwnerWrite($this, 'POST', "/api/management/owner/bookings/{$booking->id}/refund-review", ['amount' => 1000, 'reason' => 'Override'])->assertUnprocessable();
    expect($booking->successfulCustomerPayments()->sum('amount'))->toBe(3500)
        ->and($booking->fresh()->payment_status)->toBe(PaymentStatus::Paid);
});

it('rejects mobile cancellation of paid pending or confirmed bookings', function (BookingStatus $status) {
    $booking = policyBooking();
    $booking->update(['status' => $status]);
    policyPayment($booking);
    Sanctum::actingAs($booking->user);
    $this->postJson("/api/mobile/bookings/{$booking->booking_code}/cancel", ['reason' => 'Change of plans'])->assertForbidden();
    $this->postJson("/api/mobile/bookings/{$booking->id}/cancel", ['reason' => 'Change of plans'])->assertForbidden();
    $this->postJson("/api/management/owner/bookings/{$booking->id}/cancel", ['reason' => 'Change of plans'])->assertForbidden();
    expect($booking->fresh()->status)->toBe($status)
        ->and($booking->fresh()->cancellation)->toBeNull()
        ->and($booking->successfulCustomerPayments()->sum('amount'))->toBe(3500);
})->with([BookingStatus::Pending, BookingStatus::Confirmed]);

it('rejects cancellation by customers and Drivers at the service boundary', function (string $role) {
    $booking = policyBooking();
    $actor = $role === 'customer' ? $booking->user : createDriverUser();
    $actor->givePermissionTo('manage bookings');
    expect(fn () => app(BookingService::class)->transition($booking, BookingStatus::Cancelled, $actor, 'Change of plans'))
        ->toThrow(HttpException::class);
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed)
        ->and($booking->fresh()->cancellation)->toBeNull();
})->with(['customer', 'driver']);

it('requires a management cancellation reason and never promises a refund automatically', function (string $role) {
    $booking = policyBooking();
    policyPayment($booking);
    $actor = User::factory()->create();
    $actor->assignRole($role);
    $this->actingAs($actor)->postJson("/api/management/{$role}/bookings/{$booking->id}/cancel", [])->assertUnprocessable()->assertJsonValidationErrors('reason');
    $this->postJson("/api/management/{$role}/bookings/{$booking->id}/cancel", ['reason' => 'Documented emergency'])->assertOk()
        ->assertJsonPath('data.cancellation.kind', 'management')
        ->assertJsonPath('data.cancellation.refundStatus', 'pending_review')->assertJsonPath('data.cancellation.refundAmount', null);
})->with(['owner', 'staff']);

it('keeps historical customer cancellation records eligible for Admin refund review', function () {
    $booking = policyBooking();
    policyPayment($booking);
    $booking->update(['status' => BookingStatus::Cancelled]);
    $booking->cancellation()->create([
        'kind' => 'customer', 'reason' => 'Historical cancellation', 'recorded_by' => $booking->user_id,
    ]);

    $this->actingAs(policyAdmin());
    verifiedOwnerWrite($this, 'POST', "/api/management/owner/bookings/{$booking->id}/refund-review", [
        'amount' => 1000, 'reason' => 'Historical refund approved',
    ])->assertOk()
        ->assertJsonPath('data.cancellation.kind', 'customer')
        ->assertJsonPath('data.cancellation.refundStatus', 'approved');
});

it('permits Owner and verified Staff to decide a refund and requires actual-return confirmation without a reference', function () {
    $booking = policyBooking();
    policyPayment($booking);
    app(BookingService::class)->transition($booking, BookingStatus::Cancelled, policyAdmin(), 'Emergency');
    $staff = User::factory()->create();
    $staff->assignRole('staff');
    $this->actingAs($staff)->postJson("/api/management/staff/bookings/{$booking->id}/refund-review", ['amount' => 2000, 'reason' => 'Emergency accepted'])->assertStatus(428);
    $this->actingAs(policyAdmin());
    verifiedOwnerWrite($this, 'POST', "/api/management/owner/bookings/{$booking->id}/refund-review", ['amount' => 3500.01, 'reason' => 'Too much'])->assertUnprocessable()->assertJsonValidationErrors('amount');
    verifiedOwnerWrite($this, 'POST', "/api/management/owner/bookings/{$booking->id}/refund-review", ['amount' => 2000.50, 'reason' => 'Partial refund approved'])->assertOk()->assertJsonPath('data.cancellation.refundStatus', 'approved');
    $this->postJson("/api/management/owner/bookings/{$booking->id}/record-refund", [])->assertUnprocessable();
    expect($booking->fresh()->cancellation->refunded_at)->toBeNull();
    verifiedOwnerWrite($this, 'POST', "/api/management/owner/bookings/{$booking->id}/record-refund", ['confirmed' => true])->assertOk()->assertJsonPath('data.cancellation.refundStatus', 'refunded')->assertJsonPath('data.cancellation.refundAmount', 2000.5);
    verifiedOwnerWrite($this, 'POST', "/api/management/owner/bookings/{$booking->id}/record-refund", ['confirmed' => true])->assertOk();
    expect($booking->events()->where('event_type', 'refund_recorded')->count())->toBe(1)
        ->and($booking->successfulCustomerPayments()->sum('amount'))->toBe(3500);
    $report = app(ReportService::class)->analytics('all_time');
    expect($report['refundSummary']['amountReturned'])->toBe(2000.5)->and($report['refundSummary']['netReceipts'])->toBe(1499.5);
});

it('allows zero or full refund decisions and prevents changing a completed decision', function (float $amount) {
    $booking = policyBooking();
    policyPayment($booking);
    app(BookingService::class)->transition($booking, BookingStatus::Cancelled, policyAdmin(), 'Emergency');
    $admin = policyAdmin();
    $reviewed = app(BookingCancellationService::class)->review($booking, $admin, ['amount' => $amount, 'reason' => 'Owner decision']);
    expect((float) $reviewed->cancellation->refund_amount)->toBe($amount);
    expect(fn () => app(BookingCancellationService::class)->review($booking, $admin, ['amount' => 100, 'reason' => 'Second decision']))->toThrow(ValidationException::class);
})->with([0.0, 3500.0]);

it('excludes driver and incomplete payments from the refundable amount', function () {
    $booking = policyBooking();
    policyPayment($booking, 1000);
    $driver = createDriverUser();
    Payment::create(['booking_id' => $booking->id, 'user_id' => $driver->id, 'provider' => 'manual', 'purpose' => 'driver_outstanding', 'status' => 'completed', 'amount' => 9000, 'currency' => 'PHP']);
    $pending = policyPayment($booking, 9000);
    $pending->update(['status' => 'pending']);
    app(BookingService::class)->transition($booking, BookingStatus::Cancelled, policyAdmin(), 'Emergency');
    expect(fn () => app(BookingCancellationService::class)->review($booking, policyAdmin(), ['amount' => 1001, 'reason' => 'Owner decision']))->toThrow(ValidationException::class);
});

it('issues a matching receipt pair for each payment while preserving the accepted agreement', function () {
    $booking = policyBooking();
    $payment = policyPayment($booking, 1750);
    $documents = app(BookingPaymentDocumentService::class);
    $first = $documents->issue($payment);
    $documents->render($first);
    $bytes = Storage::disk('local')->get($first->rental_information_path);
    $confirmation = $first->context;
    $html = view('pdf.bookings.rental-information', compact('confirmation'))->render();
    expect($html)->not->toContain('Invoice', 'INV-', '10,000.00', 'five (5) days')
        ->toContain('Total Paid as of Issue', 'Remaining Balance as of Issue', 'PHP 1,750.00')
        ->toContain('before the rental start date begins', 'no-show', 'Signed Renter');
    $booking->update(['payment_status' => PaymentStatus::Partial, 'remaining_balance' => 1750]);
    app(PaymentService::class)->record($booking, $booking->user, ['amount' => 1750, 'payment_method' => 'GCash']);
    $last = BookingPaymentDocument::latest('id')->first();
    expect($last->rental_information_path)->not->toBe($first->rental_information_path)
        ->and($last->context['rentalSnapshot'])->toBe($first->context['rentalSnapshot'])
        ->and($last->context['receipt']['reference'])->not->toBe($first->context['receipt']['reference'])
        ->and(Storage::disk('local')->get($first->rental_information_path))->toBe($bytes);
    $confirmation = $last->context;
    $receipt = view('pdf.bookings.payment-receipt', compact('confirmation'))->render();
    expect($receipt)->toContain('Rental Purchased', 'Fully Paid', 'Settlement Status as of Payment', 'PHP 1,750.00', 'PHP 0.00');
});

it('saves agreed details before checkout without issuing documents and rejects a changed reviewed price', function () {
    $user = customerUser();
    $vehicle = availableVehicle();
    $data = [
        'vehicle_id' => $vehicle->id, 'rental_start_at' => '2026-10-19T14:00:00+08:00', 'rental_end_at' => '2026-10-20T14:00:00+08:00',
        'driver_option' => 'self_drive', 'pickup_location_type' => 'shop', 'customer_signature' => 'Signed Renter', 'terms_version' => BookingAgreement::VERSION,
        'late_return_policy_version' => lateReturnPolicyVersion($vehicle->id),
        'reviewed_pricing' => ['price_per_day' => 1, 'subtotal' => 1, 'delivery_fee' => 0, 'delivery_toll_fee' => 0, 'owner_driver_fee' => 0, 'total_amount' => 1],
    ];
    expect(fn () => app(BookingService::class)->createAwaitingPayment($user, $data))->toThrow(ValidationException::class);
    $data['reviewed_pricing']['price_per_day'] = (float) $vehicle->price_per_day;
    $data['reviewed_pricing']['subtotal'] = (float) $vehicle->price_per_day;
    $data['reviewed_pricing']['total_amount'] = (float) $vehicle->price_per_day;
    $booking = app(BookingService::class)->createAwaitingPayment($user, $data);
    $original = $booking->terms->rental_context;
    expect(BookingPaymentDocument::count())->toBe(0)->and(Storage::disk('local')->allFiles())->toBe([]);
    $vehicle->update(['name' => 'Later changed name']);
    $payment = policyPayment($booking, (float) $booking->total_amount);
    $document = app(BookingPaymentDocumentService::class)->issue($payment);
    expect($document->context['rentalSnapshot']['vehicle'])->toBe($original['vehicle']);
});

it('cancels a confirmed booking and approves its full paid amount atomically', function () {
    $owner = policyAdmin();
    $owner->assignRole('owner');
    $booking = policyBooking();
    policyPayment($booking, 1750);
    $this->actingAs($owner)->getJson('/api/management/owner/bookings?search='.$booking->booking_code)
        ->assertOk()->assertJsonPath('data.0.customerPaidAmount', 1750);
    $this->actingAs($owner)->postJson("/api/management/owner/bookings/{$booking->id}/cancel", [
        'reason' => 'Customer requested cancellation.', 'refund_mode' => 'full',
    ])->assertOk()->assertJsonPath('data.cancellation.refundStatus', 'approved');
    expect($booking->fresh()->status)->toBe(BookingStatus::Cancelled);
    expect((float) $booking->fresh()->cancellation->refund_amount)->toBe(1750.0);
    expect($booking->fresh()->cancellation->refunded_at)->toBeNull();
    expect($booking->payments()->where('status', 'completed')->count())->toBe(1);
});

it('accepts positive custom refunds and rolls back cancellation when the paid ceiling is exceeded', function () {
    $owner = policyAdmin();
    $owner->assignRole('owner');
    $booking = policyBooking();
    policyPayment($booking, 1750);
    $this->actingAs($owner)->postJson("/api/management/owner/bookings/{$booking->id}/cancel", [
        'reason' => 'Customer requested cancellation.', 'refund_mode' => 'custom', 'refund_amount' => '1750.01',
    ])->assertUnprocessable()->assertJsonValidationErrors('refund_amount');
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed);
    expect($booking->fresh()->cancellation)->toBeNull();
    $this->postJson("/api/management/owner/bookings/{$booking->id}/cancel", [
        'reason' => 'Customer requested cancellation.', 'refund_mode' => 'custom', 'refund_amount' => '500.25',
    ])->assertOk();
    expect((float) $booking->fresh()->cancellation->refund_amount)->toBe(500.25);
});

it('rejects zero negative missing or overly precise custom refunds', function ($amount) {
    $owner = policyAdmin();
    $owner->assignRole('owner');
    $booking = policyBooking();
    policyPayment($booking);
    $this->actingAs($owner)->postJson("/api/management/owner/bookings/{$booking->id}/cancel", [
        'reason' => 'Customer cancellation.', 'refund_mode' => 'custom', 'refund_amount' => $amount,
    ])->assertUnprocessable()->assertJsonValidationErrors('refund_amount');
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed);
})->with(['zero' => '0', 'negative' => '-1', 'empty' => '', 'too precise' => '10.001']);

it('requires Owner verification before a Staff cancellation refund is applied', function () {
    $booking = policyBooking();
    policyPayment($booking);
    policyAdmin();
    $staff = User::factory()->create();
    $staff->assignRole('staff');
    $payload = ['reason' => 'Documented cancellation', 'refund_mode' => 'full'];
    $this->actingAs($staff)->postJson("/api/management/staff/bookings/{$booking->id}/cancel", $payload)->assertStatus(428);
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed);
    verifiedOwnerWrite($this, 'POST', "/api/management/staff/bookings/{$booking->id}/cancel", $payload)->assertOk();
    expect($booking->fresh()->status)->toBe(BookingStatus::Cancelled);
});

it('does not approve a refund from driver payments or cancel a pending booking through the combined action', function () {
    $owner = policyAdmin();
    $owner->assignRole('owner');
    $booking = policyBooking();
    $payment = policyPayment($booking);
    $payment->update(['purpose' => 'driver_outstanding']);
    $this->actingAs($owner)->postJson("/api/management/owner/bookings/{$booking->id}/cancel", [
        'reason' => 'Cancellation.', 'refund_mode' => 'full',
    ])->assertUnprocessable();
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed);
    $booking->update(['status' => BookingStatus::Pending]);
    $payment->update(['purpose' => 'full_payment']);
    $this->postJson("/api/management/owner/bookings/{$booking->id}/cancel", [
        'reason' => 'Cancellation.', 'refund_mode' => 'full',
    ])->assertUnprocessable();
    expect($booking->fresh()->status)->toBe(BookingStatus::Pending);
});

it('rejects a pending management booking instead of cancelling it', function () {
    $booking = policyBooking();
    $booking->update(['status' => BookingStatus::Pending, 'payment_status' => PaymentStatus::Unpaid]);
    $this->actingAs(policyAdmin())->postJson("/api/management/owner/bookings/{$booking->id}/cancel", ['reason' => 'Unavailable'])
        ->assertUnprocessable()->assertJsonValidationErrors('status');
    $this->postJson("/api/management/owner/bookings/{$booking->id}/reject", ['reason' => ' '])
        ->assertUnprocessable()->assertJsonValidationErrors('reason');
    $this->postJson("/api/management/owner/bookings/{$booking->id}/reject", ['reason' => '  Vehicle unavailable  '])
        ->assertOk()->assertJsonPath('data.statusKey', 'rejected');
    expect($booking->fresh()->status)->toBe(BookingStatus::Rejected)
        ->and($booking->cancellation()->exists())->toBeFalse()
        ->and($booking->events()->where('new_status', 'rejected')->sole()->reason)->toBe('Vehicle unavailable');
});

it('does not permit no-show for pending or released bookings', function (BookingStatus $status) {
    $booking = policyBooking();
    $booking->update(['status' => $status]);
    $this->actingAs(policyAdmin())->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'Not eligible', 'confirmed' => true])
        ->assertUnprocessable();
    expect($booking->fresh()->status)->toBe($status)->and($booking->cancellation()->exists())->toBeFalse();
})->with([BookingStatus::Pending, BookingStatus::Ongoing, BookingStatus::Returned, BookingStatus::Completed, BookingStatus::Cancelled, BookingStatus::Rejected, BookingStatus::NoShow]);

it('keeps no-show authorization and request validation on the server', function () {
    $booking = policyBooking();
    $this->actingAs($booking->user)->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'Not collecting', 'confirmed' => true])->assertForbidden();
    $this->actingAs(policyAdmin());
    foreach ([['reason' => ' ', 'confirmed' => true], ['reason' => str_repeat('a', 1001), 'confirmed' => true], ['reason' => 'Checked', 'confirmed' => false]] as $payload) {
        $this->postJson("/api/management/owner/bookings/{$booking->id}/no-show", $payload)->assertUnprocessable();
    }
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed);
});

it('does not turn an active vehicle available when another booking ends as no-show', function () {
    $booking = policyBooking();
    $active = policyBooking();
    $active->update([
        'vehicle_id' => $booking->vehicle_id, 'status' => BookingStatus::Ongoing,
        'rental_start_at' => $booking->rental_start_at->copy()->subDays(2),
        'rental_end_at' => $booking->rental_start_at->copy()->subDay(),
    ]);
    $booking->vehicle->update(['status' => VehicleStatus::Rented]);
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-20T14:00:00+08:00')->utc());
    $this->actingAs(policyAdmin())->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'Confirmed non-collection', 'confirmed' => true])->assertOk();
    expect($booking->vehicle->fresh()->status)->toBe(VehicleStatus::Rented)
        ->and($active->fresh()->status)->toBe(BookingStatus::Ongoing);
});

it('includes no-show in terminal history and prevents payment or another outcome afterward', function () {
    $booking = policyBooking();
    policyPayment($booking);
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-20T14:00:00+08:00')->utc());
    $this->actingAs(policyAdmin())->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'No collection', 'confirmed' => true])->assertOk();
    $this->getJson('/api/management/owner/bookings?group=history&status=no_show')->assertOk()
        ->assertJsonPath('data.0.statusKey', 'no_show')->assertJsonPath('meta.status_counts.no_show', 1);
    $this->getJson('/api/management/owner/bookings?group=booking')->assertOk()->assertJsonCount(0, 'data');
    $this->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'Again', 'confirmed' => true])->assertUnprocessable();
    expect($booking->cancellation()->count())->toBe(1)
        ->and(BookingStatus::NoShow->isTerminal())->toBeTrue()
        ->and(BookingStatus::NoShow->allowedTransitions())->toBe([]);
    expect(fn () => app(PaymentService::class)->record($booking->fresh(), $booking->user, ['amount' => 100, 'payment_method' => 'GCash']))->toThrow(ValidationException::class);
    Sanctum::actingAs($booking->user);
    $this->getJson('/api/mobile/bookings?status=no_show')->assertOk()->assertJsonPath('data.0.status', 'No-show');
});

it('keeps no-show disabled before the full rental interval ends', function (string $clock, bool $allowed) {
    $booking = policyBooking();
    CarbonImmutable::setTestNow(CarbonImmutable::parse($clock)->utc());
    $this->actingAs(policyAdmin())->getJson("/api/management/owner/bookings/{$booking->id}")
        ->assertOk()->assertJsonPath('data.canRecordNoShow', $allowed);
    $result = $this->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'No collection', 'confirmed' => true]);
    if ($allowed) {
        $result->assertOk()->assertJsonPath('data.statusKey', 'no_show')->assertJsonPath('data.canRecordNoShow', false);
    } else {
        $result->assertUnprocessable();
        expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed);
        expect(fn () => app(BookingService::class)->transition($booking->fresh(), BookingStatus::NoShow, policyAdmin(), 'Direct attempt'))
            ->toThrow(ValidationException::class);
    }
})->with([
    'before pickup date' => ['2026-10-18T18:00:00+08:00', false],
    'after pickup time' => ['2026-10-19T18:00:00+08:00', false],
    'just before return' => ['2026-10-20T13:59:59+08:00', false],
    'at return deadline' => ['2026-10-20T14:00:00+08:00', true],
    'after reserved period' => ['2026-10-20T15:00:00+08:00', true],
]);

it('blocks no-show while PayPal capture is unresolved', function (string $paymentState) {
    $booking = policyBooking();
    $booking->paypalCheckouts()->create([
        'user_id' => $booking->user_id, 'purpose' => 'balance', 'provider_order_id' => 'NO-SHOW-PENDING',
        'status' => $paymentState, 'amount' => 100, 'currency' => 'PHP',
    ]);
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-20T14:00:00+08:00')->utc());
    $this->actingAs(policyAdmin())->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'No collection', 'confirmed' => true])
        ->assertUnprocessable()->assertJsonValidationErrors('status');
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed)->and($booking->cancellation()->exists())->toBeFalse();
})->with(['approved', 'capturing']);

it('allows authorized Staff to record no-show without refund permissions', function () {
    $booking = policyBooking();
    policyPayment($booking);
    $staff = User::factory()->create();
    $staff->assignRole('staff');
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-20T14:00:00+08:00')->utc());
    $this->actingAs($staff)->postJson("/api/management/staff/bookings/{$booking->id}/no-show", ['reason' => 'No collection verified', 'confirmed' => true])
        ->assertOk()->assertJsonPath('data.statusKey', 'no_show')->assertJsonPath('data.cancellation.refundAmount', 0);
    expect($booking->cancellation->recorded_by)->toBe($staff->id);
});

it('does not classify a previously released rental as no-show even if its summary says confirmed', function () {
    $booking = policyBooking();
    $booking->events()->create(['event_type' => 'status_changed', 'new_status' => 'ongoing']);
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-10-20T14:00:00+08:00')->utc());
    $this->actingAs(policyAdmin())->getJson("/api/management/owner/bookings/{$booking->id}")->assertOk()->assertJsonPath('data.canRecordNoShow', false);
    $this->postJson("/api/management/owner/bookings/{$booking->id}/no-show", ['reason' => 'Already released', 'confirmed' => true])->assertUnprocessable();
});
