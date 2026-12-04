import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

test('Staff review keeps submitted license identity separate from customer profile identity', async () => {
  const exports = {};
  const compiled = ts.transpileModule(readFileSync(new URL('./verification.service.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const record = {
    id: 1, documentType: 'drivers_license', statusKey: 'pending',
    fullName: 'LICENSE NAME', address: '123 LICENSE ROAD',
    dlCodes: 'B, B1',
    customer: { name: 'PROFILE NAME', address: '456 PROFILE ROAD', age: 26, dateOfBirth: 'Jun 15, 2000' },
    fileUrl: '/front.jpg', backFileUrl: '/back.jpg',
  };
  const imports = {
    '@/services/management/navigation.service': {}, '@/lib/table-pagination': { TABLE_PAGE_SIZE: 10 },
    '@/services/http': { resolveAssetUrl: value => value, apiGet: async () => ({ data: {
      registeredDetails: { name: 'PROFILE NAME', age: 26, dateOfBirth: 'Jun 15, 2000', address: '456 PROFILE ROAD' },
      documents: [{ type: 'drivers_license', document: record }],
    } }) },
  };
  vm.runInNewContext(compiled, { exports, URLSearchParams, require: name => imports[name] });
  const customer = await exports.getSelfDriveCustomer(1);
  const document = customer.documents[0].document;
  assert.equal(customer.registeredDetails.name, 'PROFILE NAME');
  assert.equal(customer.registeredDetails.address, '456 PROFILE ROAD');
  assert.equal(document.licenseName, 'LICENSE NAME');
  assert.equal(document.licenseAddress, '123 LICENSE ROAD');
  assert.equal(document.dlCodes, 'B, B1');
  assert.equal(document.customerName, 'PROFILE NAME');
  assert.equal(document.address, '456 PROFILE ROAD');
  assert.equal(document.age, 26);
  assert.equal(document.dateOfBirth, 'Jun 15, 2000');
});
