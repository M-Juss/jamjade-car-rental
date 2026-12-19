<?php

use App\Http\Controllers\Web\Admin\BookingController;
use App\Http\Controllers\Web\Admin\FleetBroadcastAuthController;
use App\Http\Controllers\Web\Admin\FleetTrackerController;
use App\Http\Controllers\Web\Admin\GeofenceController;
use App\Http\Controllers\Web\Admin\ManagementNavigationController;
use App\Http\Controllers\Web\Admin\OperationalErrorController;
use Illuminate\Support\Facades\Route;

Route::get('/navigation-counts', ManagementNavigationController::class)->name('navigation-counts');

Route::post('/broadcasting/auth', FleetBroadcastAuthController::class)
    ->middleware('permission:view fleet tracker')->name('fleet.broadcasting.auth');

Route::middleware('permission:manage geofences')->get('/geofences', [GeofenceController::class, 'index'])->name('geofences.index');
if ($portal !== 'staff') {
    Route::get('/errors', [OperationalErrorController::class, 'index'])->middleware('permission:view activity log');
}
Route::middleware('permission:view driving analysis')->group(function () {
    Route::get('/driving-analysis/grading', [BookingController::class, 'drivingGrading'])->middleware('permission:view fleet tracker');
    Route::get('/driving-analysis/bookings/{booking}', [BookingController::class, 'analysisBooking'])->whereNumber('booking')->name('driving-analysis.booking');
    Route::get('/driving-analysis', [BookingController::class, 'drivingAnalysisIndex'])
        ->middleware('permission:view fleet tracker')->name('driving-analysis.index');
    Route::get('/driving-analysis/operators', [BookingController::class, 'drivingOperators'])
        ->middleware('permission:view fleet tracker')->name('driving-analysis.operators');
    Route::get('/bookings/{booking}/driving-analysis', [BookingController::class, 'drivingAnalysis'])
        ->middleware('permission:view fleet tracker')->name('bookings.driving-analysis');
});

Route::get('/fleet-tracker/{booking}/location-address', [FleetTrackerController::class, 'address'])
    ->middleware(['permission:view fleet tracker', 'throttle:60,1'])->name('fleet-tracker.address');

Route::get('/fleet-tracker/{booking}/motion-monitoring', [FleetTrackerController::class, 'motion'])
    ->middleware('permission:view fleet tracker')->name('fleet-tracker.motion');

Route::get('/fleet-tracker', [FleetTrackerController::class, 'index'])
    ->middleware('permission:view fleet tracker')
    ->name('fleet-tracker.index');
