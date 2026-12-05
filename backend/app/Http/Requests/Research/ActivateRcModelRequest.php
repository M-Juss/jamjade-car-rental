<?php

namespace App\Http\Requests\Research;

use App\Http\Requests\BaseFormRequest;

class ActivateRcModelRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->hasRole('admin');
    }

    public function rules(): array
    {
        return ['version_id' => ['present', 'nullable', 'uuid'], 'base_revision' => ['required', 'integer', 'min:0'], 'reviewed' => ['required', 'accepted']];
    }
}
