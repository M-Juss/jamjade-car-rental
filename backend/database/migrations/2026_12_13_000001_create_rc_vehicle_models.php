<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rc_vehicle_models', function (Blueprint $table) {
            $table->foreignId('vehicle_id')->primary()->constrained()->restrictOnDelete();
            $table->foreignUuid('model_version_id')->constrained('rc_model_versions')->restrictOnDelete();
            $table->foreignId('assigned_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rc_vehicle_models');
    }
};
