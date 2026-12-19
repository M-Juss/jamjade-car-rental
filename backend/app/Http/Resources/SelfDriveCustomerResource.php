<?php

namespace App\Http\Resources;

use App\Models\CustomerDocument;
use App\Services\SelfDriveVerificationService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SelfDriveCustomerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $summary = app(SelfDriveVerificationService::class)->summary($this->resource);

        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'contactNumber' => $this->phone_number,
            'createdAt' => $this->created_at?->toISOString(),
            'registeredDetails' => $this->when($request->routeIs('owner.self-drive-verification.show', 'staff.self-drive-verification.show'), fn () => [
                'name' => $this->name,
                'age' => $this->customerProfile?->birthdate?->age,
                'dateOfBirth' => $this->customerProfile?->birthdate?->format('M j, Y'),
                'address' => $this->customerProfile?->address,
            ]),
            'emergencyContacts' => $this->whenLoaded('emergencyContacts', fn () => $this->emergencyContacts->map(fn ($contact) => [
                'name' => $contact->name,
                'relationship' => $contact->relationship,
                'phoneNumber' => $contact->phone_number,
            ])->values()),
            ...$summary,
            'documents' => $this->when($request->routeIs('owner.self-drive-verification.show', 'staff.self-drive-verification.show'), fn () => collect(CustomerDocument::requiredSelfDriveDocumentsFor($this->resource))
                ->map(fn (string $type) => [
                    'type' => $type,
                    'document' => $this->documents->firstWhere('document_type', $type)
                        ? new DocumentResource($this->documents->firstWhere('document_type', $type))
                        : null,
                ])->values()),
        ];
    }
}
