import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function loadStore() {
  const source = fs.readFileSync(new URL('./booking-details-draft.ts', import.meta.url), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports });
  return exports;
}

const values = { rentalDate: '2027-01-01', returnDate: '2027-01-03', pickupOption: 'delivery', pickupLocation: 'Test pickup', notes: 'Gate pickup', deliveryTime: '10:00', driverOption: 'owners_driver', ownerDriverCoverage: 'metro_manila', numberOfDays: 2, canSelfDrive: true, selfDriveMessage: '' };

test('restores entered details and quote after leaving and reopening the form', () => {
  const store = loadStore();
  store.saveBookingDetailsDraft('customer-vehicle', values, { id: 'quote-1' });
  const restored = store.getBookingDetailsDraft('customer-vehicle');
  assert.equal(JSON.stringify(restored.values), JSON.stringify(values));
  assert.equal(restored.deliveryQuote.id, 'quote-1');
  restored.values.pickupLocation = 'Changed in caller';
  assert.equal(store.getBookingDetailsDraft('customer-vehicle').values.pickupLocation, 'Test pickup');
});

test('isolates drafts by customer, vehicle and booking revision', () => {
  const store = loadStore();
  const key = JSON.stringify(['customer-a', 'vehicle-a', null]);
  store.saveBookingDetailsDraft(key, values, null);
  for (const other of [['customer-b', 'vehicle-a', null], ['customer-a', 'vehicle-b', null], ['customer-a', 'vehicle-a', 'revision']]) {
    assert.equal(store.getBookingDetailsDraft(JSON.stringify(other)), null);
  }
  assert.equal(store.getBookingDetailsDraft(null), null);
});

test('clears a draft on account cleanup or successful submission', () => {
  const store = loadStore();
  store.saveBookingDetailsDraft('key', values, null);
  store.clearBookingDetailsDraft();
  assert.equal(store.getBookingDetailsDraft('key'), null);
  store.saveBookingDetailsDraft(null, values, null);
  assert.equal(store.getBookingDetailsDraft('key'), null);
});
