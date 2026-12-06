<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RcModelVersionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'name' => $this->name, 'state' => $this->state, 'recording_count' => count($this->selection) + ($this->training_basis['baseline_recording_count'] ?? 0), 'training_source' => $this->training_basis ? array_intersect_key($this->training_basis, array_flip(['model_name', 'inherited_recording_count', 'additional_recording_count'])) : null, 'dataset_sha256' => $this->dataset_sha256, 'model_sha256' => $this->model_sha256, 'metrics' => $this->metrics, 'error' => $this->error, 'created_at' => $this->created_at->toISOString(), 'finished_at' => $this->finished_at?->toISOString()];
    }
}
