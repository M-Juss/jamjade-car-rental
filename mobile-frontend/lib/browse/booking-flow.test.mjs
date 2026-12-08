import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function loadFlow() {
  const source = fs.readFileSync(new URL('./booking-flow.ts', import.meta.url), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  const schema = { safeParse: () => ({ success: true }) };
  vm.runInNewContext(output, { exports, Date, Math, require: () => ({ bookingTermsSchema: schema, bookingReviewedPricingSchema: schema }) });
  return exports;
}

test('Payment back restores Review with the same booking and requires fresh terms acceptance', () => {
  const flow = loadFlow();
  const booking = { vehicleId: 'vehicle-1', totalAmount: 2500 };
  const id = flow.startBookingFlow(booking, 'BK-REVISION');
  flow.submitBookingTerms(id, 'signature', { version: 'policy' }, { totalAmount: 2500 });
  assert.equal(flow.getBookingFlow(id).stage, 'payment');
  const review = flow.returnBookingFlowToReview(id);
  assert.equal(review.stage, 'review');
  assert.equal(review.id, id);
  assert.equal(review.booking.totalAmount, 2500);
  assert.equal(review.bookingReference, 'BK-REVISION');
  assert.equal(review.signature, null);
  assert.equal(flow.submitBookingTerms(id, 'new signature', { version: 'policy' }, { totalAmount: 2500 }).stage, 'payment');
});

test('back navigation cannot revive a completed or stale flow', () => {
  const flow = loadFlow();
  const id = flow.startBookingFlow({ vehicleId: 'vehicle-1' });
  assert.equal(flow.returnBookingFlowToReview('other'), null);
  assert.equal(flow.getBookingFlow(id).stage, 'review');
  flow.resetBookingFlow(id);
  assert.equal(flow.returnBookingFlowToReview(id), null);
});
