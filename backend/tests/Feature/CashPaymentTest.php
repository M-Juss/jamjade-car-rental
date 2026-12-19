<?php

use App\Enums\BookingStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\BookingChargeEmail;
use App\Models\BookingPaymentDocument;
use App\Models\Payment;
use App\Models\PayPalCheckout;
use App\Models\User;
use App\Services\BookingService;
use App\Services\CashPaymentService;
use App\Services\PaymentDeadlineService;
use App\Services\PayPalCheckoutService;
use App\Services\PayPalClient;
use App\Support\BookingAgreement;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;

uses(RefreshDatabase::class);
beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    Mail::fake();
    Storage::fake('local');
});

function cashBookingPayload(string $option = 'down_payment'): array
{
    $vehicle = availableVehicle();

    return [
        'vehicle_id' => $vehicle->id, 'rental_start_at' => now()->addDays(4)->format('Y-m-d H:i'),
        'rental_end_at' => now()->addDays(5)->format('Y-m-d H:i'), 'driver_option' => 'self_drive',
        'pickup_location_type' => 'shop', 'pickup_location' => 'Jamjade Garage', 'return_location' => 'Jamjade Garage',
        'customer_signature' => 'signed', 'terms_version' => '2026-08-19',
        'late_return_policy_version' => lateReturnPolicyVersion($vehicle->id), 'payment_option' => $option,
    ];
}

it('confirms each initial cash choice only after authorized receipt', function (string $option) {
    $customer = customerUser();
    Sanctum::actingAs($customer);
    $response = $this->postJson('/api/mobile/cash/bookings', cashBookingPayload($option))->assertCreated()->assertJsonPath('data.status', 'pending');
    $payment = Payment::findOrFail($response->json('data.id'));
    $booking = $payment->booking;
    expect($booking->status)->toBe(BookingStatus::Pending)->and($booking->payment_status)->toBe(PaymentStatus::Unpaid)
        ->and($booking->down_payment_amount)->toBe('0.00')->and(BookingPaymentDocument::count())->toBe(0);
    $this->getJson('/api/mobile/bookings/'.$booking->booking_code)->assertOk()->assertJsonPath('data.downPayment', 0)
        ->assertJsonPath('data.cashPayments.0.status', 'pending');
    $staff = User::factory()->create();
    $staff->assignRole('staff');
    $this->actingAs($staff)->postJson('/api/management/staff/cash/payments/'.$payment->id.'/receive', ['amount' => $payment->amount, 'notes' => 'Collected at garage.'])->assertOk();
    $booking->refresh();
    $payment->refresh();
    expect($booking->status)->toBe(BookingStatus::Confirmed)->and($booking->payment_status)->toBe($option === 'down_payment' ? PaymentStatus::Partial : PaymentStatus::Paid)
        ->and($payment->received_by)->toBe($staff->id)->and($payment->receipt_notes)->toBe('Collected at garage.')
        ->and(BookingPaymentDocument::where('payment_id', $payment->id)->count())->toBe(1);
    if ($option === 'down_payment') {
        expect($booking->balance_due_at->equalTo(BookingAgreement::balanceDeadline($booking->rental_start_at)))->toBeTrue();
    }
    $this->actingAs($staff)->postJson('/api/management/staff/cash/payments/'.$payment->id.'/receive', ['amount' => $payment->amount])->assertOk();
    expect($booking->payments()->where('status', 'completed')->count())->toBe(1)->and(BookingPaymentDocument::count())->toBe(1);
})->with(['down_payment', 'full_payment']);

it('requires exact amounts and refuses customer and technical Admin receipt', function () {
    $customer = customerUser();
    $payment = app(CashPaymentService::class)->createBooking($customer, cashBookingPayload());
    $this->actingAs($customer)->postJson('/api/management/owner/cash/payments/'.$payment->id.'/receive', ['amount' => $payment->amount])->assertForbidden();
    $admin = User::factory()->create();
    $admin->assignRole('admin');
    $this->actingAs($admin)->postJson('/api/management/owner/cash/payments/'.$payment->id.'/receive', ['amount' => $payment->amount])->assertForbidden();
    $this->actingAs(vehicleManagerUser())->postJson('/api/management/owner/cash/payments/'.$payment->id.'/receive', ['amount' => 1])->assertUnprocessable()->assertJsonValidationErrors('amount');
    expect($payment->fresh()->status)->toBe('pending');
});

