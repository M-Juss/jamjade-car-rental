<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rc_model_versions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('name', 80);
            $table->string('state', 16)->default('queued');
            $table->char('recipe_sha256', 64);
            $table->longText('selection');
            $table->char('dataset_sha256', 64);
            $table->char('model_sha256', 64)->nullable()->index();
            $table->char('runtime_sha256', 64)->nullable();
            $table->string('artifact_path')->nullable();
            $table->longText('metrics')->nullable();
            $table->string('error', 240)->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'state']);
        });
        Schema::create('rc_model_state', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
            $table->foreignUuid('active_version_id')->nullable()->constrained('rc_model_versions')->restrictOnDelete();
            $table->unsignedInteger('revision')->default(0);
            $table->timestamps();
        });
        DB::table('rc_model_state')->insert(['id' => 1, 'revision' => 0, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function down(): void
    {
        Schema::dropIfExists('rc_model_state');
        Schema::dropIfExists('rc_model_versions');
    }
};
