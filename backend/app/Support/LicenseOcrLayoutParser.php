<?php

namespace App\Support;

/** Parses private, in-memory Tesseract TSV. No original text or geometry leaves the OCR workflow. */
final class LicenseOcrLayoutParser
{
    public const NUMBER_PATTERN = '/(?<![A-Z0-9])([A-Z][0-9]{2})\h*[-–]\h*([0-9]{2})\h*[-–]\h*([0-9]{6})(?![A-Z0-9])/';

    private const HEADER = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext";

    private const BOUNDARIES = ['ADDRESS', 'NATIONALITY', 'SEX', 'BIRTH', 'WEIGHT', 'HEIGHT', 'LICENSE', 'EXPIRATION', 'EXPIRY', 'BLOOD', 'SIGNATURE', 'RESTRICTIONS', 'CONDITIONS', 'CODES'];

    /** @return array<string, list<string>> */
    public function candidates(string $tsv): array
    {
        $candidates = ['document_number' => [], 'expires_at' => [], 'full_name' => [], 'address' => [], 'dl_codes' => []];
        $words = $this->words($tsv);
        if ($words === []) {
            return $candidates;
        }
        $rows = [];
        foreach ($words as $word) {
            $rows[$word['line']][] = $word;
        }
        foreach ($rows as &$row) {
            usort($row, fn ($a, $b) => $a['left'] <=> $b['left']);
        }
        unset($row);
        $candidates['document_number'] = self::numbers(implode(' ', array_column($words, 'text')));

        foreach ($rows as $row) {
            foreach ($row as $index => $word) {
                if ($this->label($word, 'LAST', 60)) {
                    $first = $this->nextLabel($row, $index, 'FIRST');
                    $middle = $first === null ? null : $this->nextLabel($row, $first, 'MIDDLE');
                    $name = $middle === null ? null : $this->nextLabel($row, $middle, 'NAME', 35);
                    // Three ordered name-part headings anchor the row even when OCR damages the other NAME words.
                    if ($first !== null && $middle !== null && $name !== null) {
                        $anchor = $this->box([$word, $row[$first], $row[$middle], $row[$name]]);
                        $this->addText($candidates['full_name'], $anchor, $words, $rows, 1, 200, true);
                    }
                }
                if ($this->label($word, 'FULL', 60)) {
                    $name = $this->nextLabel($row, $index, 'NAME', 35);
                    if ($name !== null) {
                        $this->addText($candidates['full_name'], $this->box([$word, $row[$name]]), $words, $rows, 1, 200, true);
                    }
                }
                if ($this->label($word, 'ADDRESS', 60)) {
                    $this->addText($candidates['address'], $this->box([$word]), $words, $rows, 3, 500, false);
                }
                if ($this->label($word, 'EXPIRATION', 60) || $this->label($word, 'EXPIRY', 60)) {
                    $date = $this->nextLabel($row, $index, 'DATE', 60);
                    if ($date !== null) {
                        $this->addDates($candidates['expires_at'], $this->box([$word, $row[$date]]), $words, $rows);
                    }
                }
                if ($this->label($word, 'VALID', 60)) {
                    $until = $this->nextLabel($row, $index, 'UNTIL', 60);
                    if ($until !== null) {
                        $this->addDates($candidates['expires_at'], $this->box([$word, $row[$until]]), $words, $rows);
                    }
                }
                if ($this->label($word, 'DL', 60)) {
                    $codes = $this->nextLabel($row, $index, 'CODES');
                    if ($codes !== null) {
                        $anchor = $this->box([$word, $row[$codes]]);
                        $right = $anchor['right'] + $anchor['height'] * 4;
                        foreach (array_slice($row, $codes + 1) as $neighbor) {
                            if ($this->label($neighbor, 'CONDITIONS', 60)) {
                                $right = $neighbor['left'];
                                break;
                            }
                        }
                        $values = $this->valueRows($anchor, $words, $rows, 1, $right);
                        if (count($values) === 1 && $this->readable($values)) {
                            $value = self::dlCodes(implode(' ', array_column($values[0], 'text')));
                            if ($value !== null) {
                                $candidates['dl_codes'][] = $value;
                            }
                        }
                    }
                }
            }
        }

        return array_map(fn ($values) => array_values(array_unique($values)), $candidates);
    }

