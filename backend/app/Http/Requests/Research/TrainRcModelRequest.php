<?php

namespace App\Http\Requests\Research;

use App\Http\Requests\BaseFormRequest;

class TrainRcModelRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->hasRole('admin');
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('name'))) {
            $this->merge(['name' => trim($this->input('name'))]);
        }
    }

    public function rules(): array
    {
        return ['name' => ['required', 'string', 'max:80'], 'recording_ids' => ['required', 'array', 'list', 'min:3', 'max:200'], 'recording_ids.*' => ['required', 'uuid', 'distinct'], 'approved' => ['required', 'accepted']];
    }
}
