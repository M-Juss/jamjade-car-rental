<?php

namespace App\Http\Controllers\Api\Mobile;

use App\Exceptions\LicenseOcrUnavailableException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Document\ExtractLicenseRequest;
use App\Services\LicenseOcrService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\JsonResponse;

class LicenseOcrController extends Controller
{
    use ApiResponseTrait;

    public function __invoke(ExtractLicenseRequest $request, LicenseOcrService $ocr): JsonResponse
    {
        try {
            $fields = $ocr->extract($request->file('document'));
            $ocr->assertComplete($fields);
            $response = $this->success('Review the suggested license details.', [
                'fields' => $fields,
            ]);
        } catch (LicenseOcrUnavailableException) {
            $response = $this->error('License reading is unavailable. Please try again later.', status: 503);
        }

        return $response->header('Cache-Control', 'private, no-store');
    }
}
