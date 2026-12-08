import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, imports = {}) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(source, { exports, require(name) {
    if (name in imports) return imports[name];
    throw new Error(`Unexpected dependency ${name}`);
  } });
  return exports;
}
const actions = load('./booking-next-action.ts');
const progress = load('./booking-rental-progress.ts', { './booking-next-action': actions });
const { bookingRentalProgress, currentBookingRentalStage } = progress;
const base = { statusKey: 'pending', readiness: {}, telematicsHandover: undefined };
const done = (record, stage) => bookingRentalProgress(record).find(step => step.stage === stage).done;

test('unstarted and terminal bookings never acquire a current rental step or false completion', () => {
  for (const statusKey of ['pending', 'rejected', 'cancelled', 'no_show']) {
    const record = { ...base, statusKey };
    assert.equal(currentBookingRentalStage(record), null);
    assert.ok(bookingRentalProgress(record).every(step => !step.done));
  }
});

test('the current milestone follows the saved rental state and receipt, not a missing older flag', () => {
  assert.equal(currentBookingRentalStage({ ...base, statusKey: 'confirmed' }), 'confirmed');
  assert.equal(currentBookingRentalStage({ ...base, statusKey: 'ongoing' }), 'active-rental');
  assert.equal(currentBookingRentalStage({ ...base, statusKey: 'ongoing', lateReturn: { vehicleReceivedAt: '2026-12-07T04:00:00Z' } }), 'vehicle-received');
  assert.equal(currentBookingRentalStage({ ...base, statusKey: 'returned' }), 'returned');
  assert.equal(currentBookingRentalStage({ ...base, statusKey: 'completed' }), 'completed');
  assert.equal(done({ ...base, statusKey: 'returned' }, 'completed'), false);
  assert.equal(done({ ...base, statusKey: 'returned' }, 'incoming'), false);
});

test('inspection and charge completion still require the existing readiness evidence', () => {
  const record = { ...base, statusKey: 'confirmed', readiness: { outgoingFinalized: true, incomingFinalized: false, returnChargesFinalized: false } };
  assert.equal(done(record, 'outgoing'), true);
  assert.equal(currentBookingRentalStage(record), 'outgoing');
  assert.equal(done(record, 'incoming'), false);
  assert.equal(done(record, 'charges'), false);
  record.readiness.incomingFinalized = true;
  record.readiness.returnChargesFinalized = true;
  assert.equal(done(record, 'incoming'), true);
  assert.equal(done(record, 'charges'), true);
});

test('device and calibration stages are optional and need their exact passed checks', () => {
  assert.equal(bookingRentalProgress(base).some(step => step.stage === 'calibration'), false);
  const record = { ...base, statusKey: 'confirmed', telematicsSetupStatus: 'in_progress', telematicsHandover: { steps: [] } };
  assert.equal(done(record, 'handover'), true);
  assert.equal(done(record, 'device-setup'), false);
  assert.equal(done(record, 'calibration'), false);
  record.telematicsHandover.steps = [...actions.TELEMATICS_DEVICE_STEPS, 'stationary_calibration', 'forward_calibration'].map(type => ({ type, status: 'passed' }));
  assert.equal(done(record, 'device-setup'), true);
  assert.equal(done(record, 'calibration'), true);
  record.telematicsHandover.steps.find(step => step.type === 'forward_calibration').status = 'failed';
  assert.equal(done(record, 'calibration'), false);
  const steps = bookingRentalProgress(record);
  assert.equal(new Set(steps.map(step => step.stage)).size, steps.length);
});

test('each circle opens only its stage view, with an accessible completion state', () => {
  const jsx = (type, props) => ({ type, props });
  const viewed = [];
  const { BookingRentalProgress } = load('./components/BookingRentalProgress.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: { useEffect() {}, useRef: () => ({ current: null }) },
    'lucide-react': { Check: 'Check' },
    '@/components/ui/button': { Button: 'Button' },
    '@/lib/utils': { cn: (...values) => values.filter(Boolean).join(' ') },
    '../booking-rental-progress': progress,
  });
  const booking = { ...base, statusKey: 'returned' };
  const tree = BookingRentalProgress({ booking, onView: value => viewed.push(value) });
  const buttons = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Button') buttons.push(node.props);
    for (const child of [node.props?.children].flat(Infinity)) visit(child);
  }
  visit(tree);
  const steps = bookingRentalProgress(booking);
  assert.equal(buttons.length, steps.length);
  buttons.forEach((button, index) => {
    assert.equal(button.type, 'button');
    assert.equal(button.disabled, undefined);
    assert.equal(button['aria-label'], `View ${steps[index].label}, ${steps[index].done ? 'complete' : 'pending'}`);
    button.onClick();
    assert.equal(viewed[index], steps[index].stage);
  });
  assert.equal(buttons.filter(button => button['aria-current'] === 'step').length, 1);
  assert.equal(booking.statusKey, 'returned');
});
