<?php

namespace App\Services;

use App\Enums\AdditionalChargeResponsibility;
use App\Mail\BookingChargeMail;
use App\Models\Booking;
use App\Models\BookingAdditionalCharge;
use App\Models\BookingChargeEmail;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

class BookingChargeEmailService
{
    public function recordFinalized(Booking $booking): void
    {
        if (! $booking->fresh()->return_charges_finalized_at) {
            return;
        }
        $groups = $booking->additionalCharges()->where('amount', '>', 0)->orderBy('id')->get()
            ->groupBy(fn ($charge) => $charge->responsible_user_id.':'.$charge->responsibility->value);
        foreach ($groups as $charges) {
            $first = $charges->first();
            // A summary must never project Customer charges to a different account.
            if ($first->responsibility === AdditionalChargeResponsibility::Customer && $first->responsible_user_id !== $booking->user_id) {
                continue;
            }
            $this->record($booking, $first->responsible_user_id, 'finalized',
                'finalized:'.$booking->id.':'.$first->responsible_user_id.':'.$first->responsibility->value, [
                    'responsibility' => $first->responsibility->value,
                    'charges' => $charges->map(fn ($charge) => $this->charge($charge))->values()->all(),
                ]);
        }
    }

    public function recordDriverPayment(Payment $payment): void
    {
        if ($payment->purpose !== 'driver_outstanding' || $payment->status !== 'completed'
            || $payment->currency !== 'PHP' || $this->cents($payment->amount) <= 0) {
            return;
        }
        $charges = $payment->additionalCharges()->orderBy('booking_additional_charges.id')->get();
        if ($charges->isEmpty() || $charges->contains(fn ($charge) => $charge->booking_id !== $payment->booking_id
            || $charge->responsibility !== AdditionalChargeResponsibility::Driver || $charge->responsible_user_id !== $payment->user_id)
            || $charges->sum(fn ($charge) => $this->cents($charge->pivot->amount)) !== $this->cents($payment->amount)) {
            return;
        }
        $this->record($payment->booking, $payment->user_id, 'driver_payment', 'driver-payment:'.$payment->id, [
            'responsibility' => 'driver', 'paid_cents' => $this->cents($payment->amount),
            'is_demo' => (bool) $payment->is_demo,
            'provider_amount' => (float) ($payment->provider_amount ?? $payment->amount),
            'reference' => $payment->provider_transaction_id,
            'paid_at' => $payment->completed_at?->toISOString(),
            'charges' => $charges->map(fn ($charge) => [...$this->charge($charge), 'paid_cents' => $this->cents($charge->pivot->amount)])->all(),
        ], $payment->id);
    }

    private function charge(BookingAdditionalCharge $charge): array
    {
        return ['id' => $charge->id, 'type' => $charge->type->label(), 'description' => $charge->description,
            'amount_cents' => $this->cents($charge->amount)];
    }

    private function record(Booking $booking, int $recipient, string $kind, string $key, array $context, ?int $paymentId = null): void
    {
        $notice = BookingChargeEmail::firstOrCreate(['event_key' => $key], [
            'booking_id' => $booking->id, 'recipient_id' => $recipient, 'payment_id' => $paymentId,
            'kind' => $kind, 'context' => ['booking_code' => $booking->booking_code, ...$context],
        ]);
        if ($notice->wasRecentlyCreated) {
            DB::afterCommit(fn () => $this->deliver($notice->id));
        }
    }

    public function retryPending(): int
    {
        $ids = BookingChargeEmail::whereIn('delivery_status', ['pending', 'failed'])
            ->where(fn ($query) => $query->whereNull('retry_at')->orWhere('retry_at', '<=', now()))
            ->orderBy('id')->limit(50)->pluck('id');

        return $ids->filter(fn ($id) => $this->deliver($id))->count();
    }

    public function deliver(int $id): bool
    {
        try {
            return (bool) Cache::lock('booking-charge-email:'.$id, 120)->get(function () use ($id) {
                $notice = BookingChargeEmail::find($id);
                if (! $notice || in_array($notice->delivery_status, ['sent', 'skipped'], true)) {
                    return false;
                }
                try {
                    $notice->increment('attempts');
                    $recipient = User::find($notice->recipient_id);
                    $booking = Booking::find($notice->booking_id);
                    if (! $recipient || ! $booking) {
                        $notice->update(['delivery_status' => 'skipped']);

                        return false;
                    }
                    if (blank($recipient->email)) {
                        throw new RuntimeException('Recipient email is unavailable.');
                    }
                    $context = $notice->context;
                    if ($notice->kind === 'driver_payment') {
                        $payment = Payment::find($notice->payment_id);
                        if (! $payment || $payment->status !== 'completed' || $payment->purpose !== 'driver_outstanding'
                            || $payment->user_id !== $recipient->id || $payment->booking_id !== $booking->id
                            || $payment->currency !== 'PHP' || $this->cents($payment->amount) !== $context['paid_cents']) {
                            $notice->update(['delivery_status' => 'skipped']);

                            return false;
                        }
                    } elseif (! $booking->return_charges_finalized_at) {
                        $notice->update(['delivery_status' => 'skipped']);

                        return false;
                    }
                    $charges = $booking->additionalCharges()->with('payments')
                        ->where('responsible_user_id', $recipient->id)->where('responsibility', $context['responsibility'])
                        ->whereIn('id', array_column($context['charges'], 'id'))->get();
                    if ($charges->count() !== count($context['charges'])) {
                        $notice->update(['delivery_status' => 'skipped']);

                        return false;
                    }
                    // Reconcile delayed summaries against payments received before this attempt.
                    $context['remaining_cents'] = $charges->sum(fn ($charge) => $this->cents($charge->outstanding_amount));
                    $context['total_cents'] = array_sum(array_column($context['charges'], 'amount_cents'));
                    $context['as_of'] = now()->toISOString();
                    $context['recipient_name'] = $recipient->name;
                    $context['kind'] = $notice->kind;
                    Mail::to($recipient->email)->send(new BookingChargeMail($context));
                } catch (Throwable) {
                    $notice->update(['delivery_status' => 'failed', 'retry_at' => now()->addMinutes(min(60, 5 * $notice->attempts))]);

                    return false;
                }
                // Transport acceptance cannot be undone if sent-state storage fails.
                $notice->update(['delivery_status' => 'sent', 'sent_at' => now(), 'retry_at' => null]);

                return true;
            });
        } catch (Throwable) {
            // Delivery infrastructure never reverses the committed return or payment.
            return false;
        }
    }

    private function cents(string|int|float $amount): int
    {
        return (int) round((float) $amount * 100);
    }
}
