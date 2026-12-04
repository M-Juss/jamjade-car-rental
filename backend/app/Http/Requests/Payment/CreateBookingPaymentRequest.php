<?php

namespace App\Http\Requests\Payment;

use App\Http\Requests\BaseFormRequest;
use App\Support\BookingScheduleRules;
use Illuminate\Validation\Rule;

class CreateBookingPaymentRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $driverOption = $this->input('driver_option');
        $pickupLocationTypes = $driverOption === 'self_drive' ? ['shop'] : ['shop', 'delivery'];

        return [
            'vehicle_id' => ['required', 'exists:vehicles,id'],
            'rental_start_at' => BookingScheduleRules::selectedStart(),
            'rental_end_at' => BookingScheduleRules::end(),
            'pickup_location_type' => ['required', Rule::in($pickupLocationTypes)],
            'pickup_location' => ['required', 'string', 'max:255'],
            'return_location' => ['required', 'string', 'max:255'],
            'driver_option' => ['required', 'in:self_drive,owners_driver'],
            'owner_driver_coverage' => ['nullable', 'required_if:driver_option,owners_driver', 'in:metro_manila,outside_manila'],
            'delivery_quote_id' => ['nullable', 'required_if:pickup_location_type,delivery', 'uuid', 'prohibited_if:pickup_location_type,shop'],
            'delivery_fee' => ['prohibited'],
            'delivery_toll_fee' => ['prohibited'],
            'add_ons_total' => ['prohibited'],
            'discount_total' => ['prohibited'],
            'payment_option' => ['required', 'in:down_payment,full_payment'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'customer_signature' => ['required', 'string'],
            'terms_version' => ['required', 'string', 'max:40'],
            'reviewed_pricing' => ['required_if:terms_version,2026-10-15-v2,2026-10-17-v3,2026-10-19-v4', 'array:price_per_day,subtotal,delivery_fee,delivery_toll_fee,owner_driver_fee,total_amount'],
            'reviewed_pricing.price_per_day' => ['required_with:reviewed_pricing', 'numeric', 'min:0'],
            'reviewed_pricing.subtotal' => ['required_with:reviewed_pricing', 'numeric', 'min:0'],
            'reviewed_pricing.delivery_fee' => ['required_with:reviewed_pricing', 'numeric', 'min:0'],
            'reviewed_pricing.delivery_toll_fee' => ['required_with:reviewed_pricing', 'numeric', 'min:0'],
            'reviewed_pricing.owner_driver_fee' => ['required_with:reviewed_pricing', 'numeric', 'min:0'],
            'reviewed_pricing.total_amount' => ['required_with:reviewed_pricing', 'numeric', 'min:0'],
            'late_return_policy_version' => ['required', 'string', 'size:64'],
        ];
    }
}
