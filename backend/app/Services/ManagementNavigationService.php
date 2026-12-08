<?php

namespace App\Services;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\CustomerDocument;
use App\Models\User;

class ManagementNavigationService
{
    public function counts(User $user): array
    {
        $counts = ['bookings' => null, 'verification' => null, 'fleet' => null];
        if ($user->can('manage bookings')) {
            $counts['bookings'] = Booking::where('status', 'pending')->count();
        }

        if ($user->can('review documents')) {
            $counts['verification'] = CustomerDocument::whereIn('document_type', CustomerDocument::REQUIRED_SELF_DRIVE_DOCUMENTS)
                ->where('status', 'pending')
                ->whereHas('user', fn ($query) => $query->role('customer'))->count();
        }

        if ($user->can('view fleet tracker')) {
            $counts['fleet'] = Booking::where('status', BookingStatus::Ongoing)->count();
        }

        return $counts;
    }
}
