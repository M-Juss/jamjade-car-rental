<?php

use App\Http\Controllers\Web\Admin\AdminInvitationController;
use App\Http\Controllers\Web\Admin\OwnerProfileController;
use App\Http\Controllers\Web\Admin\PersonnelController;
use Illuminate\Support\Facades\Route;

Route::prefix('admins')->middleware('throttle:20,1')->group(function () {
    Route::get('/', [AdminInvitationController::class, 'index']);
    Route::post('/users', [PersonnelController::class, 'storeAdmin']);
    Route::delete('/invitations/{invitation}', [AdminInvitationController::class, 'cancel']);
    Route::post('/{user}/revoke', [AdminInvitationController::class, 'revoke']);
});

Route::prefix('owner-profile')->middleware('throttle:10,1')->group(function () {
    Route::post('/email', [OwnerProfileController::class, 'requestEmail'])->middleware('throttle:owner-email-code');
    Route::post('/email/confirm', [OwnerProfileController::class, 'confirmEmail']);
    Route::post('/password', [OwnerProfileController::class, 'password']);
});
