<?php

namespace App\Http\Middleware;

use App\Support\ManagementAccess;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureManagementUserIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && ! $user->is_active) {
            Auth::guard('web')->logout();

            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->json([
                'success' => false,
                'message' => 'Your account is inactive. Contact the owner to restore access.',
                'data' => null,
            ], 403);
        }

        if ($user && ManagementAccess::role($user) === null) {
            return response()->json([
                'success' => false,
                'message' => 'This account does not have management web access.',
                'data' => null,
            ], 403);
        }

        return $next($request);
    }
}
