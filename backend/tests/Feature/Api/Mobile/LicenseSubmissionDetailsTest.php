<?php

use App\Enums\DocumentStatus;
use App\Enums\UserRole;
use App\Models\CustomerDocument;
use App\Models\User;
use Database\Seeders\RoleAndPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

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
    $id = $response->json('data.id');
    $stored = DB::table('customer_documents')->find($id);
    expect($stored->full_name)->not->toContain('CORRECTED CUSTOMER NAME');
    expect($stored->address)->not->toContain('123 CORRECTED ROAD');
    expect(CustomerDocument::find($id)->full_name)->toBe('CORRECTED CUSTOMER NAME');
    expect($this->customer->fresh()->toArray())->toEqual($before);
    expect($this->customer->fresh()->customerProfile?->only($identity))->toEqual($profile);

    $owner = User::factory()->create();
    $owner->assignRole(UserRole::Owner->value);
    $this->actingAs($owner)->getJson('/admin/self-drive-verification/customers/'.$this->customer->id)
        ->assertOk()->assertJsonPath('data.documents.0.document.fullName', 'CORRECTED CUSTOMER NAME')
        ->assertJsonPath('data.documents.0.document.address', '123 CORRECTED ROAD');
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
]);

it('keeps historical licenses readable without inventing holder details', function () {
    $document = $this->customer->documents()->create(['document_type' => 'drivers_license', 'status' => 'approved', 'document_number' => 'X99-11-123456']);
    $this->getJson('/api/mobile/documents')->assertOk()->assertJsonPath('data.0.fullName', null)->assertJsonPath('data.0.address', null);
    expect($document->fresh()->status)->toBe(DocumentStatus::Approved);
});

it('keeps pending licenses locked and preserves the submitted details', function () {
    $id = $this->postJson('/api/mobile/documents/upload', completeLicenseSubmission())->assertCreated()->json('data.id');
    $this->postJson('/api/mobile/documents/upload', [...completeLicenseSubmission(), 'full_name' => 'REPLACEMENT'])
        ->assertUnprocessable()->assertJsonValidationErrors('document_type');
    expect(CustomerDocument::find($id)->full_name)->toBe('CORRECTED CUSTOMER NAME');
    $this->assertDatabaseCount('document_privacy_acceptances', 1);
});
