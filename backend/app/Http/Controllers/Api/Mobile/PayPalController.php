<?php

namespace App\Http\Controllers\Api\Mobile;

use App\Http\Controllers\Controller;
use App\Http\Requests\Payment\AbandonPayPalOrderRequest;
use App\Http\Requests\Payment\CreatePayPalBalanceOrderRequest;
use App\Http\Requests\Payment\CreatePayPalOrderRequest;
use App\Http\Requests\Payment\RevisePayPalOrderRequest;
use App\Http\Resources\BookingResource;
use App\Services\PayPalCheckoutService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PayPalController extends Controller
{
    use ApiResponseTrait;

    public function __construct(private readonly PayPalCheckoutService $payPalCheckoutService) {}

    public function createOrder(CreatePayPalOrderRequest $request): JsonResponse
    {
        $checkout = $this->payPalCheckoutService->createOrder(
            $request->user(),
            $request->validated()
        );

        return $this->created('PayPal order created successfully.', $checkout);
    }

    public function reviseOrder(RevisePayPalOrderRequest $request, string $booking): JsonResponse
    {
        return $this->created('PayPal order created successfully.', $this->payPalCheckoutService->createOrder(
            $request->user(), $request->validated(), $booking
        ));
    }

    public function captureOrder(Request $request, string $orderId): JsonResponse
    {
        $booking = $this->payPalCheckoutService->captureOrder(
            $request->user(),
            $orderId
        );

        return $this->success(
            'PayPal payment captured successfully.',
            new BookingResource($booking)
        );
    }

    public function createBalanceOrder(CreatePayPalBalanceOrderRequest $request, string $booking): JsonResponse
    {
        $checkout = $this->payPalCheckoutService->createBalanceOrder(
            $request->user(),
            $booking,
            $request->validated()
        );

        return $this->created('Remaining balance PayPal order created successfully.', $checkout);
    }

    public function createDriverOutstandingOrder(CreatePayPalBalanceOrderRequest $request, string $booking): JsonResponse
    {
        $checkout = $this->payPalCheckoutService->createDriverOutstandingOrder(
            $request->user(), $booking, $request->validated()
        );

        return $this->created('Driver outstanding-balance PayPal order created successfully.', $checkout);
    }

    public function abandonOrder(AbandonPayPalOrderRequest $request, string $orderId): JsonResponse
    {
        $this->payPalCheckoutService->abandonOrder($request->user(), $orderId, $request->boolean('cancel_unpaid_booking'));

        return $this->success('PayPal checkout abandoned successfully.');
    }
}
