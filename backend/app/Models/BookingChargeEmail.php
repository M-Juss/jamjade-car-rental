<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BookingChargeEmail extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['context' => 'encrypted:array', 'retry_at' => 'datetime', 'sent_at' => 'datetime'];
    }
}
