<?php

use App\Enums\DocumentStatus;
use App\Enums\UserRole;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\Support\LicenseOcrLayoutFixture;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    fakeReadableLicenseOcr();
});

function licenseOcrPayload(): array
{
    return ['document' => UploadedFile::fake()->image('license.jpg'),
        'privacy_notice_version' => 'document-privacy-v1', 'ocr_consent' => '1'];
}

it('requires authentication and customer authorization', function () {
    $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())->assertUnauthorized();
    $driver = User::factory()->create(['is_active' => true]);
    $driver->assignRole(UserRole::Driver->value);
    Sanctum::actingAs($driver);
    $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())->assertForbidden();
    Process::assertNothingRan();
});

it('returns suggestions without saving documents or raw text and removes the request image', function () {
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::result(output: "LICENSE NO. X99-11-000001\nEXPIRATION DATE 2035-12-31\nFull Name: CUSTOMER SAMPLE\nAddress: 123 EXAMPLE ROAD\nNationality: PHL\nDL Codes: A, A1, B")]);
    $payload = licenseOcrPayload();
    $path = $payload['document']->getRealPath();
    $this->postJson('/api/mobile/documents/license-extraction', $payload)->assertOk()
        ->assertJsonPath('data.fields.document_number', 'X99-11-000001')
        ->assertJsonPath('data.fields.expires_at', '2035-12-31')
        ->assertJsonPath('data.fields.full_name', 'CUSTOMER SAMPLE')
        ->assertJsonPath('data.fields.address', '123 EXAMPLE ROAD')
        ->assertJsonPath('data.fields.dl_codes', 'A, A1, B')
        ->assertJsonMissingPath('data.text')->assertHeader('Cache-Control', 'no-store, private');
    expect(file_exists($path))->toBeFalse();
    $this->assertDatabaseCount('customer_documents', 0);
    $this->assertDatabaseCount('document_privacy_acceptances', 0);
    Process::assertRan(fn ($process) => $process->timeout === 15 && $process->command[2] === 'stdout');
    Process::assertRanTimes(fn () => true, 1);
});

it('requires consent and rejects unsupported or oversized images before OCR', function (string $invalid) {
    Sanctum::actingAs(documentCustomerUser());
    $payload = licenseOcrPayload();
    if ($invalid === 'consent') {
        unset($payload['ocr_consent']);
    }
    if ($invalid === 'notice') {
        unset($payload['privacy_notice_version']);
    }
    if ($invalid === 'pdf') {
        $payload['document'] = UploadedFile::fake()->create('license.pdf', 10, 'application/pdf');
    }
    if ($invalid === 'large') {
        $payload['document'] = UploadedFile::fake()->image('license.jpg')->size(5121);
    }
    if ($invalid === 'dimensions') {
        $payload['document'] = UploadedFile::fake()->image('license.jpg', 6001, 1);
    }
    $this->postJson('/api/mobile/documents/license-extraction', $payload)->assertUnprocessable();
    Process::assertNothingRan();
})->with(['consent', 'notice', 'pdf', 'large', 'dimensions']);

it('uses one private layout retry when plain text cannot associate the columns', function () {
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::sequence()
        ->push(Process::result(output: 'X99-11-000001'))
        ->push(Process::result(output: LicenseOcrLayoutFixture::tsv()))]);
    $payload = licenseOcrPayload();
    $path = $payload['document']->getRealPath();
    $this->postJson('/api/mobile/documents/license-extraction', $payload)->assertOk()
        ->assertJsonPath('data.fields.document_number', 'X99-11-000001')
        ->assertJsonPath('data.fields.expires_at', '2035-12-31')
        ->assertJsonPath('data.fields.full_name', 'SAMPLE, CUSTOMER SECOND TEST')
        ->assertJsonPath('data.fields.address', '123 EXAMPLE ROAD SAMPLE CITY 1000')
        ->assertJsonPath('data.fields.dl_codes', 'A, A1, B, B1')
        ->assertJsonMissingPath('data.text')->assertHeader('Cache-Control', 'no-store, private');
    Process::assertRanTimes(fn () => true, 2);
    Process::assertRan(fn ($process) => end($process->command) === 'tsv' && $process->timeout > 0 && $process->timeout < 15);
    expect(is_file($path))->toBeFalse();
    $this->assertDatabaseCount('customer_documents', 0);
    $this->assertDatabaseCount('document_privacy_acceptances', 0);
});

