import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const compiled = ts.transpileModule(readFileSync(new URL('./DriverWorkflowForm.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function form(workflow, update = async () => ({ status: 'Confirmed' })) {
  const routes = [];
  const calls = [];
  const armed = [];
  const saved = [];
  const errors = [];
  let action;
  const pending = [];
  let confirmation;
  let dialog;
  class ApiError extends Error {}
  const exports = {};
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(compiled, { exports, encodeURIComponent, require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'react') return { useEffect() {}, useRef: value => ({ current: value }), useState: value => [value, value => errors.push(value)] };
    if (name === 'react-native') return { Text: 'Text', View: 'View', AppState: { currentState: 'active' }, Alert: { alert: (title, message, buttons) => { dialog = { title, message, buttons }; confirmation = buttons.at(-1).onPress; } } };
    if (name === 'expo-router') return { useRouter: () => ({ push: route => routes.push(route) }) };
    if (name === '@hookform/resolvers/zod') return { zodResolver: () => undefined };
    if (name === 'react-hook-form') return { useForm: () => ({
      handleSubmit: callback => () => { const request = callback({ action }); pending.push(request); return request; },
      setValue: (_field, value) => { action = value; }, formState: { isSubmitting: false },
    }) };
    if (name === '@/components/bookings/ActionButton') return { ActionButton: 'ActionButton' };
    if (name === '@/services/api/driver-workflow.service') return { updateDriverWorkflow: async (id, payload) => { calls.push({ id, ...payload }); return update(); } };
    if (name === '@/lib/telematics/driver-release-start') return { armDriverReleaseStart: (...args) => armed.push(args) };
    if (name === '@/services/http') return { ApiError };
    if (name === '@/validation/booking/driver-workflow') return { driverWorkflowSchema: {} };
    throw new Error(`Unexpected dependency: ${name}`);
  } });
  const tree = exports.DriverWorkflowForm({ operatorId: 7, bookingId: 42, bookingCode: 'BK/42', workflow, onUpdated: value => saved.push(value) });
  function nodes(node) {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(nodes);
    return [node, ...nodes(node.props?.children)];
  }
  const buttons = nodes(tree).filter(node => node.type === 'ActionButton');
  return { armed, routes, calls, saved, errors, buttons, wait: () => Promise.all(pending), confirm: () => confirmation(), dialog: () => dialog };
}

test('before setup finishes only Begin setup is shown using the canonical booking reference', () => {
  for (const status of ['assigned', 'on_way', 'arrived']) {
    const current = form({ status, setupComplete: false, canBeginSetup: true, canReportOnWay: true, canReportArrival: true });
    assert.equal(current.buttons.length, 1);
    assert.equal(current.buttons[0].props.label, 'Begin setup');
    current.buttons[0].props.onPress();
    assert.deepEqual(current.routes, ['/driver-telematics/BK%2F42']);
    assert.equal(current.calls.length, 0);
  }
});

test('setup and pickup actions retain server permission gates', () => {
  assert.equal(form({ status: 'assigned', setupComplete: false, canBeginSetup: false }).buttons[0].props.disabled, true);
  assert.equal(form({ status: 'assigned', setupComplete: true, canReportOnWay: false }).buttons[0].props.disabled, true);
  assert.equal(form({ status: 'on_way', setupComplete: true, canReportArrival: false }).buttons[0].props.disabled, true);
});

test('release needs confirmation and cannot submit twice while the first request is pending', async () => {
  let complete;
  const response = new Promise(resolve => { complete = resolve; });
  const current = form({ status: 'arrived', setupComplete: true, canStartRental: true }, () => response);
  current.buttons[0].props.onPress();
  assert.equal(current.calls.length, 0);
  current.confirm();
  current.confirm();
  assert.equal(current.calls.length, 1);
  assert.equal(current.calls[0].id, 42);
  assert.equal(current.calls[0].action, 'start_rental');
  complete({ status: 'Active' });
  await current.wait();
  assert.equal(current.saved.length, 1);
  assert.equal(current.saved[0].status, 'Active');
  assert.deepEqual(current.armed, [[7, 'BK/42']]);
});

test('network failure keeps the workflow retryable and does not invoke a saved-state callback', async () => {
  const current = form({ status: 'on_way', setupComplete: true, canReportArrival: true }, async () => { throw new Error('Synthetic offline failure'); });
  current.buttons[0].props.onPress();
  current.confirm();
  await current.wait();
  assert.equal(current.saved.length, 0);
  assert.equal(current.armed.length, 0);
  assert.ok(current.errors.some(Boolean));
  current.buttons[0].props.onPress();
  current.confirm();
  await current.wait();
  assert.equal(current.calls.length, 2);
});

for (const [status, action, label, title] of [
  ['assigned', 'on_way', 'On my way to pickup', 'On your way to pickup?'],
  ['on_way', 'arrived', 'Arrived at pickup', 'Arrived at pickup?'],
]) test(`${label} is blue and requires confirmation before saving pickup progress`, async () => {
  let complete;
  const response = new Promise(resolve => { complete = resolve; });
  const current = form({ status, setupComplete: true, canReportOnWay: true, canReportArrival: true }, () => response);
  assert.equal(current.buttons.length, 1);
  assert.equal(current.buttons[0].props.label, label);
  assert.equal(current.buttons[0].props.variant, 'primary');
  current.buttons[0].props.onPress();
  assert.equal(current.calls.length, 0);
  assert.equal(current.dialog().title, title);
  assert.match(current.dialog().message, /customer will be notified/);
  assert.equal(current.dialog().buttons[0].style, 'cancel');
  assert.equal(current.dialog().buttons[0].onPress, undefined);
  current.confirm();
  current.confirm();
  assert.equal(current.calls.length, 1);
  assert.equal(current.calls[0].action, action);
  complete({ status: 'Confirmed' });
  await current.wait();
  assert.equal(current.saved.length, 1);
});
