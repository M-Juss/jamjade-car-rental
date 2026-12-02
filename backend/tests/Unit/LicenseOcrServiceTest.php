<?php

use App\Services\LicenseOcrService;

it('only suggests unambiguous license numbers and explicitly labelled valid year-first dates', function (string $text, ?string $number, ?string $date) {
    expect((new LicenseOcrService)->parse($text))->toBe(['document_number' => $number, 'expires_at' => $date, 'full_name' => null, 'address' => null, 'dl_codes' => null]);
})->with([
    ["x99 - 11 - 000001\nExpiration Date: 2035/12/31", 'X99-11-000001', '2035-12-31'],
    ["X99-11-000001\nExpiry date\n2035-12-31", 'X99-11-000001', '2035-12-31'],
    ['X99-11-000001 X99-11-000002', null, null],
    ['X99-11-0000017 Birth Date 2000-01-01', null, null],
    ['Expiration Date 2035-02-30', null, null],
    ['Expiration Date 12/11/2035', null, null],
    ['Expiration Date 2035-01-01 Expiration Date 2036-01-01', null, null],
    ['No readable details', null, null],
]);

it('extracts a labelled name and multiline address without including later fields', function () {
    $fields = (new LicenseOcrService)->parse("Last Name, First Name, Middle Name\nSAMPLE, CUSTOMER TEST\nAddress\n123 EXAMPLE STREET\nTEST BARANGAY, SAMPLE CITY\nNationality: PHL\nSex: F");
    expect($fields['full_name'])->toBe('SAMPLE, CUSTOMER TEST');
    expect($fields['address'])->toBe('123 EXAMPLE STREET TEST BARANGAY, SAMPLE CITY');
});

it('transcribes only explicitly labelled DL Codes without guessing characters', function (string $text, ?string $codes) {
    expect((new LicenseOcrService)->parse($text)['dl_codes'])->toBe($codes);
})->with([
    ['DL Codes: A,A1,B,B1', 'A, A1, B, B1'],
    ["DL Codes\nB, B1, B2, BE, CE\nConditions\nNONE", 'B, B1, B2, BE, CE'],
    ['DL Codes A, A1, B Conditions NONE', 'A, A1, B'],
    ['A,A1,B,B1', null], ['DL Codes: A, @, B', null],
    ["DL Codes: A\nDL Codes: B", null],
]);

it('does not require DL Codes when the four mandatory fields are readable', function () {
    (new LicenseOcrService)->assertComplete([
        'full_name' => 'CUSTOMER SAMPLE', 'address' => '123 EXAMPLE ROAD',
        'document_number' => 'X99-11-000001', 'expires_at' => '2035-12-31', 'dl_codes' => null,
    ]);
    expect(true)->toBeTrue();
});

it('handles inline values and declines conflicting or unlabelled identity text', function () {
    $service = new LicenseOcrService;
    expect($service->parse("Full Name: CUSTOMER SAMPLE\nAddress: 123 EXAMPLE ROAD\nLicense No. X99-11-000001")['full_name'])->toBe('CUSTOMER SAMPLE');
    expect($service->parse("Full Name: CUSTOMER SAMPLE\nAddress: 123 EXAMPLE ROAD\nLicense No. X99-11-000001")['address'])->toBe('123 EXAMPLE ROAD');
    expect($service->parse("Name: FIRST SAMPLE\nName: SECOND SAMPLE")['full_name'])->toBeNull();
    expect($service->parse("Address: FIRST ROAD\nAddress: SECOND ROAD")['address'])->toBeNull();
    expect($service->parse("CUSTOMER SAMPLE\n123 EXAMPLE ROAD")['full_name'])->toBeNull();
    expect($service->parse("Address\nNationality: PHL")['address'])->toBeNull();
});