it('preserves conflicting readings from either pass instead of accepting a layout candidate', function (string $text) {
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::sequence()
        ->push(Process::result(output: $text))
        ->push(Process::result(output: LicenseOcrLayoutFixture::tsv()))]);
    $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())
        ->assertUnprocessable()->assertJsonValidationErrors('document');
})->with([
    'different pass number' => 'X99-11-000002',
    'initial number conflict' => 'X99-11-000001 X99-11-000002',
    'different pass name' => 'FULL NAME: OTHER SAMPLE',
    'initial name conflict' => "NAME: FIRST SAMPLE\nNAME: SECOND SAMPLE",
    'different pass address' => 'ADDRESS: 456 DIFFERENT STREET',
    'initial address conflict' => "ADDRESS: FIRST ROAD\nADDRESS: SECOND ROAD",
    'different pass date' => 'EXPIRATION DATE: 2036-01-01',
    'initial date conflict' => 'EXPIRATION DATE: 2035-12-31 EXPIRATION DATE: 2036-01-01',
]);

it('handles a failed layout retry without exposing diagnostics and removes the upload', function () {
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::sequence()
        ->push(Process::result(output: 'X99-11-000001'))
        ->push(Process::result(errorOutput: 'sensitive diagnostics', exitCode: 1))]);
    $payload = licenseOcrPayload();
    $path = $payload['document']->getRealPath();
    $this->postJson('/api/mobile/documents/license-extraction', $payload)
        ->assertStatus(503)->assertDontSee('sensitive');
    expect(is_file($path))->toBeFalse();
});

it('reads required codes with automatic layout without replacing already readable identity fields', function () {
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::sequence()
        ->push(Process::result(output: "FULL NAME: CUSTOMER SAMPLE\nADDRESS: 123 EXAMPLE ROAD\nLICENSE NO. X99-11-000001\nEXPIRATION DATE: 2035-12-31"))
        ->push(Process::result(output: LicenseOcrLayoutFixture::tsv()))]);
    $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())->assertOk()
        ->assertJsonPath('data.fields.dl_codes', 'A, A1, B, B1')
        ->assertJsonPath('data.fields.full_name', 'CUSTOMER SAMPLE')
        ->assertJsonPath('data.fields.address', '123 EXAMPLE ROAD');
    Process::assertRanTimes(fn () => true, 2);
    Process::assertRan(fn ($process) => $process->command[6] === '3' && $process->timeout > 0 && $process->timeout < 15);
});

it('rejects an incomplete scan when the required codes pass fails', function (string $failure) {
    Sanctum::actingAs(documentCustomerUser());
    $calls = 0;
    Process::fake(function () use (&$calls, $failure) {
        if (++$calls === 1) {
            return Process::result(output: "FULL NAME: CUSTOMER SAMPLE\nADDRESS: 123 EXAMPLE ROAD\nLICENSE NO. X99-11-000001\nEXPIRATION DATE: 2035-12-31");
        }
        if ($failure === 'timeout') {
            throw new RuntimeException('sensitive diagnostics');
        }

        return Process::result(errorOutput: 'sensitive diagnostics', exitCode: 1);
    });
    $payload = licenseOcrPayload();
    $path = $payload['document']->getRealPath();
    $this->postJson('/api/mobile/documents/license-extraction', $payload)->assertUnprocessable()->assertJsonValidationErrors('document')->assertDontSee('sensitive');
    expect(is_file($path))->toBeFalse();
})->with(['failure', 'timeout']);

it('does not resolve conflicting codes by choosing a later reading', function () {
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::result(output: "FULL NAME: CUSTOMER SAMPLE\nADDRESS: 123 EXAMPLE ROAD\nLICENSE NO. X99-11-000001\nEXPIRATION DATE: 2035-12-31\nDL Codes: A\nDL Codes: B")]);
    $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())->assertUnprocessable()->assertJsonValidationErrors('document');
    Process::assertRanTimes(fn () => true, 1);
});

it('rejects unreadable text instead of accepting empty suggestions', function () {
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::result(output: '')]);
    $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())->assertUnprocessable()->assertJsonValidationErrors('document');
});

it('handles missing executables failures and timeouts without exposing output and cleans up', function (string $failure) {
    Sanctum::actingAs(documentCustomerUser());
    if ($failure === 'timeout') {
        Process::fake(fn () => throw new RuntimeException('sensitive process diagnostics'));
    } else {
        Process::fake(['*' => Process::result(errorOutput: 'sensitive process diagnostics', exitCode: 127)]);
    }
    $payload = licenseOcrPayload();
    $path = $payload['document']->getRealPath();
    $this->postJson('/api/mobile/documents/license-extraction', $payload)->assertStatus(503)
        ->assertJsonPath('success', false)->assertDontSee('sensitive');
    expect(file_exists($path))->toBeFalse();
})->with(['failure', 'timeout']);

it('limits repeated extraction requests per customer', function () {
    Sanctum::actingAs(documentCustomerUser());
    for ($attempt = 0; $attempt < 5; $attempt++) {
        $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())->assertOk();
    }
    $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())->assertStatus(429);
});

