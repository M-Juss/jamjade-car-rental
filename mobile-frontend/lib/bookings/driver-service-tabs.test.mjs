import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./driver-service-tabs.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports });
const { driverServiceTab } = exports;

test('pre-release pickup work belongs to Active only after saved departure and stays there after arrival', () => {
  assert.equal(driverServiceTab({ status: 'Confirmed', driverWorkflow: { status: 'assigned', setupComplete: true } }), 'Upcoming');
  for (const status of ['on_way', 'arrived']) {
    assert.equal(driverServiceTab({ status: 'Confirmed', driverWorkflow: { status } }), 'Active');
    // Setup recovery does not move an already departed service back to Upcoming.
    assert.equal(driverServiceTab({ status: 'Confirmed', driverWorkflow: { status, setupComplete: false } }), 'Active');
  }
  for (const status of ['Active', 'Ongoing']) assert.equal(driverServiceTab({ status }), 'Active');
});

test('terminal booking status overrides earlier pickup progress and absent progress stays Upcoming', () => {
  for (const status of ['Returned', 'Completed', 'Cancelled', 'Rejected', 'No-show']) {
    assert.equal(driverServiceTab({ status, driverWorkflow: { status: 'on_way' } }), 'History');
  }
  for (const status of ['Pending', 'Confirmed']) assert.equal(driverServiceTab({ status }), 'Upcoming');
});
