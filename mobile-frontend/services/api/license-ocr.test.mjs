import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as zod from 'zod';

function load(path, imports = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  class TestFormData {
    entries = [];
    append(name, value) { this.entries.push([name, value]); }
  }
  vm.runInNewContext(source, { exports, FormData: TestFormData, require(name) {
    if (name in imports) return imports[name];
    throw new Error(`Unexpected import: ${name}`);
  } });
  return exports;
}
const schemas = load('../../validation/profile/license-ocr.ts', { zod });
function service(apiPost) {
  return load('./document.service.ts', {
    zod,
    '@/services/http': { apiPost },
    '@/lib/customer/driver-license': { isValidDriverLicenseNumber: () => true, formatDriverLicenseNumber: value => value },
    '@/validation/profile/license-ocr': schemas,
    './profile-mapping': { mapCustomerDocument: value => value },
  });
}

test('license reading sends a consented front image through the authenticated service with bounded timeout and no retry', async () => {
  const calls = [];
  const fields = { document_number: 'X99-11-000001', expires_at: '2035-12-31', full_name: 'CUSTOMER SAMPLE', address: '123 EXAMPLE ROAD', dl_codes: 'A, A1, B' };
  const api = service(async (...args) => { calls.push(args); return { data: { fields } }; });
  const controller = new AbortController();
  assert.equal(JSON.stringify(await api.extractLicenseDetails('file:///license.jpg', controller.signal)), JSON.stringify(fields));
  const [path, body, options] = calls[0];
  assert.equal(path, '/mobile/documents/license-extraction');
  assert.equal(body.entries[0][0], 'document');
  assert.equal(body.entries[0][1].uri, 'file:///license.jpg');
  assert.equal(body.entries[1][1], 'document-privacy-v1');
  assert.equal(body.entries[2][1], '1');
  assert.equal(options.responseTimeoutMs, 25000);
  assert.equal(options.signal, controller.signal);
  assert.equal(options.allowNetworkFallback, false);
  assert.equal(options.headers, undefined);
});

test('missing or saved remote images cannot start another extraction', async () => {
  let called = false;
  const api = service(async () => { called = true; });
  for (const image of ['', 'https://example.test/license.jpg']) {
    await assert.rejects(api.extractLicenseDetails(image));
  }
  assert.equal(called, false);
});

test('partial results are rejected and network or malformed-response failures stay failures', async () => {
  const api = service(async () => ({ data: { fields: { document_number: null, expires_at: null, full_name: null, address: null } } }));
  await assert.rejects(api.extractLicenseDetails('file:///license.jpg'));
  for (const key of ['document_number', 'expires_at', 'full_name', 'address']) {
    const fields = { document_number: 'X99-11-123456', expires_at: '2035-12-31', full_name: 'CUSTOMER SAMPLE', address: '123 EXAMPLE ROAD', [key]: null };
    await assert.rejects(service(async () => ({ data: { fields } })).extractLicenseDetails('file:///license.jpg'));
  }
  const failure = new Error('offline');
  await assert.rejects(service(async () => { throw failure; }).extractLicenseDetails('file:///license.jpg'), error => error === failure);
  await assert.rejects(service(async () => ({ data: {} })).extractLicenseDetails('file:///license.jpg'));
});

test('the extraction contract requires explicit consent and the current document notice', () => {
  const input = { document: 'file:///license.jpg', ocr_consent: true, privacy_notice_version: 'document-privacy-v1' };
  assert.equal(schemas.licenseOcrRequestSchema.safeParse(input).success, true);
  assert.equal(schemas.licenseOcrRequestSchema.safeParse({ ...input, ocr_consent: false }).success, false);
  assert.equal(schemas.licenseOcrRequestSchema.safeParse({ ...input, privacy_notice_version: 'old' }).success, false);
});

test('unreadable optional DL Codes preserve a complete scan and remain available for manual entry', async () => {
  const fields = { document_number: 'X99-11-000001', expires_at: '2035-12-31', full_name: 'CUSTOMER SAMPLE', address: '123 EXAMPLE ROAD', dl_codes: null };
  const result = await service(async () => ({ data: { fields } })).extractLicenseDetails('file:///license.jpg');
  assert.equal(result.dl_codes, null);
  assert.equal(result.document_number, fields.document_number);
});

test('final license submission includes all corrected fields and both images in one request', async () => {
  const calls = [];
  const api = service(async (...args) => { calls.push(args); return { data: { statusKey: 'pending' } }; });
  const result = await api.uploadCustomerDocument('driver-license', {
    driverLicenseFullName: ' CORRECTED NAME ', driverLicenseAddress: ' CORRECTED ADDRESS ',
    driverLicenseDlCodes: ' B, B1, B2 ',
    driverLicenseNumber: 'X99-11-123456', driverLicenseExpirationDate: '2035-12-31',
    driverLicenseFront: 'file:///front.jpg', driverLicenseBack: 'file:///back.jpg',
  }, 'document-privacy-v1');
  assert.equal(result.statusKey, 'pending');
  const [path, body, options] = calls[0];
  assert.equal(path, '/mobile/documents/upload');
  const entries = Object.fromEntries(body.entries);
  assert.equal(entries.full_name, 'CORRECTED NAME');
  assert.equal(entries.address, 'CORRECTED ADDRESS');
  assert.equal(entries.dl_codes, 'B, B1, B2');
  assert.equal(entries.document_number, 'X99-11-123456');
  assert.equal(entries.front_file.uri, 'file:///front.jpg');
  assert.equal(entries.back_file.uri, 'file:///back.jpg');
  assert.equal(options.allowNetworkFallback, false);
  assert.equal(calls.length, 1);
});
