<?php

namespace App\Services;

use App\Exceptions\LicenseOcrUnavailableException;
use App\Support\LicenseOcrLayoutParser;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Process;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class LicenseOcrService
{
    /** @return array{document_number: ?string, expires_at: ?string, full_name: ?string, address: ?string, dl_codes: ?string} */
    public function extract(UploadedFile $image, bool $deleteAfter = true): array
    {
        // PHP owns this private request upload; no persistent or public copy is made.
        $path = $image->getRealPath();
        try {
            $deadline = microtime(true) + (int) config('ocr.timeout');
            $result = Process::timeout(config('ocr.timeout'))
                ->env(['OMP_THREAD_LIMIT' => '1'])
                ->run([(string) config('ocr.binary'), $path, 'stdout', '-l', 'eng', '--psm', '6']);
            if (! $result->successful()) {
                throw new RuntimeException;
            }

            $candidates = $this->textCandidates($result->output());
            $fields = $this->uniqueFields($candidates);
            if (! in_array(null, array_diff_key($fields, ['dl_codes' => true]), true)) {
                return $this->readCodes($path, $fields, $candidates['dl_codes'], $deadline);
            }

            // One layout-aware retry shares the original request's processing budget.
            $remaining = (int) floor($deadline - microtime(true));
            if ($remaining < 1) {
                throw new RuntimeException;
            }
            $layout = Process::timeout($remaining)
                ->env(['OMP_THREAD_LIMIT' => '1'])
                ->run([(string) config('ocr.binary'), $path, 'stdout', '-l', 'eng', '--psm', '6', 'tsv']);
            if (! $layout->successful()) {
                throw new RuntimeException;
            }
            foreach ((new LicenseOcrLayoutParser)->candidates($layout->output()) as $field => $values) {
                // Conflicting readings must remain uncertain, including conflicts in the first pass.
                $candidates[$field] = array_values(array_unique([...$candidates[$field], ...$values]));
            }

            return $this->readCodes($path, $this->uniqueFields($candidates), $candidates['dl_codes'], $deadline);
        } catch (Throwable) {
            // Never propagate process output, document text or filenames into logs/errors.
            throw new LicenseOcrUnavailableException('License reading is unavailable. Please try again later.');
        } finally {
            if ($deleteAfter && is_string($path) && is_file($path)) {
                unlink($path);
            }
        }
    }

    private function readCodes(string $path, array $fields, array $knownCodes, float $deadline): array
    {
        $remaining = (int) floor($deadline - microtime(true));
        if ($fields['dl_codes'] !== null || count($knownCodes) > 1 || $remaining < 1
            || in_array(null, array_diff_key($fields, ['dl_codes' => true]), true)) {
            return $fields;
        }
        try {
            // Automatic layout can separate the small codes area from its security pattern.
            $result = Process::timeout($remaining)
                ->env(['OMP_THREAD_LIMIT' => '1'])
                ->run([(string) config('ocr.binary'), $path, 'stdout', '-l', 'eng', '--psm', '3', 'tsv']);
            if ($result->successful()) {
                $codes = (new LicenseOcrLayoutParser)->candidates($result->output())['dl_codes'];
                $fields['dl_codes'] = count($codes) === 1 ? $codes[0] : null;
            }
        } catch (Throwable) {
            // Leave codes unreadable on failure; assertComplete rejects them without exposing output.
        }

        return $fields;
    }

    public function assertComplete(array $fields, string $errorField = 'document'): void
    {
        $labels = [
            'full_name' => 'name', 'address' => 'address',
            'document_number' => 'license number', 'expires_at' => 'expiration date',
            'dl_codes' => 'DL Codes',
        ];
        $missing = array_values(array_filter($labels, fn ($label, $key) => blank($fields[$key] ?? null), ARRAY_FILTER_USE_BOTH));
        if ($missing !== []) {
            throw ValidationException::withMessages([
                $errorField => ['Could not read '.implode(', ', $missing).'. Retake the license front or choose a clearer image.'],
            ]);
        }
    }

    /** @return array{document_number: ?string, expires_at: ?string, full_name: ?string, address: ?string, dl_codes: ?string} */
    public function parse(string $text): array
    {
        return $this->uniqueFields($this->textCandidates($text));
    }

    private function uniqueFields(array $candidates): array
    {
        return array_map(fn ($values) => count($values) === 1 ? $values[0] : null, $candidates);
    }

    private function textCandidates(string $text): array
    {
        $text = strtoupper(str_replace(["\r\n", "\r"], "\n", $text));
        // Uncertain values require another image before the review step.
        preg_match_all('/\b(?:EXPIRATION\h+DATE|EXPIRY\h+DATE|VALID\h+UNTIL)\h*[:\-]?\s*(\d{4})[-\/]([0-9]{2})[-\/]([0-9]{2})(?![0-9])/', $text, $dates, PREG_SET_ORDER);
        $dates = array_values(array_unique(array_filter(array_map(function ($match) {
            return checkdate((int) $match[2], (int) $match[3], (int) $match[1])
                ? "$match[1]-$match[2]-$match[3]" : null;
        }, $dates))));

        $codes = [];
        $lines = explode("\n", $text);
        foreach ($lines as $index => $line) {
            if (! preg_match('/^\h*DL\h+CODES?\b\h*[:\-]?\h*(.*)$/u', $line, $match)) {
                continue;
            }
            $value = trim(preg_split('/\bCONDITIONS?\b/u', $match[1])[0]);
            $value = $value !== '' ? $value : ($lines[$index + 1] ?? '');
            $value = preg_split('/\bCONDITIONS?\b/u', $value)[0];
            $value = LicenseOcrLayoutParser::dlCodes($value);
            if ($value !== null) {
                $codes[] = $value;
            }
        }

        return [
            'document_number' => LicenseOcrLayoutParser::numbers($text),
            'expires_at' => $dates,
            'full_name' => $this->labelledText($text, '(?:LAST NAME,?\h*FIRST NAME,?\h*(?:MIDDLE NAME|MIDDLE INITIAL)|FULL NAME|NAME)', 1, 200),
            'address' => $this->labelledText($text, 'ADDRESS', 3, 500),
            'dl_codes' => array_values(array_unique($codes)),
        ];
    }

    private function labelledText(string $text, string $label, int $maxLines, int $maxLength): array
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

        return array_values(array_unique($candidates));
    }
}
