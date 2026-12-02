<?php

namespace Tests\Support;

/** Entirely synthetic card layout; never derive fixtures from a customer's document. */
final class LicenseOcrLayoutFixture
{
    public static function words(): array
    {
        $word = fn (string $text, int $line, int $left, int $top, int $width, int $height = 20, float $confidence = 95) => compact('text', 'line', 'left', 'top', 'width', 'height', 'confidence');

        return [
            $word('artifact', 1, 40, 100, 20, confidence: 10),
            $word('Last', 1, 300, 100, 35), $word('Narne,', 1, 345, 100, 60),
            $word('First', 1, 420, 100, 55), $word('Narne,', 1, 485, 100, 60, confidence: 40),
            $word('Middle', 1, 560, 100, 70), $word('Name', 1, 650, 100, 50),
            $word('SAMPLE,', 2, 300, 140, 100, 26, 49), $word('CUSTOMER', 2, 420, 140, 140, 26),
            $word('SECOND', 2, 580, 140, 100, 26, 55), $word('TEST', 2, 700, 140, 80, 26),
            $word('edge', 2, 1100, 140, 20, 26, 78),
            $word('Nationality', 3, 300, 190, 120), $word('Sex', 3, 550, 190, 30),
            $word('PHL', 4, 300, 225, 45), $word('F', 4, 550, 225, 20),
            $word('portrait', 5, 100, 270, 60, 30, 10), $word('Address', 5, 300, 270, 100),
            $word('123', 6, 300, 310, 45, 25), $word('EXAMPLE', 6, 360, 310, 110, 25),
            $word('ROAD', 6, 485, 310, 60, 25), $word('edge', 6, 1100, 310, 20, 25, 2),
            $word('SAMPLE', 7, 300, 350, 90, 25), $word('CITY', 7, 410, 350, 60, 25),
            $word('1000', 7, 490, 350, 60, 25), $word('overlay', 7, 850, 310, 150, 100, 0),
            $word('License', 8, 300, 400, 90), $word('No.', 8, 400, 400, 30),
            $word('Expiration', 8, 650, 400, 110), $word('Date', 8, 780, 400, 50),
            $word('Agency', 8, 950, 400, 80), $word('Code', 8, 1050, 400, 50),
            $word('X99-11-000001', 9, 300, 440, 250, 25),
            $word('2035/12/31', 9, 650, 440, 190, 25), $word('X99', 9, 950, 440, 70, 25),
            $word('Blood', 10, 300, 490, 70),
            $word('DL', 11, 300, 550, 25), $word('Codes', 11, 340, 550, 65),
            $word('Conditions', 11, 650, 550, 130),
            $word('A,A1,B,B1', 12, 300, 590, 230, 25), $word('NONE', 12, 650, 590, 80, 25),
        ];
    }

    public static function tsv(?array $words = null): string
    {
        $lines = ["level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext"];
        foreach ($words ?? self::words() as $index => $word) {
            $lines[] = implode("\t", [5, 1, 1, 1, $word['line'], $index + 1,
                $word['left'], $word['top'], $word['width'], $word['height'], $word['confidence'], $word['text']]);
        }

        return implode("\n", $lines)."\n";
    }
}
