<?php

namespace App\Http\Controllers\Api\Mobile;

use App\Http\Controllers\Controller;
use App\Http\Requests\Payment\CreateBookingPaymentRequest;
use App\Http\Resources\CashPaymentResource;
use App\Models\Payment;
use App\Services\CashPaymentService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CashPaymentController extends Controller
{
    use ApiResponseTrait;

    public function create(CreateBookingPaymentRequest $request, CashPaymentService $service, ?string $booking = null): JsonResponse
    {
        return $this->created('Awaiting cash payment.', new CashPaymentResource($service->createBooking($request->user(), $request->validated(), $booking)));
    }

    public function balance(Request $request, string $booking, CashPaymentService $service): JsonResponse
    {
        return $this->created('Awaiting cash payment.', new CashPaymentResource($service->requestBalance($request->user(), $booking)));
    }

    public function driverBalance(Request $request, string $booking, CashPaymentService $service): JsonResponse
    {
        return $this->created('Awaiting cash payment.', new CashPaymentResource($service->requestBalance($request->user(), $booking, true)));
    }

    public function cancel(Request $request, Payment $payment, CashPaymentService $service): JsonResponse
    {
        $service->cancel($payment, $request->user());

        return $this->success('Cash request cancelled.');
    }
}
