<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rc_native_recordings', function (Blueprint $table) {
            $table->unsignedSmallInteger('protocol_version')->default(2);
            $table->string('source', 64)->default('android_sensor_manager_v2');
        });
    }

    public function down(): void
    {
        Schema::table('rc_native_recordings', fn (Blueprint $table) => $table->dropColumn(['protocol_version', 'source']));
    }
};
