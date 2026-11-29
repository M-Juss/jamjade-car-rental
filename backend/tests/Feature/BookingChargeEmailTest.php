<?php

use App\Mail\BookingChargeMail;
use App\Models\Booking;
use App\Models\BookingChargeEmail;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\VehicleInspection;
use App\Services\AdditionalChargeService;
use App\Services\BookingChargeEmailService;
use App\Services\BookingReturnService;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    $this->freezeTime();
    Mail::fake();
});

function chargeEmailBooking(bool $driver = true): array
{
    $customer = customerUser(['name' => 'Charge Customer', 'email' => 'charge.customer@example.test']);
    $operator = $driver ? createDriverUser(['name' => 'Charge Driver', 'email' => 'charge.driver@example.test']) : null;
    $actor = vehicleManagerUser();
    $booking = Booking::create([
        'booking_code' => 'BK-CHARGE-'.Str::upper(Str::random(6)), 'user_id' => $customer->id,
        'vehicle_id' => availableVehicle()->id, 'rental_type' => $driver ? 'owners_driver' : 'self_drive',
        'status' => 'ongoing', 'rental_start_at' => now()->subDay(), 'rental_end_at' => now()->addHour(),
        'started_at' => now()->subDay(), 'assigned_driver_id' => $operator?->id,
        'pickup_location_type' => 'shop', 'pickup_location' => 'Garage', 'return_location' => 'Garage',
        'price_per_day' => 1000, 'duration_days' => 1, 'subtotal' => 1000, 'total_amount' => 1000,
    ]);
    app(BookingReturnService::class)->receive($booking, $actor, now()->toISOString());
    VehicleInspection::create(['vehicle_id' => $booking->vehicle_id, 'booking_id' => $booking->id,
        'type' => 'incoming', 'status' => 'finalized', 'odometer' => 1500, 'fuel_level' => 6,
        'created_by' => $actor->id, 'finalized_at' => now()]);

    return [$booking, $customer, $operator, $actor];
}

function addEmailCharge(Booking $booking, $actor, string $responsibility = 'customer', string $amount = '125.35', string $description = 'Customer fuel'): mixed
{
    return app(AdditionalChargeService::class)->create($booking, [[
        'type' => 'fuel', 'amount' => $amount, 'description' => $description, 'responsibility' => $responsibility,
    ]], $actor)[0];
}

it('sends one private finalized summary per responsible person after commit and never for review edits', function () {
    [$booking, $customer, $driver, $actor] = chargeEmailBooking();
    $charge = addEmailCharge($booking, $actor);
    app(AdditionalChargeService::class)->update($booking, $charge->id,
        ['type' => 'fuel', 'amount' => '150.45', 'description' => 'Final customer fuel', 'responsibility' => 'customer'], $actor);
    $removed = addEmailCharge($booking, $actor, description: 'Removed charge');
    app(AdditionalChargeService::class)->delete($booking, $removed->id, $actor);
    addEmailCharge($booking, $actor, 'driver', '90.15', 'Private Driver charge');
    Mail::assertNothingSent();
    $inboxCount = Notification::count();

    DB::beginTransaction();
    app(AdditionalChargeService::class)->finalizeReview($booking, $actor);
    expect(BookingChargeEmail::count())->toBe(2);
    Mail::assertNothingSent();
    DB::commit();

    Mail::assertSent(BookingChargeMail::class, 2);
    Mail::assertSent(BookingChargeMail::class, function ($mail) use ($customer) {
        if (! $mail->hasTo($customer->email)) {
            return false;
        }
        expect($mail->render())->toContain('Final customer fuel', '150.45', 'Rentals')
            ->not->toContain('Private Driver charge', 'Removed charge', '90.15', 'UTC+8', 'Asia/Manila');
        expect($mail->attachments())->toBe([]);

        return true;
    });
    Mail::assertSent(BookingChargeMail::class, function ($mail) use ($driver) {
        if (! $mail->hasTo($driver->email)) {
            return false;
        }
        expect($mail->render())->toContain('Private Driver charge', '90.15', 'Services')
            ->not->toContain('Final customer fuel', '150.45', 'charge.customer@example.test');

        return true;
    });
    app(BookingChargeEmailService::class)->recordFinalized($booking);
    app(BookingChargeEmailService::class)->retryPending();
    Mail::assertSent(BookingChargeMail::class, 2);
    expect(Notification::count())->toBe($inboxCount);
    expect(DB::table('booking_charge_emails')->first()->context)->not->toContain('Final customer fuel');
});

