<?php

use App\Enums\DocumentStatus;
use App\Enums\UserRole;
use App\Models\CustomerDocument;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\Support\LicenseOcrLayoutFixture;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->seed(RoleAndPermissionSeeder::class);
    fakeReadableLicenseOcr();
    Storage::fake('public');
    $this->customer = documentCustomerUser();
    Sanctum::actingAs($this->customer);
});

function completeLicenseSubmission(): array
{
    return [
        'document_type' => CustomerDocument::DRIVERS_LICENSE,
        'privacy_notice_version' => 'document-privacy-v1', 'ocr_consent' => true,
        'full_name' => '  CORRECTED CUSTOMER NAME  ', 'address' => '  123 CORRECTED ROAD  ',
        'dl_codes' => '  B, B1, B2  ',
        'document_number' => 'X99-11-123456', 'expires_at' => '2035-12-31',
        'front_file' => UploadedFile::fake()->image('front.jpg'),
        'back_file' => UploadedFile::fake()->image('back.jpg'),
    ];
}

it('saves corrected license fields encrypted and exposes them without changing the profile', function () {
    $before = $this->customer->fresh()->toArray();
    $identity = ['first_name', 'last_name', 'birthdate', 'address', 'address_details', 'phone_number'];
    $profile = $this->customer->customerProfile?->only($identity);
    $response = $this->postJson('/api/mobile/documents/upload', completeLicenseSubmission())
        ->assertCreated()->assertJsonPath('data.statusKey', 'pending')
        ->assertJsonPath('data.fullName', 'CORRECTED CUSTOMER NAME')
        ->assertJsonPath('data.address', '123 CORRECTED ROAD');
    $response->assertJsonPath('data.dlCodes', 'B, B1, B2');
    $id = $response->json('data.id');
    $stored = DB::table('customer_documents')->find($id);
    expect($stored->full_name)->not->toContain('CORRECTED CUSTOMER NAME');
    expect($stored->address)->not->toContain('123 CORRECTED ROAD');
    expect($stored->dl_codes)->not->toContain('B, B1, B2');
    expect(CustomerDocument::find($id)->full_name)->toBe('CORRECTED CUSTOMER NAME');
    expect(CustomerDocument::find($id)->dl_codes)->toBe('B, B1, B2');
    expect($this->customer->fresh()->toArray())->toEqual($before);
    expect($this->customer->fresh()->customerProfile?->only($identity))->toEqual($profile);

    $owner = User::factory()->create();
    $owner->assignRole(UserRole::Owner->value);
    $this->actingAs($owner)->getJson('/api/management/owner/self-drive-verification/customers/'.$this->customer->id)
        ->assertOk()->assertJsonPath('data.documents.0.document.fullName', 'CORRECTED CUSTOMER NAME')
        ->assertJsonPath('data.documents.0.document.address', '123 CORRECTED ROAD');
    $this->actingAs($owner)->getJson('/api/management/owner/self-drive-verification/customers/'.$this->customer->id)
        ->assertJsonPath('data.documents.0.document.dlCodes', 'B, B1, B2');
});

it('requires valid corrected identity fields for new license submissions', function (string $field, mixed $value) {
    $payload = completeLicenseSubmission();
    $payload[$field] = $value;
    $this->postJson('/api/mobile/documents/upload', $payload)->assertUnprocessable()->assertJsonValidationErrors($field);
    $this->assertDatabaseCount('customer_documents', 0);
    expect(Storage::disk('public')->allFiles())->toBeEmpty();
})->with([
    ['full_name', null], ['full_name', '   '], ['full_name', str_repeat('N', 201)], ['full_name', ['invalid']],
    ['address', null], ['address', '   '], ['address', str_repeat('A', 501)], ['address', ['invalid']],
    ['dl_codes', str_repeat('A', 101)], ['dl_codes', ['invalid']],
]);

