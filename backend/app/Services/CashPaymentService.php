<?php

namespace App\Services;

use App\Enums\BookingStatus;
use App\Enums\PaymentStatus;
use App\Models\Booking;
use App\Models\Payment;
use App\Models\User;
use App\Support\BookingAgreement;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CashPaymentService
{
    public function createBooking(User $user, array $data, ?string $reference = null): Payment
    {
        if ($data['payment_option'] === 'down_payment'
            && CarbonImmutable::parse($data['rental_start_at'], 'Asia/Manila')->setTimezone('Asia/Manila')->startOfDay()
                ->lt(CarbonImmutable::now('Asia/Manila')->startOfDay()->addDays(2))) {
            throw ValidationException::withMessages(['payment_option' => ['Down payment is available only when the rental date is at least two days from today.']]);
        }

        return DB::transaction(function () use ($user, $data, $reference) {
            $service = app(BookingService::class);
            $booking = $reference === null ? $service->createAwaitingPayment($user, $data)
                : $service->reviseAwaitingPayment($user, $data, $reference);
            $amount = $data['payment_option'] === 'down_payment'
                ? ceil((float) $booking->total_amount * BookingService::DOWN_PAYMENT_RATE) : (float) $booking->total_amount;

            return $this->pending($booking, $user, $data['payment_option'], $amount);
        });
    }

    public function requestBalance(User $user, string $reference, bool $driver = false): Payment
    {
        abort_unless($user->hasRole($driver ? 'driver' : 'customer'), 403);

        return DB::transaction(function () use ($user, $reference, $driver) {
            $booking = Booking::query()->where(fn ($q) => $q->where('booking_code', $reference)->orWhere('id', $reference))
                ->when(! $driver, fn ($q) => $q->where('user_id', $user->id))->lockForUpdate()->firstOrFail();
            $purpose = $driver ? 'driver_outstanding' : 'remaining_balance';
            $amount = $this->balanceAmount($booking, $user, $driver);
            $existing = $booking->payments()->where('provider', 'cash')->where('user_id', $user->id)->where('status', 'pending')->first();
            if ($existing) {
                if ($existing->purpose !== $purpose || $this->cents($existing->amount) !== $this->cents($amount)) {
                    throw ValidationException::withMessages(['payment' => ['Cancel the previous cash request and review the updated amount.']]);
                }

                return $existing;
            }
            $payment = $this->pending($booking, $user, $purpose, $amount);
            $charges = $this->charges($booking, $user, $driver);
            $payment->additionalCharges()->sync($charges->mapWithKeys(fn ($charge) => [$charge->id => ['amount' => $charge->outstanding_amount]])->all());

            return $payment;
        });
    }

    private function pending(Booking $booking, User $user, string $purpose, float $amount): Payment
    {
        if ($this->cents($amount) <= 0) {
            throw ValidationException::withMessages(['payment' => ['There is no amount due.']]);
        }
        $this->assertNoOnlinePayment($booking, $user);

        return $booking->payments()->create([
            'user_id' => $user->id, 'provider' => 'cash', 'purpose' => $purpose,
            'amount' => $amount, 'currency' => 'PHP', 'status' => 'pending',
        ]);
    }

    private function balanceAmount(Booking $booking, User $user, bool $driver): float
    {
        if (! $driver) {
            if (! in_array($booking->status, [BookingStatus::Pending, BookingStatus::Confirmed, BookingStatus::Ongoing, BookingStatus::Returned], true)
                || $booking->payment_status !== PaymentStatus::Partial || (float) $booking->remaining_balance <= 0) {
                throw ValidationException::withMessages(['booking' => ['This booking does not have a payable balance.']]);
            }
            if (in_array($booking->status, [BookingStatus::Pending, BookingStatus::Confirmed], true) && $booking->balance_due_at?->lte(now())) {
                throw ValidationException::withMessages(['booking' => ['The payment deadline has passed.']]);
            }

            return (float) $booking->remaining_balance;
        }
        $amount = (float) $this->charges($booking, $user, true)->sum('outstanding_amount');
        if ($amount <= 0) {
            throw ValidationException::withMessages(['booking' => ['This service has no unpaid Driver-responsible charges.']]);
        }

        return $amount;
    }

    private function charges(Booking $booking, User $user, bool $driver): Collection
    {
        return $booking->additionalCharges()->where('responsible_user_id', $user->id)
            ->where('responsibility', $driver ? 'driver' : 'customer')->outstanding()
            ->orderBy('id')->lockForUpdate()->with('payments')->get();
    }

    private function assertNoOnlinePayment(Booking $booking, User $user): void
    {
        if ($booking->paypalCheckouts()->where('user_id', $user->id)->whereNotIn('status', ['completed', 'failed', 'abandoned'])->exists()) {
            throw ValidationException::withMessages(['payment' => ['Finish or cancel the existing online payment before choosing cash.']]);
        }
    }

    public function cancel(Payment $payment, User $user): void
    {
        abort_unless($payment->provider === 'cash' && (int) $payment->user_id === (int) $user->id, 404);
        DB::transaction(function () use ($payment) {
            Booking::query()->lockForUpdate()->findOrFail($payment->booking_id);
            $payment = Payment::query()->lockForUpdate()->findOrFail($payment->id);
            if ($payment->status === 'abandoned') {
                return;
            }
            if ($payment->status !== 'pending') {
                throw ValidationException::withMessages(['payment' => ['A received cash payment cannot be cancelled.']]);
            }
            $payment->update(['status' => 'abandoned']);
        });
    }

    public function receive(Payment $payment, User $actor, array $data): Payment
    {
        abort_unless($actor->hasAnyRole(['owner', 'staff']) && $actor->can('manage bookings'), 403);
        abort_unless($payment->provider === 'cash', 404);

        return DB::transaction(function () use ($payment, $actor, $data) {
            $booking = Booking::query()->lockForUpdate()->findOrFail($payment->booking_id);
            $payment = Payment::query()->lockForUpdate()->with('user')->findOrFail($payment->id);
            if ($this->cents($data['amount']) !== $this->cents($payment->amount)) {
                throw ValidationException::withMessages(['amount' => ['Enter the exact cash payment amount.']]);
            }
            if ($payment->status === 'completed') {
                return $payment;
            }
            if ($payment->status !== 'pending' || ($payment->purpose !== 'driver_outstanding' && $booking->status->isTerminal())) {
                throw ValidationException::withMessages(['payment' => ['This cash request is no longer payable.']]);
            }
            $this->assertNoOnlinePayment($booking, $payment->user);
            if ($payment->currency !== 'PHP' || ! in_array($payment->purpose, ['down_payment', 'full_payment', 'remaining_balance', 'driver_outstanding'], true)
                || ($payment->purpose !== 'driver_outstanding' && (int) $payment->user_id !== (int) $booking->user_id)) {
                throw ValidationException::withMessages(['payment' => ['This cash request needs review.']]);
            }
            $driver = $payment->purpose === 'driver_outstanding';
            if (! $driver) {
                app(BookingService::class)->assertCustomerAgeEligible($payment->user);
            }
            $initial = in_array($payment->purpose, ['down_payment', 'full_payment'], true);
            if ($initial) {
                if ($booking->status !== BookingStatus::Pending || $booking->payment_status !== PaymentStatus::Unpaid
                    || $booking->rental_end_at->lte(now())
                    || ($payment->purpose === 'down_payment' && BookingAgreement::balanceDeadline($booking->rental_start_at)->lte(now()))) {
                    throw ValidationException::withMessages(['booking' => ['This cash request expired or the booking changed.']]);
                }
                $booking->vehicle()->lockForUpdate()->firstOrFail();
                app(BookingService::class)->assertVehicleScheduleAvailable($booking->vehicle_id, $booking->rental_start_at, $booking->rental_end_at, $booking->id);
                $expected = $payment->purpose === 'down_payment' ? ceil((float) $booking->total_amount * BookingService::DOWN_PAYMENT_RATE) : (float) $booking->total_amount;
            } else {
                $expected = $this->balanceAmount($booking, $payment->user, $driver);
                $charges = $this->charges($booking, $payment->user, $driver);
                $saved = $payment->additionalCharges()->orderBy('booking_additional_charges.id')->get();
                if ($saved->modelKeys() !== $charges->modelKeys() || $saved->contains(fn ($charge) => $this->cents($charge->pivot->amount) !== $this->cents($charges->find($charge->id)->outstanding_amount))) {
                    throw ValidationException::withMessages(['payment' => ['The charges changed. Cancel this cash request and review them again.']]);
                }
            }
            if ($this->cents($expected) !== $this->cents($payment->amount)) {
                throw ValidationException::withMessages(['payment' => ['The amount due changed. Review the cash request again.']]);
            }
            $payment->update(['status' => 'completed', 'completed_at' => now(), 'received_by' => $actor->id, 'receipt_notes' => $data['notes'] ?? null]);
            if ($driver) {
                app(NotificationService::class)->createForUser($payment->user, 'payment', 'Driver balance paid', 'Your cash payment for Driver charges was received.', ['booking_id' => $booking->id, 'priority' => 'success', 'action' => 'view_service', 'action_label' => 'View Service']);
                app(BookingChargeEmailService::class)->recordDriverPayment($payment);
            } else {
                $wasPending = $booking->status === BookingStatus::Pending;
                $paid = (float) $booking->successfulCustomerPayments()->sum('amount');
                $partial = $this->cents($paid) < $this->cents($booking->total_amount);
                $booking->update([
                    'status' => $wasPending ? BookingStatus::Confirmed : $booking->status,
                    'payment_status' => $partial ? PaymentStatus::Partial : PaymentStatus::Paid,
                    'remaining_balance' => max((float) $booking->total_amount - $paid, 0),
                    'balance_due_at' => $partial && in_array($booking->status, [BookingStatus::Pending, BookingStatus::Confirmed], true)
                        ? ($booking->balance_due_at ?? BookingAgreement::balanceDeadline($booking->rental_start_at)) : null,
                    'balance_reminder_sent_at' => null,
                ]);
                if ($wasPending) {
                    $booking->events()->create(['event_type' => 'status_changed', 'old_status' => BookingStatus::Pending,
                        'new_status' => BookingStatus::Confirmed, 'actor_user_id' => $actor->id, 'reason' => 'Cash payment received.']);
                    app(DriverAssignmentService::class)->autoAssign($booking);
                }
                app(NotificationService::class)->createForCustomerPayment($booking, $payment, $wasPending);
                app(BookingEmailService::class)->queueForPayment($payment);
            }
            activity()->causedBy($actor)->performedOn($payment)->event('cash_payment_received')
                ->withProperties(['booking_code' => $booking->booking_code, 'amount' => (float) $payment->amount])
                ->log('Cash payment received.');

            return $payment;
        });
    }

    private function cents(mixed $amount): int
    {
        return (int) round((float) $amount * 100);
    }
}
