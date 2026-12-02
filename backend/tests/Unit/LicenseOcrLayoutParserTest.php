<?php

use App\Support\LicenseOcrLayoutParser;
use Tests\Support\LicenseOcrLayoutFixture;

it('reads a column layout with damaged headings and isolated security-pattern artifacts', function () {
    expect((new LicenseOcrLayoutParser)->candidates(LicenseOcrLayoutFixture::tsv()))->toBe([
        'document_number' => ['X99-11-000001'], 'expires_at' => ['2035-12-31'],
        'full_name' => ['SAMPLE, CUSTOMER SECOND TEST'], 'address' => ['123 EXAMPLE ROAD SAMPLE CITY 1000'],
        'dl_codes' => ['A, A1, B, B1'],
    ]);
});

it('uses relative layout rather than image-specific coordinates', function () {
    $words = array_map(function ($word) {
        foreach (['left', 'top', 'width', 'height'] as $dimension) {
            $word[$dimension] *= 2;
        }
        $word['left'] += 80;
        $word['top'] += 50;

        return $word;
    }, LicenseOcrLayoutFixture::words());
    expect((new LicenseOcrLayoutParser)->candidates(LicenseOcrLayoutFixture::tsv($words)))
        ->toBe((new LicenseOcrLayoutParser)->candidates(LicenseOcrLayoutFixture::tsv()));
});

it('rejects uncertain values without correcting digits or accepting unlabelled dates', function (string $change, string $field) {
    $words = LicenseOcrLayoutFixture::words();
    foreach ($words as &$word) {
        if ($change === 'low confidence' && $word['text'] === 'SECOND') {
            $word['confidence'] = 10;
        }
        if ($change === 'invalid date' && $word['text'] === '2035/12/31') {
            $word['text'] = '2035/02/30';
        }
        if ($change === 'letter in date' && $word['text'] === '2035/12/31') {
            $word['text'] = '2O35/12/31';
        }
        if ($change === 'letter in number' && $word['text'] === 'X99-11-000001') {
            $word['text'] = 'X99-11-OOOOO1';
        }
        if ($change === 'birth heading' && $word['text'] === 'Expiration') {
            $word['text'] = 'Birth';
        }
        if ($change === 'missing middle heading' && $word['text'] === 'Middle') {
            $word['text'] = 'artifact';
        }
        if ($change === 'uncertain codes' && $word['text'] === 'A,A1,B,B1') {
            $word['confidence'] = 10;
        }
    }
    unset($word);
    expect((new LicenseOcrLayoutParser)->candidates(LicenseOcrLayoutFixture::tsv($words))[$field])->toBe([]);
})->with([
    ['low confidence', 'full_name'], ['invalid date', 'expires_at'], ['letter in date', 'expires_at'],
    ['letter in number', 'document_number'], ['birth heading', 'expires_at'], ['missing middle heading', 'full_name'],
    ['uncertain codes', 'dl_codes'],
]);

it('declines malformed or out-of-bounds layout output', function () {
    $parser = new LicenseOcrLayoutParser;
    expect(array_filter($parser->candidates('not tsv')))->toBe([]);
    $words = LicenseOcrLayoutFixture::words();
    $words[0]['left'] = 6001;
    expect(array_filter($parser->candidates(LicenseOcrLayoutFixture::tsv($words))))->toBe([]);
});

it('retains multiple different layout candidates so the service can reject ambiguity', function () {
    $other = array_map(function ($word) {
        $word['top'] += 800;
        $word['line'] += 20;
        $word['text'] = match ($word['text']) {
            'SECOND' => 'OTHER', '123' => '456', '2035/12/31' => '2036/12/31',
            'X99-11-000001' => 'X99-11-000002', 'A,A1,B,B1' => 'B,B2', default => $word['text'],
        };

        return $word;
    }, LicenseOcrLayoutFixture::words());
    $candidates = (new LicenseOcrLayoutParser)->candidates(LicenseOcrLayoutFixture::tsv([...LicenseOcrLayoutFixture::words(), ...$other]));
    expect(array_map('count', $candidates))->toBe([
        'document_number' => 2, 'expires_at' => 2, 'full_name' => 2, 'address' => 2, 'dl_codes' => 2,
    ]);
});