it('rolls back summary records and mail when the enclosing return transaction fails', function () {
    [$booking, , , $actor] = chargeEmailBooking();
    addEmailCharge($booking, $actor);
    try {
        DB::transaction(function () use ($booking, $actor) {
            app(AdditionalChargeService::class)->finalizeReview($booking, $actor);
            throw new RuntimeException('Synthetic return failure');
        });
    } catch (RuntimeException) {
    }
    expect(BookingChargeEmail::count())->toBe(0)->and($booking->fresh()->return_charges_finalized_at)->toBeNull();
    Mail::assertNothingSent();
});

it('sends no email for an empty review or before finalization', function () {
    [$booking, , , $actor] = chargeEmailBooking(false);
    app(BookingChargeEmailService::class)->recordFinalized($booking);
    app(AdditionalChargeService::class)->finalizeReview($booking, $actor);
    expect(BookingChargeEmail::count())->toBe(0);
    Mail::assertNothingSent();
});

it('keeps finalized charges and inbox notices after transport failure and refreshes balance and destination on retry', function () {
    [$booking, $customer, , $actor] = chargeEmailBooking(false);
    $charge = addEmailCharge($booking, $actor);
    $fake = Mail::getFacadeRoot();
    Mail::shouldReceive('to')->andThrow(new RuntimeException('Synthetic mail failure'));
    app(AdditionalChargeService::class)->finalizeReview($booking, $actor);
    $notice = BookingChargeEmail::sole();
    expect($notice->delivery_status)->toBe('failed')->and($booking->fresh()->return_charges_finalized_at)->not->toBeNull()
        ->and(Notification::where('user_id', $customer->id)->count())->toBe(1);
    Mail::swap($fake);
    expect(app(BookingChargeEmailService::class)->retryPending())->toBe(0);
    $customer->update(['email' => 'updated.customer@example.test']);
    $payment = Payment::create(['booking_id' => $booking->id, 'user_id' => $customer->id, 'status' => 'completed',
        'provider' => 'manual', 'currency' => 'PHP', 'amount' => '125.35', 'completed_at' => now()]);
    $payment->additionalCharges()->attach($charge->id, ['amount' => '125.35']);
    $this->travel(6)->minutes();
    $this->artisan('booking-charges:retry-emails')->assertSuccessful();
    Mail::assertSent(BookingChargeMail::class, function ($mail) {
        expect($mail->notice['remaining_cents'])->toBe(0);
        expect($mail->render())->toContain('No payment is due for these charges.');

        return $mail->hasTo('updated.customer@example.test');
    });
    expect($notice->fresh()->delivery_status)->toBe('sent')->and($notice->fresh()->attempts)->toBe(2);
    app(BookingChargeEmailService::class)->deliver($notice->id);
    Mail::assertSent(BookingChargeMail::class, 1);
});