it('settles the cash balance after a cash down payment without premature receipts', function () {
    $customer = customerUser();
    $owner = vehicleManagerUser();
    $service = app(CashPaymentService::class);
    $first = $service->createBooking($customer, cashBookingPayload());
    $service->receive($first, $owner, ['amount' => $first->amount]);
    Sanctum::actingAs($customer);
    $response = $this->postJson('/api/mobile/bookings/'.$first->booking->booking_code.'/cash/payments')->assertCreated();
    $balance = Payment::findOrFail($response->json('data.id'));
    $this->postJson('/api/mobile/bookings/'.$first->booking->booking_code.'/cash/payments')->assertCreated()->assertJsonPath('data.id', $balance->id);
    expect(BookingPaymentDocument::count())->toBe(1)->and($balance->booking->payment_status)->toBe(PaymentStatus::Partial);
    $service->receive($balance, $owner, ['amount' => $balance->amount]);
    expect($balance->booking->fresh()->payment_status)->toBe(PaymentStatus::Paid)->and((float) $balance->booking->fresh()->remaining_balance)->toBe(0.0)
        ->and(BookingPaymentDocument::count())->toBe(2);
});

it('allows withdrawing pending cash before switching method and protects ownership', function () {
    $customer = customerUser();
    $service = app(CashPaymentService::class);
    $payment = $service->createBooking($customer, cashBookingPayload());
    $booking = $payment->booking->load('payments');
    expect(app(BookingService::class)->canReviseUnpaidBooking($booking))->toBeFalse()
        ->and(app(BookingService::class)->canCancelUnpaidBooking($booking))->toBeTrue();
    Sanctum::actingAs(customerUser());
    $this->postJson('/api/mobile/cash/payments/'.$payment->id.'/cancel')->assertNotFound();
    Sanctum::actingAs($customer);
    $this->postJson('/api/mobile/cash/payments/'.$payment->id.'/cancel')->assertOk();
    expect(app(BookingService::class)->canReviseUnpaidBooking($booking->fresh()->load('payments')))->toBeTrue();
    $this->actingAs(vehicleManagerUser())->postJson('/api/management/owner/cash/payments/'.$payment->id.'/receive', ['amount' => $payment->amount])->assertUnprocessable();
});

it('does not extend the balance deadline while cash awaits receipt', function () {
    $customer = customerUser();
    $service = app(CashPaymentService::class);
    $owner = vehicleManagerUser();
    $first = $service->createBooking($customer, cashBookingPayload());
    $service->receive($first, $owner, ['amount' => $first->amount]);
    $balance = $service->requestBalance($customer, $first->booking->booking_code);
    $this->travelTo($balance->booking->balance_due_at);
    expect(fn () => $service->receive($balance, $owner, ['amount' => $balance->amount]))->toThrow(ValidationException::class);
    app(PaymentDeadlineService::class)->process();
    expect($balance->booking->fresh()->status)->toBe(BookingStatus::Cancelled)->and($balance->fresh()->status)->toBe('abandoned');
});

it('prevents online checkout while a cash balance request awaits receipt', function () {
    $customer = customerUser();
    $service = app(CashPaymentService::class);
    $first = $service->createBooking($customer, cashBookingPayload());
    $service->receive($first, vehicleManagerUser(), ['amount' => $first->amount]);
    $service->requestBalance($customer, $first->booking->booking_code);
    expect(fn () => app(PayPalCheckoutService::class)->createBalanceOrder($customer, $first->booking->booking_code,
        ['app_return_url' => 'mobilefrontend://paypal/return', 'app_cancel_url' => 'mobilefrontend://paypal/cancel']))->toThrow(ValidationException::class);
});

it('rejects the legacy automatically-paid cash paths', function () {
    $customer = customerUser();
    Sanctum::actingAs($customer);
    $data = cashBookingPayload();
    unset($data['payment_option']);
    $this->postJson('/api/mobile/bookings', [...$data, 'payment_method' => 'Cash', 'down_payment_amount' => 99999])->assertUnprocessable()->assertJsonValidationErrors('payment_method');
    $pending = app(CashPaymentService::class)->createBooking($customer, cashBookingPayload());
    $this->postJson('/api/mobile/payments', ['booking_id' => $pending->booking_id, 'payment_method' => 'Cash', 'amount' => 99999])->assertUnprocessable()->assertJsonValidationErrors('payment_method');
});

