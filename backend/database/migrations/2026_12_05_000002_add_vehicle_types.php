<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vehicles', fn (Blueprint $table) => $table->string('vehicle_type', 40)->nullable());
        foreach (['Sedan', 'SUV', 'Van'] as $name) {
            DB::table('vehicle_configuration_options')->insertOrIgnore([
                'section' => 'vehicle_type', 'key' => 'vehicle_type_'.strtolower($name), 'name' => $name,
                'normalized_name' => strtolower($name), 'previous_names' => '[]', 'is_active' => true,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('vehicles', fn (Blueprint $table) => $table->dropColumn('vehicle_type'));
        DB::table('vehicle_configuration_options')->where('section', 'vehicle_type')->delete();
    }
};