it('confirms only the allocated Driver payment with exact cents and no Customer finances or PDFs', function () {
    [$booking, , $driver, $actor] = chargeEmailBooking();
    addEmailCharge($booking, $actor, description: 'Private Customer charge');
    $charge = addEmailCharge($booking, $actor, 'driver', '200.35', 'Driver toll');
    $payment = Payment::create(['booking_id' => $booking->id, 'user_id' => $driver->id, 'status' => 'completed',
        'provider' => 'paypal', 'purpose' => 'driver_outstanding', 'currency' => 'PHP', 'amount' => '100.10',
        'provider_transaction_id' => 'DEMO-CAPTURE', 'completed_at' => now()]);
    $payment->additionalCharges()->attach($charge->id, ['amount' => '100.10']);
    DB::transaction(fn () => app(BookingChargeEmailService::class)->recordDriverPayment($payment));
    DB::transaction(fn () => app(BookingChargeEmailService::class)->recordDriverPayment($payment));
    Mail::assertSent(BookingChargeMail::class, 1);
    Mail::assertSent(BookingChargeMail::class, function ($mail) use ($driver) {
        expect($mail->notice['paid_cents'])->toBe(10010)->and($mail->notice['remaining_cents'])->toBe(10025);
        expect($mail->render())->toContain('Driver toll', '100.10', '100.25', 'DEMO-CAPTURE')
            ->not->toContain('Private Customer charge', 'charge.customer@example.test');
        expect($mail->attachments())->toBe([]);

        return $mail->hasTo($driver->email);
    });
    expect($booking->fresh()->remaining_balance)->toBe('1125.35');
});

it('does not issue Driver confirmations for invalid payment scope', function (array $attributes, string $allocation) {
    [$booking, $customer, $driver, $actor] = chargeEmailBooking();
    $charge = addEmailCharge($booking, $actor, $allocation);
    $payment = Payment::create([...[
        'booking_id' => $booking->id, 'user_id' => $driver->id, 'status' => 'completed',
        'provider' => 'paypal', 'purpose' => 'driver_outstanding', 'currency' => 'PHP', 'amount' => '125.35',
    ], ...$attributes]);
    $payment->additionalCharges()->attach($charge->id, ['amount' => '125.35']);
    app(BookingChargeEmailService::class)->recordDriverPayment($payment);
    expect(BookingChargeEmail::count())->toBe(0);
    Mail::assertNothingSent();
})->with([
    'pending' => [['status' => 'created'], 'driver'],
    'customer purpose' => [['purpose' => 'remaining_balance'], 'driver'],
    'foreign currency' => [['currency' => 'USD'], 'driver'],
    'amount mismatch' => [['amount' => '100.00'], 'driver'],
    'customer charge' => [[], 'customer'],
]);

it('keeps paid confirmations after mail failure and suppresses a refunded payment on retry', function () {
    [$booking, , $driver, $actor] = chargeEmailBooking();
    $charge = addEmailCharge($booking, $actor, 'driver');
    $payment = Payment::create(['booking_id' => $booking->id, 'user_id' => $driver->id, 'status' => 'completed',
        'provider' => 'paypal', 'purpose' => 'driver_outstanding', 'currency' => 'PHP', 'amount' => '125.35']);
    $payment->additionalCharges()->attach($charge->id, ['amount' => '125.35']);
    $fake = Mail::getFacadeRoot();
    Mail::shouldReceive('to')->andThrow(new RuntimeException('Synthetic mail failure'));
    DB::transaction(fn () => app(BookingChargeEmailService::class)->recordDriverPayment($payment));
    expect($payment->fresh()->status)->toBe('completed')->and(BookingChargeEmail::sole()->delivery_status)->toBe('failed');
    Mail::swap($fake);
    $payment->update(['status' => 'refunded']);
    $this->travel(6)->minutes();
    app(BookingChargeEmailService::class)->retryPending();
    expect(BookingChargeEmail::sole()->delivery_status)->toBe('skipped');
    Mail::assertNothingSent();
});

it('escapes charge reasons in HTML and retains the complete text alternative', function () {
    [$booking, , , $actor] = chargeEmailBooking(false);
    addEmailCharge($booking, $actor, description: '<script>demo</script> Fuel & cleaning');
    app(AdditionalChargeService::class)->finalizeReview($booking, $actor);
    Mail::assertSent(BookingChargeMail::class, function ($mail) {
        expect($mail->render())->toContain('&lt;script&gt;demo&lt;/script&gt;', 'Fuel &amp; cleaning')->not->toContain('<script>');
        $plain = view('emails.bookings.charges-text', ['notice' => $mail->notice])->render();
        expect($plain)->toContain('Total charges: PHP 125.35', 'Balance for these charges: PHP 125.35');

        return true;
    });
});