it('settles customer additional charges and rejects a changed cash allocation', function () {
    $customer = customerUser();
    $service = app(CashPaymentService::class);
    $owner = vehicleManagerUser();
    $first = $service->createBooking($customer, cashBookingPayload('full_payment'));
    $service->receive($first, $owner, ['amount' => $first->amount]);
    $booking = $first->booking->fresh();
    $booking->update(['status' => BookingStatus::Returned, 'total_amount' => (float) $booking->total_amount + 125.35, 'remaining_balance' => 125.35, 'payment_status' => PaymentStatus::Partial]);
    $charge = $booking->additionalCharges()->create(['type' => 'other', 'description' => 'Customer return charge', 'amount' => 125.35, 'responsibility' => 'customer', 'responsible_user_id' => $customer->id, 'created_by' => $owner->id]);
    $cash = $service->requestBalance($customer, $booking->booking_code);
    expect((float) $cash->additionalCharges->first()->pivot->amount)->toBe(125.35)->and($charge->fresh()->payment_status)->toBe(PaymentStatus::Unpaid);
    $charge->update(['amount' => 130]);
    expect(fn () => $service->receive($cash, $owner, ['amount' => $cash->amount]))->toThrow(ValidationException::class);
    $charge->update(['amount' => 125.35]);
    $service->receive($cash, $owner, ['amount' => $cash->amount]);
    expect($charge->fresh()->payment_status)->toBe(PaymentStatus::Paid)->and($booking->fresh()->payment_status)->toBe(PaymentStatus::Paid);
});

it('receives only the responsible Drivers cash and preserves customer balances and receipts', function () {
    $customer = customerUser();
    $service = app(CashPaymentService::class);
    $owner = vehicleManagerUser();
    $first = $service->createBooking($customer, cashBookingPayload('full_payment'));
    $service->receive($first, $owner, ['amount' => $first->amount]);
    $booking = $first->booking->fresh();
    $driver = createDriverUser();
    $booking->update(['status' => BookingStatus::Returned]);
    $booking->assignment()->create(['driver_id' => $driver->id, 'assigned_at' => now()]);
    $charge = $booking->additionalCharges()->create(['type' => 'other', 'description' => 'Driver return charge', 'amount' => 100.10, 'responsibility' => 'driver', 'responsible_user_id' => $driver->id, 'created_by' => $owner->id]);
    Sanctum::actingAs(createDriverUser());
    $this->postJson('/api/mobile/driver/services/'.$booking->booking_code.'/cash/payments')->assertUnprocessable();
    Sanctum::actingAs($driver);
    $response = $this->postJson('/api/mobile/driver/services/'.$booking->booking_code.'/cash/payments')->assertCreated()->assertJsonPath('data.payerType', 'driver');
    $cash = Payment::findOrFail($response->json('data.id'));
    $this->getJson('/api/mobile/driver/services/'.$booking->booking_code)->assertOk()->assertJsonCount(1, 'data.cashPayments')->assertJsonPath('data.cashPayments.0.amount', 100.1)->assertJsonPath('data.totalAmount', 0);
    Sanctum::actingAs($customer);
    $this->getJson('/api/mobile/bookings/'.$booking->booking_code)->assertOk()->assertJsonCount(1, 'data.cashPayments')->assertJsonPath('data.cashPayments.0.payerType', 'customer');
    $service->receive($cash, $owner, ['amount' => $cash->amount]);
    expect($charge->fresh()->payment_status)->toBe(PaymentStatus::Paid)->and($booking->fresh()->payment_status)->toBe(PaymentStatus::Paid)
        ->and((float) $booking->fresh()->remaining_balance)->toBe(0.0)->and(BookingPaymentDocument::count())->toBe(1)
        ->and(BookingChargeEmail::where('payment_id', $cash->id)->count())->toBe(1);
});

it('keeps the two-day down-payment rule and checks availability again before receipt', function () {
    $customer = customerUser();
    Sanctum::actingAs($customer);
    $data = cashBookingPayload();
    $data['rental_start_at'] = now()->addDay()->format('Y-m-d H:i');
    $this->postJson('/api/mobile/cash/bookings', $data)->assertUnprocessable()->assertJsonValidationErrors('payment_option');
    $data = cashBookingPayload();
    $service = app(CashPaymentService::class);
    $cash = $service->createBooking($customer, $data);
    $other = customerUser();
    $second = $service->createBooking($other, $data);
    $owner = vehicleManagerUser();
    $service->receive($second, $owner, ['amount' => $second->amount]);
    expect(fn () => $service->receive($cash, $owner, ['amount' => $cash->amount]))->toThrow(ValidationException::class);
    expect($cash->fresh()->status)->toBe('pending');
});

