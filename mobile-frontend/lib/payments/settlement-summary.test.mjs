import assert from 'node:assert/strict';
import test from 'node:test';
import { canSettleCustomerBalance } from './settlement-summary.ts';

const partial = { status: 'Confirmed', paymentStatus: 'Partially Paid', remainingBalance: 1750, cashPayments: [] };
test('cash and online down payments expose settlement from each payable booking state', () => {
  for (const paymentMethod of ['Cash', 'PayPal']) for (const status of ['Pending', 'Confirmed', 'Active', 'Ongoing', 'Returned']) {
    assert.equal(canSettleCustomerBalance({ ...partial, status, paymentMethod }), true);
  }
});

test('settlement actions respect unpaid requests, received totals and terminal bookings', () => {
  for (const status of ['Completed', 'Cancelled', 'Rejected', 'No-show']) assert.equal(canSettleCustomerBalance({ ...partial, status }), false);
  assert.equal(canSettleCustomerBalance({ ...partial, remainingBalance: 0 }), false);
  assert.equal(canSettleCustomerBalance({ ...partial, paymentStatus: 'Unpaid' }), false);
  assert.equal(canSettleCustomerBalance({ ...partial, cashPayments: [{ status: 'pending' }] }), false);
  assert.equal(canSettleCustomerBalance({ ...partial, cashPayments: [{ status: 'completed' }, { status: 'abandoned' }] }), true);
});
