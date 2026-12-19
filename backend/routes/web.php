<?php

use App\Http\Controllers\Web\Admin\AuthController;
use App\Http\Controllers\Web\PayPalRedirectController;
use Illuminate\Support\Facades\Route;

Route::get('/paypal/return/{target?}', [PayPalRedirectController::class, 'return'])
    ->name('paypal.return');
Route::get('/paypal/cancel/{target?}', [PayPalRedirectController::class, 'cancel'])
    ->name('paypal.cancel');

Route::get('/', function () {
    return view('welcome');
});

Route::prefix('api/management/auth')->name('management.auth.')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('throttle:account-login')->name('login');

    Route::middleware(['auth', 'active_management'])->group(function () {
        Route::get('/me', [AuthController::class, 'me'])->name('me');
        Route::post('/logout', [AuthController::class, 'logout'])->name('logout');
    });
});

foreach (['owner', 'admin', 'staff'] as $portal) {
    Route::prefix('api/management/'.$portal)->name($portal.'.')
        ->middleware(['auth', 'active_management', 'management_portal:'.$portal])
        ->group(function () use ($portal) {
            require __DIR__.'/management/monitoring.php';

            if ($portal === 'admin') {
                require __DIR__.'/management/research.php';
            } else {
                require __DIR__.'/management/business.php';
            }

            if ($portal === 'owner') {
                require __DIR__.'/management/owner.php';
            }
        });
}
