<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CashPaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $management = $request->user()?->can('manage bookings');

        return [
            'id' => $this->id, 'bookingCode' => $this->booking->booking_code,
            'purpose' => $this->purpose, 'amount' => (float) $this->amount, 'status' => $this->status,
            'payerType' => $this->purpose === 'driver_outstanding' ? 'driver' : 'customer',
            'payerName' => $this->when($management, fn () => $this->user->name),
            'requestedAt' => $this->created_at->toISOString(), 'receivedAt' => $this->completed_at?->toISOString(),
            'receivedBy' => $this->when($management, $this->received_by),
            'notes' => $this->when($management, $this->receipt_notes),
        ];
    }
}
