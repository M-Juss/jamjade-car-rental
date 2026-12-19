<?php

namespace App\Http\Middleware;

use App\Support\ManagementAccess;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureManagementPortal
{
    public function handle(Request $request, Closure $next, string $portal): Response
    {
        abort_unless($request->user() && ManagementAccess::role($request->user()) === $portal, 403,
            'This account cannot access this management portal.');

        return $next($request);
    }
}
