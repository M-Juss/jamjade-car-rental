<?php

namespace App\Http\Requests\Document;

use App\Http\Requests\BaseFormRequest;
use Illuminate\Validation\Rule;

class ExtractLicenseRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->hasRole('customer');
    }

    public function rules(): array
    {
        return [
            'document' => ['required', 'image', 'mimes:jpeg,jpg,png', 'max:5120', 'dimensions:max_width=6000,max_height=6000'],
            'privacy_notice_version' => ['required', Rule::in(['document-privacy-v1'])],
            'ocr_consent' => ['required', 'accepted'],
        ];
    }
}
