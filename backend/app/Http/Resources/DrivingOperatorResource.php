<?php

namespace App\Http\Resources;

use App\Support\DrivingGradeRemarks;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DrivingOperatorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => (int) $this->operator_id, 'name' => $this->operator_name,
            'operator_type' => $this->operator_type,
            'completed_rentals' => (int) $this->completed_rentals, 'monitored_rentals' => (int) $this->monitored_rentals,
            'average_score' => $this->average_score === null ? null : DrivingGradeRemarks::rounded((float) $this->average_score),
            'remarks' => DrivingGradeRemarks::forScore($this->average_score === null ? null : (float) $this->average_score),
            'latest_score' => $this->latest_score === null ? null : (int) $this->latest_score,
            'incomplete_grades' => (int) $this->incomplete_grades,
            'latest_sync_incomplete' => (bool) $this->latest_sync_incomplete,
            'harsh_events' => (int) $this->harsh_events];
    }
}
