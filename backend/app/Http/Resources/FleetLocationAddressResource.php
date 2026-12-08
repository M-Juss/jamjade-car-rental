<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FleetLocationAddressResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'address' => $this->resource['address'],
            'location' => $this->resource['location'],
            'locationAt' => $this->resource['locationAt'],
            'attribution' => $this->resource['attribution'],
            'retryAfterSeconds' => $this->resource['retryAfterSeconds'],
        ];
    }
}