it('repeats layout-assisted OCR on final upload before storing the corrected fields as pending', function () {
    Process::fake(['*' => Process::sequence()
        ->push(Process::result(output: 'X99-11-000001'))
        ->push(Process::result(output: LicenseOcrLayoutFixture::tsv()))]);
    $payload = completeLicenseSubmission();
    $this->postJson('/api/mobile/documents/upload', $payload)->assertCreated()
        ->assertJsonPath('data.statusKey', 'pending')->assertJsonPath('data.fullName', 'CORRECTED CUSTOMER NAME');
    Process::assertRanTimes(fn () => true, 2);
    $this->assertDatabaseCount('customer_documents', 1);
    $this->assertDatabaseCount('document_privacy_acceptances', 1);
    // The final recheck does not delete the request file before it can be stored.
    expect(count(Storage::disk('public')->allFiles()))->toBe(2);
});

it('keeps historical licenses readable without inventing holder details', function () {
    $document = $this->customer->documents()->create(['document_type' => 'drivers_license', 'status' => 'approved', 'document_number' => 'X99-11-123456']);
    $this->getJson('/api/mobile/documents')->assertOk()->assertJsonPath('data.0.fullName', null)->assertJsonPath('data.0.address', null);
    $this->getJson('/api/mobile/documents')->assertJsonPath('data.0.dlCodes', null);
    expect($document->fresh()->status)->toBe(DocumentStatus::Approved);
});

it('rejects missing null or empty DL Codes before storing a license', function (string $mode) {
    $payload = completeLicenseSubmission();
    $payload['dl_codes'] = $mode === 'null' ? null : '   ';
    if ($mode === 'missing') {
        unset($payload['dl_codes']);
    }
    $this->postJson('/api/mobile/documents/upload', $payload)->assertUnprocessable()->assertJsonValidationErrors('dl_codes');
    $this->assertDatabaseCount('customer_documents', 0);
    expect(Storage::disk('public')->allFiles())->toBeEmpty();
})->with(['missing', 'null', 'empty']);

it('excludes license codes from proof of address submissions', function () {
    $this->postJson('/api/mobile/documents/upload', [
        'privacy_notice_version' => 'document-privacy-v1', 'document_type' => 'proof_of_billing',
        'ocr_consent' => true,
        'file' => UploadedFile::fake()->image('address.jpg'), 'dl_codes' => ['ignored'],
    ])->assertCreated()->assertJsonPath('data.dlCodes', null);
    Process::assertNothingRan();
});

it('accepts front-only proof of address without OCR consent', function () {
    $this->postJson('/api/mobile/documents/upload', [
        'privacy_notice_version' => 'document-privacy-v1',
        'document_type' => 'proof_of_billing',
        'file' => UploadedFile::fake()->image('address.jpg'),
    ])->assertCreated();
    Process::assertNothingRan();
});

it('requires OCR consent for license submission', function () {
    $payload = completeLicenseSubmission();
    unset($payload['ocr_consent']);
    $this->postJson('/api/mobile/documents/upload', $payload)
        ->assertUnprocessable()->assertJsonValidationErrors('ocr_consent');
    Process::assertNothingRan();
});

it('requires readable DL Codes in the submitted front even when codes were typed manually', function () {
    Process::fake(['*' => Process::result(output: "FULL NAME: CUSTOMER SAMPLE\nADDRESS: 123 EXAMPLE ROAD\nLICENSE NO. X99-11-123456\nEXPIRATION DATE: 2035-12-31")]);
    $this->postJson('/api/mobile/documents/upload', completeLicenseSubmission())
        ->assertUnprocessable()->assertJsonValidationErrors('front_file')
        ->assertJsonPath('errors.front_file.0', 'Could not read DL Codes. Retake the license front or choose a clearer image.');
    $this->assertDatabaseCount('customer_documents', 0);
    expect(Storage::disk('public')->allFiles())->toBeEmpty();
});

it('keeps pending licenses locked and preserves the submitted details', function () {
    $id = $this->postJson('/api/mobile/documents/upload', completeLicenseSubmission())->assertCreated()->json('data.id');
    $this->postJson('/api/mobile/documents/upload', [...completeLicenseSubmission(), 'full_name' => 'REPLACEMENT'])
        ->assertUnprocessable()->assertJsonValidationErrors('document_type');
    expect(CustomerDocument::find($id)->full_name)->toBe('CORRECTED CUSTOMER NAME');
    $this->assertDatabaseCount('document_privacy_acceptances', 1);
});