it('supports PayPal then cash and cash then PayPal with one confirmed booking', function (bool $cashFirst) {
    $customer = customerUser();
    $owner = vehicleManagerUser();
    $cashService = app(CashPaymentService::class);
    $online = app(PayPalCheckoutService::class);
    $this->mock(PayPalClient::class, function ($mock) {
        $mock->shouldReceive('createOrder')->once()->andReturn(['id' => 'CASH-MIXED-ORDER', 'links' => [['rel' => 'approve', 'href' => 'https://example.com/test-payment']]]);
        $mock->shouldReceive('captureOrder')->once()->andReturnUsing(function () {
            $amount = PayPalCheckout::where('provider_order_id', 'CASH-MIXED-ORDER')->value('amount');

            return ['status' => 'COMPLETED', 'purchase_units' => [['payments' => ['captures' => [['id' => 'CASH-MIXED-CAPTURE', 'status' => 'COMPLETED', 'amount' => ['currency_code' => 'PHP', 'value' => $amount]]]]]]];
        });
    });
    $online = app(PayPalCheckoutService::class);
    $callbacks = ['app_return_url' => 'mobilefrontend://paypal/return', 'app_cancel_url' => 'mobilefrontend://paypal/cancel'];
    if ($cashFirst) {
        $cash = $cashService->createBooking($customer, cashBookingPayload());
        $cashService->receive($cash, $owner, ['amount' => $cash->amount]);
        $booking = $cash->booking;
        $order = $online->createBalanceOrder($customer, $booking->booking_code, $callbacks);
        $online->captureOrder($customer, $order['orderId']);
    } else {
        $order = $online->createOrder($customer, [...cashBookingPayload(), ...$callbacks]);
        $booking = $online->captureOrder($customer, $order['orderId']);
        $cash = $cashService->requestBalance($customer, $booking->booking_code);
        $cashService->receive($cash, $owner, ['amount' => $cash->amount]);
    }
    expect($booking->fresh()->status)->toBe(BookingStatus::Confirmed)->and($booking->fresh()->payment_status)->toBe(PaymentStatus::Paid)
        ->and((float) $booking->fresh()->remaining_balance)->toBe(0.0)->and(BookingPaymentDocument::count())->toBe(2);
})->with([true, false]);

it('requires receipt instead of ordinary confirmation for pending cash', function () {
    $cash = app(CashPaymentService::class)->createBooking(customerUser(), cashBookingPayload());
    $this->actingAs(vehicleManagerUser())->postJson('/api/management/owner/bookings/'.$cash->booking_id.'/confirm')->assertUnprocessable()->assertJsonValidationErrors('payment');
    expect($cash->booking->fresh()->status)->toBe(BookingStatus::Pending);
});

it('requires unresolved online payment to be resolved before choosing cash', function () {
    $customer = customerUser();
    $service = app(CashPaymentService::class);
    $cash = $service->createBooking($customer, cashBookingPayload());
    $service->receive($cash, vehicleManagerUser(), ['amount' => $cash->amount]);
    PayPalCheckout::create(['booking_id' => $cash->booking_id, 'user_id' => $customer->id, 'purpose' => 'remaining_balance', 'currency' => 'PHP', 'amount' => $cash->amount, 'status' => 'approved', 'provider_order_id' => 'CASH-UNCERTAIN']);
    expect(fn () => $service->requestBalance($customer, $cash->booking->booking_code))->toThrow(ValidationException::class);
    expect($cash->booking->payments()->where('provider', 'cash')->where('status', 'pending')->count())->toBe(0);
});

it('retires unreceived cash when the customer cancels the unpaid booking', function () {
    $customer = customerUser();
    $cash = app(CashPaymentService::class)->createBooking($customer, cashBookingPayload());
    Sanctum::actingAs($customer);
    $this->postJson('/api/mobile/bookings/'.$cash->booking->booking_code.'/cancel', ['reason' => 'Changed plans.'])->assertOk();
    expect($cash->fresh()->status)->toBe('abandoned')->and($cash->booking->fresh()->payment_status)->toBe(PaymentStatus::Unpaid);
});

it('cannot bypass staff receipt by posting another manual method against pending cash', function () {
    $customer = customerUser();
    $cash = app(CashPaymentService::class)->createBooking($customer, cashBookingPayload());
    Sanctum::actingAs($customer);
    $this->postJson('/api/mobile/payments', ['booking_id' => $cash->booking_id, 'payment_method' => 'GCash', 'amount' => $cash->amount])->assertUnprocessable()->assertJsonValidationErrors('payment_method');
    expect($cash->booking->fresh()->payment_status)->toBe(PaymentStatus::Unpaid)->and($cash->fresh()->status)->toBe('pending');
});

