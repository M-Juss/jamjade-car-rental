<?php

namespace App\Http\Requests\Payment;

use App\Http\Requests\BaseFormRequest;

class AbandonPayPalOrderRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return ['cancel_unpaid_booking' => ['sometimes', 'boolean']];
    }
}
