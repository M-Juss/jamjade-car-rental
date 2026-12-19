<?php

use App\Http\Controllers\Web\Admin\BookingController;
use App\Http\Controllers\Web\Admin\BookingFeedbackController;
use App\Http\Controllers\Web\Admin\BookingGeofenceController;
use App\Http\Controllers\Web\Admin\CustomerController;
use App\Http\Controllers\Web\Admin\DashboardController;
use App\Http\Controllers\Web\Admin\DeliveryPricingController;
use App\Http\Controllers\Web\Admin\DocumentVerificationController;
use App\Http\Controllers\Web\Admin\FeePricingController;
use App\Http\Controllers\Web\Admin\GeofenceController;
use App\Http\Controllers\Web\Admin\LateReturnPricingController;
use App\Http\Controllers\Web\Admin\MaintenanceController;
use App\Http\Controllers\Web\Admin\PaymentController;
use App\Http\Controllers\Web\Admin\PersonnelController;
use App\Http\Controllers\Web\Admin\ReportController;
use App\Http\Controllers\Web\Admin\SelfDriveVerificationController;
use App\Http\Controllers\Web\Admin\VehicleConfigurationController;
use App\Http\Controllers\Web\Admin\VehicleController;
use Illuminate\Support\Facades\Route;

Route::get('/dashboard', DashboardController::class)
    ->middleware(['permission:view dashboard', 'role:owner|staff'])
    ->name('dashboard');

Route::get('/vehicle-options', [VehicleConfigurationController::class, 'options'])
    ->middleware('permission:manage vehicles|manage bookings|manage maintenance');
Route::middleware('permission:configure vehicles')->prefix('vehicle-configuration')->group(function () {
    Route::get('/', [VehicleConfigurationController::class, 'index']);
    Route::post('/', [VehicleConfigurationController::class, 'store']);
    Route::put('/{option}', [VehicleConfigurationController::class, 'update']);
    Route::delete('/{option}', [VehicleConfigurationController::class, 'destroy']);
});

Route::middleware('permission:manage vehicles')->group(function () {
    Route::get('/vehicles', [VehicleController::class, 'index'])->name('vehicles.index');
    Route::post('/vehicles', [VehicleController::class, 'store'])->middleware('permission:create vehicles')->name('vehicles.store');
    Route::get('/vehicles/{vehicle}', [VehicleController::class, 'show'])->name('vehicles.show');
    Route::get('/vehicles/{vehicle}/current-condition', [VehicleController::class, 'currentCondition'])->name('vehicles.current-condition');
    Route::get('/vehicles/{vehicle}/inspections', [VehicleController::class, 'inspectionHistory'])->name('vehicles.inspections.index');
    Route::get('/vehicles/{vehicle}/inspections/{inspection}', [VehicleController::class, 'inspection'])->name('vehicles.inspections.show');
    Route::post('/vehicles/{vehicle}/initial-condition', [VehicleController::class, 'storeInitialCondition'])->name('vehicles.initial-condition.store');
    Route::post('/vehicles/{vehicle}/condition-updates', [VehicleController::class, 'storeConditionUpdate'])->name('vehicles.condition-updates.store');
    Route::put('/vehicles/{vehicle}', [VehicleController::class, 'update'])->name('vehicles.update');
    Route::delete('/vehicles/{vehicle}', [VehicleController::class, 'destroy'])->middleware('permission:delete vehicles')->name('vehicles.destroy');
});

Route::middleware('permission:manage delivery pricing')->group(function () {
    Route::put('/fee-pricing', [FeePricingController::class, 'update']);
    Route::get('/late-return-pricing', [LateReturnPricingController::class, 'show']);
    Route::put('/late-return-pricing', [LateReturnPricingController::class, 'update']);
    Route::get('/delivery-pricing', [DeliveryPricingController::class, 'show']);
    Route::put('/delivery-pricing', [DeliveryPricingController::class, 'update']);
});
Route::middleware('permission:edit geofences')->group(function () {
    Route::post('/bookings/{booking}/monitoring-zones', [BookingGeofenceController::class, 'store']);
    Route::put('/bookings/{booking}/monitoring-zones/{zone}', [BookingGeofenceController::class, 'update']);
    Route::delete('/bookings/{booking}/monitoring-zones/{zone}', [BookingGeofenceController::class, 'destroy']);
    Route::post('/geofences', [GeofenceController::class, 'store'])->name('geofences.store');
    Route::put('/geofences/{geofence}', [GeofenceController::class, 'update'])->name('geofences.update');
    Route::post('/geofences/{geofence}/activate', [GeofenceController::class, 'activate'])->name('geofences.activate');
    Route::post('/geofences/{geofence}/deactivate', [GeofenceController::class, 'deactivate'])->name('geofences.deactivate');
    Route::delete('/geofences/{geofence}', [GeofenceController::class, 'destroy'])->name('geofences.destroy');
});

