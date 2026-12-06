<?php

namespace App\Enums;

enum VehicleBodyDiagram: string
{
    case Car = 'car';
    case Van = 'van';

    public static function forVehicleType(?string $vehicleType, int $seats): self
    {
        return match (strtolower(trim($vehicleType ?? ''))) {
            'sedan', 'suv' => self::Car,
            'van' => self::Van,
            default => $seats >= 10 ? self::Van : self::Car,
        };
    }
}
