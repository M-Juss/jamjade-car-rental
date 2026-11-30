<?php

namespace App\Services;

use App\Exceptions\LicenseOcrUnavailableException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Process;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class LicenseOcrService
{
    /** @return array{document_number: ?string, expires_at: ?string, full_name: ?string, address: ?string} */
    public function extract(UploadedFile $image, bool $deleteAfter = true): array
    {
        // PHP owns this private request upload; no persistent or public copy is made.
        $path = $image->getRealPath();
        try {
            $result = Process::timeout(config('ocr.timeout'))
                ->env(['OMP_THREAD_LIMIT' => '1'])
                ->run([(string) config('ocr.binary'), $path, 'stdout', '-l', 'eng', '--psm', '6']);
            if (! $result->successful()) {
                throw new RuntimeException;
            }

            return $this->parse($result->output());
        } catch (Throwable) {
            // Never propagate process output, document text or filenames into logs/errors.
            throw new LicenseOcrUnavailableException('License reading is unavailable. Please try again later.');
        } finally {
            if ($deleteAfter && is_string($path) && is_file($path)) {
                unlink($path);
            }
        }
    }

    public function assertComplete(array $fields, string $errorField = 'document'): void
    {
        $labels = [
            'full_name' => 'name', 'address' => 'address',
            'document_number' => 'license number', 'expires_at' => 'expiration date',
        ];
        $missing = array_values(array_filter($labels, fn ($label, $key) => blank($fields[$key] ?? null), ARRAY_FILTER_USE_BOTH));
        if ($missing !== []) {
            throw ValidationException::withMessages([
                $errorField => ['Could not read '.implode(', ', $missing).'. Retake the license front or choose a clearer image.'],
            ]);
        }
    }

    /** @return array{document_number: ?string, expires_at: ?string, full_name: ?string, address: ?string} */
    public function parse(string $text): array
    {
        $text = strtoupper(str_replace(["\r\n", "\r"], "\n", $text));
        // Extraction is intentionally narrower than submission validation: uncertain values stay editable/manual.
        preg_match_all('/(?<![A-Z0-9])([A-Z][0-9]{2})\h*[-–]\h*([0-9]{2})\h*[-–]\h*([0-9]{6})(?![A-Z0-9])/', $text, $numbers, PREG_SET_ORDER);
        $numbers = array_values(array_unique(array_map(fn ($match) => "$match[1]-$match[2]-$match[3]", $numbers)));
        preg_match_all('/\b(?:EXPIRATION\h+DATE|EXPIRY\h+DATE|VALID\h+UNTIL)\h*[:\-]?\s*(\d{4})[-\/]([0-9]{2})[-\/]([0-9]{2})(?![0-9])/', $text, $dates, PREG_SET_ORDER);
        $dates = array_values(array_unique(array_filter(array_map(function ($match) {
            return checkdate((int) $match[2], (int) $match[3], (int) $match[1])
                ? "$match[1]-$match[2]-$match[3]" : null;
        }, $dates))));

        return [
            'document_number' => count($numbers) === 1 ? $numbers[0] : null,
            'expires_at' => count($dates) === 1 ? $dates[0] : null,
            'full_name' => $this->labelledText($text, '(?:LAST NAME,?\h*FIRST NAME,?\h*(?:MIDDLE NAME|MIDDLE INITIAL)|FULL NAME|NAME)', 1, 200),
            'address' => $this->labelledText($text, 'ADDRESS', 3, 500),
        ];
    }

    private function labelledText(string $text, string $label, int $maxLines, int $maxLength): ?string
    {
        $lines = explode("\n", $text);
        $candidates = [];
        $boundary = '(?:ADDRESS|NATIONALITY|SEX|DATE OF BIRTH|BIRTH DATE|HEIGHT|WEIGHT|LICENSE (?:NO\\.?|NUMBER)|EXPIRATION DATE|EXPIRY DATE|VALID UNTIL|BLOOD TYPE|RESTRICTIONS?|CONDITIONS?|DL CODES?|EYES? COLOR|SIGNATURE|(?:LAST|FIRST|MIDDLE|FULL) NAME|NAME)';
        foreach ($lines as $index => $line) {
            if (! preg_match('/^\h*'.$label.'\h*(?:[:\-]\h*|$)(.*)$/u', $line, $match)) {
                continue;
            }
            $parts = [];
            $value = trim($match[1]);
            if ($value !== '') {
                $parts[] = $value;
            }
            for ($next = $index + 1; count($parts) < $maxLines && $next < count($lines); $next++) {
                $value = trim($lines[$next]);
                if ($value === '' || preg_match('/\b'.$boundary.'\b/u', $value)) {
                    break;
                }
                $parts[] = $value;
            }
            $value = implode(' ', $parts);
            // Do not collect adjacent field labels or truncate uncertain identity data.
            if ($value !== '' && mb_strlen($value) <= $maxLength
                && preg_match('/\p{L}/u', $value)
                && ! preg_match('/\b'.$boundary.'\b/u', $value)
                && ($label === 'ADDRESS' || ! preg_match('/[0-9]/', $value))) {
                $candidates[] = $value;
            }
        }
        $candidates = array_values(array_unique($candidates));

        return count($candidates) === 1 ? $candidates[0] : null;
    }
}