    /** No substitutions are allowed in license numbers. */
    public static function numbers(string $text): array
    {
        preg_match_all(self::NUMBER_PATTERN, mb_strtoupper($text), $matches, PREG_SET_ORDER);

        return array_values(array_unique(array_map(fn ($match) => "$match[1]-$match[2]-$match[3]", $matches)));
    }

    /** Transcribe short printed codes, without guessing characters or granting vehicle eligibility. */
    public static function dlCodes(string $text): ?string
    {
        $text = trim(mb_strtoupper($text));
        if ($text === '' || mb_strlen($text) > 100
            || ! preg_match('/^[A-Z]{1,2}[0-9]?(?:[\s,;]+[A-Z]{1,2}[0-9]?)*$/Du', $text)) {
            return null;
        }

        return implode(', ', array_unique(preg_split('/[\s,;]+/u', $text)));
    }

    /** @return list<array{text: string, left: int, top: int, width: int, height: int, confidence: float, line: string}> */
    private function words(string $tsv): array
    {
        if (strlen($tsv) > 2000000) {
            return [];
        }
        $lines = preg_split('/\r?\n/', trim($tsv));
        if (array_shift($lines) !== self::HEADER) {
            return [];
        }
        $words = [];
        foreach ($lines as $line) {
            $parts = explode("\t", $line, 12);
            if (count($parts) !== 12 || $parts[0] !== '5' || $parts[1] !== '1' || trim($parts[11]) === '') {
                continue;
            }
            foreach (range(6, 10) as $column) {
                if (! is_numeric($parts[$column])) {
                    return [];
                }
            }
            [$left, $top, $width, $height] = array_map('intval', array_slice($parts, 6, 4));
            if ($left < 0 || $top < 0 || $width <= 0 || $height <= 0 || $left + $width > 6000 || $top + $height > 6000) {
                return [];
            }
            $words[] = ['text' => mb_strtoupper(trim($parts[11])), 'left' => $left, 'top' => $top,
                'width' => $width, 'height' => $height, 'confidence' => (float) $parts[10],
                'line' => implode('.', array_slice($parts, 1, 4))];
            if (count($words) > 12000) {
                return [];
            }
        }

        return $words;
    }

    private function label(array $word, string $expected, int $minimum): bool
    {
        if ($word['confidence'] < $minimum) {
            return false;
        }
        // Normalize only known printed labels, never customer values.
        $label = preg_replace('/[^A-Z0-9]/', '', $word['text']);
        $label = str_replace('RN', 'M', strtr($label, ['0' => 'O', '1' => 'I', '5' => 'S']));
        if ($label === $expected) {
            return true;
        }

        return strlen($expected) >= 4 && abs(strlen($label) - strlen($expected)) <= 1
            && levenshtein($label, $expected) <= (strlen($expected) >= 9 ? 2 : 1);
    }

    private function nextLabel(array $row, int $index, string $label, int $confidence = 60): ?int
    {
        $previous = $row[$index];
        for ($next = $index + 1; $next < min(count($row), $index + 4); $next++) {
            $word = $row[$next];
            if (max($previous['height'], $word['height']) * 8 < $word['left'] - ($previous['left'] + $previous['width'])) {
                break;
            }
            if ($this->label($word, $label, $confidence)) {
                return $next;
            }
        }

        return null;
    }

    private function box(array $words): array
    {
        $left = min(array_column($words, 'left'));
        $top = min(array_column($words, 'top'));
        $right = max(array_map(fn ($word) => $word['left'] + $word['width'], $words));
        $bottom = max(array_map(fn ($word) => $word['top'] + $word['height'], $words));

        return ['left' => $left, 'top' => $top, 'right' => $right, 'bottom' => $bottom, 'height' => $bottom - $top];
    }