Route::middleware('permission:manage bookings')->group(function () {
    Route::post('/cash/payments/{payment}/receive', [PaymentController::class, 'receiveCash'])->middleware('role:owner|staff');
    Route::get('/bookings', [BookingController::class, 'index'])->name('bookings.index');
    Route::get('/bookings/drivers', [BookingController::class, 'drivers'])->name('bookings.drivers');
    Route::get('/bookings/{booking}', [BookingController::class, 'show'])->name('bookings.show');
    Route::post('/bookings/{booking}/confirm', [BookingController::class, 'confirm'])->name('bookings.confirm');
    Route::post('/bookings/{booking}/reject', [BookingController::class, 'reject'])->name('bookings.reject');
    Route::post('/bookings/{booking}/cancel', [BookingController::class, 'cancel'])->name('bookings.cancel');
    Route::post('/bookings/{booking}/no-show', [BookingController::class, 'noShow']);
    Route::post('/bookings/{booking}/refund-review', [BookingController::class, 'reviewRefund'])->middleware('role:owner|staff');
    Route::post('/bookings/{booking}/record-refund', [BookingController::class, 'recordRefund'])->middleware('role:owner|staff');
    Route::post('/bookings/{booking}/start', [BookingController::class, 'start'])->name('bookings.start');
    Route::post('/bookings/{booking}/telematics-setup/start', [BookingController::class, 'startTelematicsHandover'])->name('bookings.telematics-setup.start');
    Route::post('/bookings/{booking}/receive-vehicle', [BookingController::class, 'receiveVehicle']);
    Route::post('/bookings/{booking}/return-follow-up', [BookingController::class, 'returnFollowUp']);
    Route::post('/bookings/{booking}/review-late-charge', [BookingController::class, 'reviewLateCharge']);
    Route::post('/bookings/{booking}/complete', [BookingController::class, 'complete'])->name('bookings.complete');
    Route::get('/bookings/{booking}/readiness', [BookingController::class, 'readiness'])->name('bookings.readiness');
    Route::post('/bookings/{booking}/outgoing-inspection', [BookingController::class, 'outgoing'])->name('bookings.outgoing-inspection');
    Route::post('/bookings/{booking}/outgoing-inspection-handover', [BookingController::class, 'outgoingAndHandover'])->name('bookings.outgoing-inspection-handover');
    Route::post('/bookings/{booking}/incoming-inspection', [BookingController::class, 'incoming'])->name('bookings.incoming-inspection');
    Route::post('/bookings/{booking}/additional-charges', [BookingController::class, 'charges'])->name('bookings.additional-charges');
    Route::put('/bookings/{booking}/additional-charges/{charge}', [BookingController::class, 'updateCharge'])->whereNumber('charge');
    Route::delete('/bookings/{booking}/additional-charges/{charge}', [BookingController::class, 'deleteCharge'])->whereNumber('charge');
    Route::post('/bookings/{booking}/finalize-return', [BookingController::class, 'finalizeReturn'])->name('bookings.finalize-return');
    Route::post('/bookings/{booking}/assign-driver', [BookingController::class, 'assignDriver'])->name('bookings.assign-driver');
    Route::post('/bookings/{booking}/resend-confirmation-email', [BookingController::class, 'resendConfirmationEmail'])
        ->middleware('role:owner')
        ->name('bookings.resend-confirmation-email');
});

