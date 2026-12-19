<?php

use App\Http\Controllers\Web\Admin\DriveMonitoringController;
use App\Http\Controllers\Web\Admin\ModelExplorerController;
use App\Http\Controllers\Web\Admin\RcAnnotationController;
use App\Http\Controllers\Web\Admin\RcDemoInferenceController;
use App\Http\Controllers\Web\Admin\RcManeuverComparisonController;
use App\Http\Controllers\Web\Admin\RcModelTrainingController;
use App\Http\Controllers\Web\Admin\RcNativeRecordingController;
use App\Http\Controllers\Web\Admin\RcProcessingRunController;
use App\Http\Controllers\Web\Admin\RcResearchController;
use Illuminate\Support\Facades\Route;

Route::middleware(['role:admin', 'permission:view research', 'throttle:60,1'])->prefix('rc-research')->name('rc-research.')->group(function () {
    Route::get('/model-versions', [RcModelTrainingController::class, 'index'])->name('model-versions.index');
    Route::get('/model-versions/training-sources', [RcModelTrainingController::class, 'sources'])->name('model-versions.training-sources');
    Route::get('/model-versions/recordings', [RcModelTrainingController::class, 'recordings'])->name('model-versions.recordings');
    Route::post('/model-versions', [RcModelTrainingController::class, 'store'])->middleware('throttle:6,1')->name('model-versions.store');
    Route::post('/model-versions/activate', [RcModelTrainingController::class, 'activate'])->name('model-versions.activate');
    Route::get('/model-explorer/{example?}', ModelExplorerController::class)->where('example', '[0-9]{1,3}')->name('model-explorer');
    Route::get('/model-explorer/maneuvers', [RcManeuverComparisonController::class, 'index'])->name('maneuvers.index');
    Route::get('/model-explorer/maneuvers/{recording}/{annotation}/{index}', [RcManeuverComparisonController::class, 'signal'])
        ->whereUuid(['recording', 'annotation'])->where('index', '[0-9]{1,2}')->name('maneuvers.signal');
    Route::put('/model-explorer/maneuvers/{recording}/contact', [RcManeuverComparisonController::class, 'saveContact'])
        ->whereUuid('recording')->name('maneuvers.contact');
    Route::get('/drive-monitoring/sessions', [DriveMonitoringController::class, 'index'])->name('drive-monitoring.index');
    Route::get('/drive-monitoring/sessions/{session}', [DriveMonitoringController::class, 'show'])
        ->whereUuid('session')->name('drive-monitoring.show');
    Route::post('/demo/inference', RcDemoInferenceController::class)->name('demo.inference');
    Route::get('/native-recordings/{recording}/annotations', [RcAnnotationController::class, 'show'])->whereUuid('recording')->name('annotations.show');
    Route::post('/native-recordings/{recording}/annotations', [RcAnnotationController::class, 'store'])->middleware('throttle:10,1')->whereUuid('recording')->name('annotations.store');
    Route::get('/native-recordings/{recording}/annotations/history', [RcAnnotationController::class, 'history'])->whereUuid('recording')->name('annotations.history');
    Route::get('/native-recordings/{recording}/annotations/{revision}', [RcAnnotationController::class, 'revision'])->whereUuid(['recording', 'revision'])->name('annotations.revision');
    Route::get('/native-recordings/{recording}/reference-runs', [RcProcessingRunController::class, 'references'])->whereUuid('recording')->name('processing.references');
    Route::get('/native-recordings/{recording}/processing-runs', [RcProcessingRunController::class, 'index'])->whereUuid('recording')->name('processing.index');
    Route::post('/native-recordings/{recording}/processing-runs', [RcProcessingRunController::class, 'store'])->middleware('throttle:10,1')->whereUuid('recording')->name('processing.store');
    Route::get('/native-recordings/{recording}/processing-runs/{run}', [RcProcessingRunController::class, 'show'])->whereUuid(['recording', 'run'])->name('processing.show');
    Route::get('/native-recordings', [RcNativeRecordingController::class, 'index'])->name('native.index');
    Route::get('/native-recordings/{recording}', [RcNativeRecordingController::class, 'show'])->whereUuid('recording')->name('native.show');
    Route::get('/native-recordings/{recording}/window', [RcNativeRecordingController::class, 'window'])->whereUuid('recording')->name('native.window');
    Route::get('/trials', [RcResearchController::class, 'index'])->name('trials.index');
    Route::get('/trials/{trial}', [RcResearchController::class, 'show'])->whereUuid('trial')->name('trials.show');
});