it('rejects each missing required field even when the other fields are readable', function (string $missing) {
    Sanctum::actingAs(documentCustomerUser());
    $lines = [
        'full_name' => 'FULL NAME: CUSTOMER SAMPLE',
        'address' => 'ADDRESS: 123 EXAMPLE ROAD',
        'document_number' => 'LICENSE NO. X99-11-123456',
        'expires_at' => 'EXPIRATION DATE: 2035-12-31',
    ];
    unset($lines[$missing]);
    Process::fake(['*' => Process::result(output: implode("\n", $lines))]);
    $this->postJson('/api/mobile/documents/license-extraction', licenseOcrPayload())
        ->assertUnprocessable()->assertJsonValidationErrors('document');
})->with(['full_name', 'address', 'document_number', 'expires_at']);

it('does not let direct upload or manually typed fields bypass an unreadable front image', function () {
    Storage::fake('public');
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::result(output: '')]);
    $payload = [
        'privacy_notice_version' => 'document-privacy-v1', 'ocr_consent' => true, 'full_name' => 'CUSTOMER SAMPLE', 'address' => '123 EXAMPLE ROAD', 'dl_codes' => 'A, B',
        'document_type' => 'drivers_license', 'document_number' => 'X99-11-123456',
        'expires_at' => '2035-12-31', 'ocr_passed' => true,
        'front_file' => UploadedFile::fake()->image('unreadable-front.jpg'),
        'back_file' => UploadedFile::fake()->image('back.jpg'),
    ];
    $this->postJson('/api/mobile/documents/upload', $payload)
        ->assertUnprocessable()->assertJsonValidationErrors('front_file');
    $this->assertDatabaseCount('customer_documents', 0);
    expect(Storage::disk('public')->allFiles())->toBeEmpty();
});

it('requires license OCR consent and an image front instead of a PDF', function () {
    Sanctum::actingAs(documentCustomerUser());
    $payload = [
        'privacy_notice_version' => 'document-privacy-v1',
        'document_type' => 'drivers_license', 'document_number' => 'X99-11-123456',
        'expires_at' => '2035-12-31',
        'front_file' => UploadedFile::fake()->create('front.pdf', 10, 'application/pdf'),
        'back_file' => UploadedFile::fake()->image('back.jpg'),
    ];
    $this->postJson('/api/mobile/documents/upload', $payload)->assertUnprocessable()
        ->assertJsonValidationErrors(['ocr_consent', 'front_file']);
    Process::assertNothingRan();
});

it('preserves approval and stored images when a replacement fails the final server scan', function () {
    Storage::fake('public');
    $customer = documentCustomerUser();
    Sanctum::actingAs($customer);
    $document = $customer->documents()->create([
        'document_type' => 'drivers_license', 'status' => 'approved',
        'document_number' => 'X99-11-123456', 'front_file_path' => 'old/front.jpg',
    ]);
    Storage::disk('public')->put('old/front.jpg', 'previous-image');
    Process::fake(['*' => Process::result(output: '')]);
    $this->postJson('/api/mobile/documents/upload', [
        'privacy_notice_version' => 'document-privacy-v1', 'ocr_consent' => true, 'full_name' => 'CUSTOMER SAMPLE', 'address' => '123 EXAMPLE ROAD', 'dl_codes' => 'A, B',
        'document_type' => 'drivers_license', 'document_number' => 'X99-11-123456',
        'expires_at' => '2035-12-31',
        'front_file' => UploadedFile::fake()->image('bad-replacement.jpg'),
        'back_file' => UploadedFile::fake()->image('back.jpg'),
    ])->assertUnprocessable()->assertJsonValidationErrors('front_file');
    expect($document->fresh()->status)->toBe(DocumentStatus::Approved);
    Storage::disk('public')->assertExists('old/front.jpg');
    $this->assertDatabaseCount('document_privacy_acceptances', 0);
});

it('does not save files when the final upload scan is unavailable', function () {
    Storage::fake('public');
    Sanctum::actingAs(documentCustomerUser());
    Process::fake(['*' => Process::result(exitCode: 127)]);
    $this->postJson('/api/mobile/documents/upload', [
        'privacy_notice_version' => 'document-privacy-v1', 'ocr_consent' => true, 'full_name' => 'CUSTOMER SAMPLE', 'address' => '123 EXAMPLE ROAD', 'dl_codes' => 'A, B',
        'document_type' => 'drivers_license', 'document_number' => 'X99-11-123456',
        'expires_at' => '2035-12-31',
        'front_file' => UploadedFile::fake()->image('front.jpg'),
        'back_file' => UploadedFile::fake()->image('back.jpg'),
    ])->assertStatus(503)->assertJsonPath('success', false);
    $this->assertDatabaseCount('customer_documents', 0);
    expect(Storage::disk('public')->allFiles())->toBeEmpty();
});
