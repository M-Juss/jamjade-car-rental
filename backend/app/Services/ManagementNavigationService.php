<?php

namespace App\Services;

use App\Enums\BookingStatus;
use App\Enums\MaintenanceRecordStatus;
use App\Models\Booking;
use App\Models\CustomerDocument;
use App\Models\User;
use App\Models\VehicleMaintenanceRecord;

class ManagementNavigationService
{
    public function counts(User $user): array
    {
        $counts = ['bookings' => null, 'verification' => null, 'fleet' => null, 'maintenance' => null];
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

        if ($user->can('manage maintenance')) {
            // Matches the Maintenance page's Scheduled & Active tab.
            $counts['maintenance'] = VehicleMaintenanceRecord::whereIn('status', [
                MaintenanceRecordStatus::Scheduled, MaintenanceRecordStatus::InProgress,
            ])->count();
        }

        return $counts;
    }
}
