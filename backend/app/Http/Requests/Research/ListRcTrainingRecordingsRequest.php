<?php

namespace App\Http\Requests\Research;

use App\Http\Requests\BaseFormRequest;
use Illuminate\Support\Str;

class ListRcTrainingRecordingsRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->hasRole('admin');
    }

    public function rules(): array
    {
        return ['base_model_id' => ['required', 'string', function ($attribute, $value, $fail) {
            if (! in_array($value, ['baseline', 'new'], true) && ! Str::isUuid($value)) {
                $fail('Select a saved model.');
            }
        }], 'page' => ['sometimes', 'integer', 'min:1'], 'per_page' => ['sometimes', 'integer', 'min:1', 'max:10']];
    }
}
