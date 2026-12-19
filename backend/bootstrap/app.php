<?php

use App\Http\Middleware\EnsureManagementPortal;
use App\Http\Middleware\EnsureManagementUserIsActive;
use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\RecordBusinessFailure;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Spatie\Permission\Middleware\RoleOrPermissionMiddleware;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // The local HTTPS tunnel forwards requests to Laravel over loopback HTTP.
        $middleware->trustProxies(
            at: ['127.0.0.1', '::1'],
            headers: Request::HEADER_X_FORWARDED_PROTO,
        );

        $middleware->statefulApi();
        $middleware->appendToGroup('web', RecordBusinessFailure::class);
        $middleware->appendToGroup('api', RecordBusinessFailure::class);
        // Native recording hashes bind exact UTF-8 bytes, including the final NDJSON newline.
        $middleware->trimStrings(except: [
            fn (Request $request) => $request->is('api/mobile/rc-research/native-recordings*')
                || $request->is('api/mobile/register/verify'),
        ]);
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : route('login'));

        $middleware->alias([
            'active_management' => EnsureManagementUserIsActive::class,
            'management_portal' => EnsureManagementPortal::class,
            'active_user' => EnsureUserIsActive::class,
            'role' => RoleMiddleware::class,
            'permission' => PermissionMiddleware::class,
            'role_or_permission' => RoleOrPermissionMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (HttpExceptionInterface $exception, Request $request) {
            if ($request->expectsJson() && $exception->getStatusCode() === 429
                && $request->is('api/management/auth/login', 'api/management/owner/owner-profile/*', 'api/mobile/login', 'api/mobile/register*', 'api/mobile/password-reset*')) {
                return response()->json([
                    'success' => false,
                    'message' => 'Too many attempts. Try again later.',
                ], 429, $exception->getHeaders());
            }

            return null;
        });

        $exceptions->render(function (ValidationException $exception, Request $request) {
            if ($request->expectsJson()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Validation failed.',
                    'errors' => $exception->errors(),
                ], 422);
            }

            return null;
        });
    })->create();