it('settles Driver cash or online debt after rental completion without changing customer finances', function (bool $cash) {
    $customer = customerUser();
    $owner = vehicleManagerUser();
    $service = app(CashPaymentService::class);
    $first = $service->createBooking($customer, cashBookingPayload('full_payment'));
    $service->receive($first, $owner, ['amount' => $first->amount]);
    $booking = $first->booking->fresh();
    $booking->update(['status' => BookingStatus::Completed]);
    $driver = createDriverUser();
    $charge = $booking->additionalCharges()->create(['type' => 'other', 'description' => 'Driver balance', 'amount' => 100.10, 'responsibility' => 'driver', 'responsible_user_id' => $driver->id, 'created_by' => $owner->id]);
    if ($cash) {
        $payment = $service->requestBalance($driver, $booking->booking_code, true);
        $service->receive($payment, $owner, ['amount' => $payment->amount]);
    } else {
        $this->mock(PayPalClient::class, function ($mock) {
            $mock->shouldReceive('createOrder')->once()->andReturn(['id' => 'COMPLETED-DRIVER-ORDER', 'links' => [['rel' => 'approve', 'href' => 'https://example.com/test-payment']]]);
            $mock->shouldReceive('captureOrder')->once()->andReturn(['status' => 'COMPLETED', 'purchase_units' => [['payments' => ['captures' => [['id' => 'COMPLETED-DRIVER-CAPTURE', 'status' => 'COMPLETED', 'amount' => ['currency_code' => 'PHP', 'value' => '100.10']]]]]]]);
        });
        $online = app(PayPalCheckoutService::class);
        $order = $online->createDriverOutstandingOrder($driver, $booking->booking_code, ['app_return_url' => 'mobilefrontend://paypal/driver-return', 'app_cancel_url' => 'mobilefrontend://paypal/driver-cancel']);
        Sanctum::actingAs($driver);
        $this->postJson('/api/mobile/paypal/orders/'.$order['orderId'].'/capture')->assertOk()->assertJsonPath('data.totalAmount', 0)->assertJsonPath('data.downPayment', 0)->assertJsonCount(0, 'data.payments')->assertJsonPath('data.customer', null);
    }
    expect($charge->fresh()->payment_status)->toBe(PaymentStatus::Paid)->and($booking->fresh()->status)->toBe(BookingStatus::Completed)
        ->and($booking->fresh()->payment_status)->toBe(PaymentStatus::Paid)->and((float) $booking->fresh()->remaining_balance)->toBe(0.0)->and(BookingPaymentDocument::count())->toBe(1);
})->with([true, false]);

it('applies the down-payment lead rule to Manila calendar dates for both methods', function (bool $cash) {
    $customer = customerUser();
    Sanctum::actingAs($customer);
    $data = cashBookingPayload();
    $tomorrow = now('Asia/Manila')->startOfDay()->addDay()->setTime(23, 30);
    $data['rental_start_at'] = $tomorrow->copy()->setTimezone('Pacific/Kiritimati')->toIso8601String();
    $data['rental_end_at'] = $tomorrow->copy()->addDay()->toIso8601String();
    $path = $cash ? '/api/mobile/cash/bookings' : '/api/mobile/paypal/orders';
    if (! $cash) {
        $data += ['app_return_url' => 'mobilefrontend://paypal/return', 'app_cancel_url' => 'mobilefrontend://paypal/cancel'];
        $this->mock(PayPalClient::class, function ($mock) {
            $mock->shouldReceive('createOrder')->once()->andReturn(['id' => 'CALENDAR-ORDER', 'links' => [['rel' => 'approve', 'href' => 'https://example.com/test-payment']]]);
        });
    }
    $this->postJson($path, $data)->assertUnprocessable()->assertJsonValidationErrors('payment_option');
    expect(Booking::count())->toBe(0);
    $eligible = now('Asia/Manila')->startOfDay()->addDays(2)->setTime(0, 30);
    $data['rental_start_at'] = $eligible->copy()->utc()->toIso8601String();
    $data['rental_end_at'] = $eligible->copy()->addDay()->utc()->toIso8601String();
    $this->postJson($path, $data)->assertCreated();
})->with([true, false]);
