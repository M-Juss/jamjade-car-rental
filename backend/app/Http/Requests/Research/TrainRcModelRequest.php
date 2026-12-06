<?php

namespace App\Http\Requests\Research;

use App\Http\Requests\BaseFormRequest;
use Illuminate\Support\Str;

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
        return ['name' => ['required', 'string', 'max:80'], 'base_model_id' => ['required', 'string', function ($attribute, $value, $fail) {
            if (! in_array($value, ['baseline', 'new'], true) && ! Str::isUuid($value)) {
                $fail('Select a saved model.');
            }
        }], 'recording_ids' => ['required', 'array', 'list', 'min:'.($this->input('base_model_id') === 'new' ? 3 : 1), 'max:200'], 'recording_ids.*' => ['required', 'uuid', 'distinct'], 'approved' => ['required', 'accepted']];
    }
}