    private function bottom(array $anchor, array $words, int $maxLines): float
    {
        $bottom = $anchor['bottom'] + $anchor['height'] * ($maxLines === 1 ? 4 : 8);
        foreach ($words as $word) {
            if ($word['top'] < $anchor['bottom'] || $word['left'] < $anchor['left'] - $anchor['height'] || $word['confidence'] < 60) {
                continue;
            }
            $label = preg_replace('/[^A-Z]/', '', $word['text']);
            if (in_array($label, self::BOUNDARIES, true)) {
                $bottom = min($bottom, $word['top']);
            }
        }

        return $bottom;
    }

    private function valueRows(array $anchor, array $words, array $rows, int $maxLines, ?float $right = null): array
    {
        $bottom = $this->bottom($anchor, $words, $maxLines);
        $selected = [];
        foreach ($rows as $row) {
            $values = array_values(array_filter($row, fn ($word) => $anchor['bottom'] < $word['top'] + $word['height'] / 2
                && $bottom > $word['top'] + $word['height'] / 2
                && $word['left'] >= $anchor['left'] - $anchor['height'] / 2
                && ($right === null || $right > $word['left'] + $word['width'] / 2)
                && $word['height'] <= $anchor['height'] * 2.7
                && preg_match('/[\p{L}\p{N}]/u', $word['text'])));
            if ($values === [] || $values[0]['left'] > $anchor['left'] + $anchor['height'] * 2) {
                continue;
            }
            // A distant cluster belongs to another column or a security-pattern artifact.
            $contiguous = [$values[0]];
            foreach (array_slice($values, 1) as $word) {
                $previous = $contiguous[array_key_last($contiguous)];
                if (max($word['height'], $previous['height']) * 3 < $word['left'] - ($previous['left'] + $previous['width'])) {
                    break;
                }
                $contiguous[] = $word;
            }
            $selected[] = $contiguous;
        }
        usort($selected, fn ($a, $b) => min(array_column($a, 'top')) <=> min(array_column($b, 'top')));

        return $selected;
    }

    private function readable(array $rows): bool
    {
        $words = array_merge(...$rows);
        if ($words === [] || min(array_column($words, 'confidence')) < 35) {
            return false;
        }

        return array_sum(array_column($words, 'confidence')) / count($words) >= 60;
    }

    private function addText(array &$candidates, array $anchor, array $words, array $rows, int $maxLines, int $maxLength, bool $name): void
    {
        $values = $this->valueRows($anchor, $words, $rows, $maxLines);
        if ($values === [] || count($values) > $maxLines || ! $this->readable($values)) {
            return;
        }
        $text = implode(' ', array_map(fn ($row) => implode(' ', array_column($row, 'text')), $values));
        if (mb_strlen($text) <= $maxLength && preg_match('/\p{L}/u', $text) && (! $name || ! preg_match('/\d/', $text))) {
            $candidates[] = $text;
        }
    }

    private function addDates(array &$candidates, array $anchor, array $words, array $rows): void
    {
        $values = $this->valueRows($anchor, $words, $rows, 1, $anchor['right'] + $anchor['height'] * 2);
        if ($values === [] || ! $this->readable($values)) {
            return;
        }
        foreach ($values as $row) {
            preg_match_all('/(?<![A-Z0-9])(\d{4})\h*[-\/]\h*(\d{2})\h*[-\/]\h*(\d{2})(?![A-Z0-9])/', implode(' ', array_column($row, 'text')), $matches, PREG_SET_ORDER);
            foreach ($matches as $match) {
                if (checkdate((int) $match[2], (int) $match[3], (int) $match[1])) {
                    $candidates[] = "$match[1]-$match[2]-$match[3]";
                }
            }
        }
    }
}
