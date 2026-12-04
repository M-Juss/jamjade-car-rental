<?php

namespace App\Http\Requests\Admin\Payment;

use App\Http\Requests\BaseFormRequest;
use App\Support\ValidationPatterns;

class ReceiveCashPaymentRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return $this->user()->hasAnyRole(['owner', 'staff']) && $this->user()->can('manage bookings');
    }

    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'regex:'.ValidationPatterns::DECIMAL_2, 'decimal:0,2', 'min:0.01', 'max:9999999999.99'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
