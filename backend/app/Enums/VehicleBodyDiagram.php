<?php

namespace App\Enums;

enum VehicleBodyDiagram: string
{
    case Car = 'car';
    case Van = 'van';

    public static function forSeats(int $seats): self
    {
        return $seats >= 10 ? self::Van : self::Car;
    }
}