Route::middleware('permission:manage maintenance')->group(function () {
    Route::get('/maintenance', [MaintenanceController::class, 'index'])->name('maintenance.index');
    Route::get('/maintenance/summary', [MaintenanceController::class, 'summary'])->name('maintenance.summary');
    Route::get('/maintenance/vehicles', [MaintenanceController::class, 'vehicles'])->name('maintenance.vehicles');
    Route::post('/maintenance', [MaintenanceController::class, 'schedule'])->name('maintenance.store');
    Route::get('/maintenance/{maintenanceRecord}', [MaintenanceController::class, 'show'])->name('maintenance.show');
    Route::post('/maintenance/{maintenanceRecord}/start', [MaintenanceController::class, 'start'])->name('maintenance.start');
    Route::put('/maintenance/{maintenanceRecord}/reschedule', [MaintenanceController::class, 'reschedule'])->name('maintenance.reschedule');
    Route::post('/maintenance/{maintenanceRecord}/complete', [MaintenanceController::class, 'complete'])->name('maintenance.complete');
    Route::post('/maintenance/{maintenanceRecord}/cancel', [MaintenanceController::class, 'cancel'])->name('maintenance.cancel');
    Route::get('/maintenance/{maintenanceRecord}/completion-condition', [MaintenanceController::class, 'conditionForCompletion'])->name('maintenance.completion-condition.show');
    Route::post('/maintenance/{maintenanceRecord}/completion-condition', [MaintenanceController::class, 'storeConditionForCompletion'])->name('maintenance.completion-condition.store');
    Route::post('/maintenance/{maintenanceRecord}/condition', [MaintenanceController::class, 'linkCondition'])->name('maintenance.condition');
    Route::get('/maintenance-plans', [MaintenanceController::class, 'plans'])->name('maintenance-plans.index');
    Route::get('/vehicles/{vehicle}/maintenance-plans', [MaintenanceController::class, 'vehiclePlans'])->name('vehicles.maintenance-plans.index');
    Route::post('/maintenance-plans', [MaintenanceController::class, 'storePlan'])->middleware('permission:manage maintenance plans')->name('maintenance-plans.store');
    Route::put('/maintenance-plans/{plan}', [MaintenanceController::class, 'updatePlan'])->middleware('permission:manage maintenance plans')->name('maintenance-plans.update');
    Route::delete('/maintenance-plans/{plan}', [MaintenanceController::class, 'deletePlan'])->middleware('permission:manage maintenance plans')->name('maintenance-plans.destroy');
});

Route::middleware('permission:manage customers')->group(function () {
    Route::get('/customers', [CustomerController::class, 'index'])->name('customers.index');
    Route::get('/customers/{customer}', [CustomerController::class, 'show'])->name('customers.show');
});

Route::middleware('permission:view reports')->group(function () {
    Route::get('/reports/customers/{customer}/feedback', [BookingFeedbackController::class, 'index'])->whereNumber('customer')->withTrashed();
    Route::put('/feedback/{feedback}/featured', [BookingFeedbackController::class, 'update'])->whereNumber('feedback')->middleware('role:owner');
    Route::get('/reports', [ReportController::class, 'index'])->name('reports.index');
    Route::get('/reports/csv', [ReportController::class, 'csv'])->name('reports.csv');
    Route::get('/reports/pdf', [ReportController::class, 'pdf'])->middleware('permission:view financial reports')->name('reports.pdf');
    Route::get('/reports/excel', [ReportController::class, 'excel'])->middleware('permission:view financial reports')->name('reports.excel');
});

Route::get('/payments', [PaymentController::class, 'index'])
    ->middleware('permission:manage payments')
    ->name('payments.index');

Route::middleware('permission:review documents')->group(function () {
    Route::get('/self-drive-verification/customers', [SelfDriveVerificationController::class, 'index'])->name('self-drive-verification.index');
    Route::get('/self-drive-verification/customers/{customer}', [SelfDriveVerificationController::class, 'show'])->name('self-drive-verification.show');
    Route::get('/document-verification', [DocumentVerificationController::class, 'index'])->name('documents.index');
    Route::post('/document-verification/{document}/approve', [DocumentVerificationController::class, 'approve'])->name('documents.approve');
    Route::post('/document-verification/{document}/reject', [DocumentVerificationController::class, 'reject'])->name('documents.reject');
});
Route::prefix('personnel')->name('personnel.')->middleware('permission:view personnel')->group(function () {
    Route::get('/', [PersonnelController::class, 'index'])->name('index');
    Route::post('/users', [PersonnelController::class, 'store'])->middleware('permission:manage personnel')->name('users.store');
    Route::put('/users/{user}', [PersonnelController::class, 'update'])->middleware('permission:manage personnel')->name('users.update');
    Route::post('/users/{user}/photo', [PersonnelController::class, 'uploadPhoto'])->middleware('permission:manage personnel')->name('users.photo.upload');
    Route::delete('/users/{user}/photo', [PersonnelController::class, 'deletePhoto'])->middleware('permission:manage personnel')->name('users.photo.delete');
    Route::delete('/users/{user}', [PersonnelController::class, 'destroy'])->middleware('permission:manage personnel')->name('users.destroy');
});
