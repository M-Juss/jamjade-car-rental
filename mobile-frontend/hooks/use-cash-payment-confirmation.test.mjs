import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const compiled = ts.transpileModule(readFileSync(new URL('./use-cash-payment-confirmation.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function harness() {
  const exports = {}, alerts = [];
  let cleanup;
  vm.runInNewContext(compiled, { exports, require(name) {
    if (name === 'react') return { useRef: value => ({ current: value }), useEffect: effect => { cleanup = effect(); } };
    if (name === 'react-native') return { Alert: { alert: (title, message, buttons, options) => alerts.push({ title, message, buttons, options }) } };
    throw new Error(`Unexpected dependency: ${name}`);
  } });
  return { confirm: exports.useCashPaymentConfirmation(), alerts, unmount: () => cleanup() };
}

test('cash booking waits for explicit confirmation and explains pending manual receipt', async () => {
  const h = harness(); let submitted = 0;
  h.confirm('booking', () => { submitted++; });
  assert.equal(submitted, 0);
  assert.match(h.alerts[0].message, /booking will stay pending/);
  assert.match(h.alerts[0].message, /staff manually confirms receipt/);
  assert.equal(h.alerts[0].buttons[1].text, 'Submit booking');
  await h.alerts[0].buttons[1].onPress();
  assert.equal(submitted, 1);
});

for (const dismissal of ['cancel', 'dismiss']) test(`${dismissal} sends no request and permits reopening`, async () => {
  const h = harness(); let submitted = 0;
  h.confirm('booking', () => { submitted++; });
  if (dismissal === 'cancel') h.alerts[0].buttons[0].onPress(); else h.alerts[0].options.onDismiss();
  await h.alerts[0].buttons[1].onPress();
  assert.equal(submitted, 0);
  h.confirm('booking', () => { submitted++; });
  assert.equal(h.alerts.length, 2);
});

test('balance confirmation describes pending payment without changing the booking status', async () => {
  const h = harness(); let submitted = 0;
  h.confirm('balance', () => { submitted++; });
  assert.doesNotMatch(h.alerts[0].message, /booking/i);
  assert.match(h.alerts[0].message, /balance will update after verification/);
  await h.alerts[0].buttons[1].onPress();
  assert.equal(submitted, 1);
});

test('repeated taps cannot stack dialogs or submit twice while a request is in flight', async () => {
  const h = harness(); let submitted = 0, finish;
  const submit = () => { submitted++; return new Promise(resolve => { finish = resolve; }); };
  h.confirm('booking', submit); h.confirm('booking', submit);
  assert.equal(h.alerts.length, 1);
  const pending = h.alerts[0].buttons[1].onPress();
  h.alerts[0].options.onDismiss();
  h.confirm('booking', submit);
  await h.alerts[0].buttons[1].onPress();
  assert.equal(submitted, 1);
  assert.equal(h.alerts.length, 1);
  finish(); await pending;
  h.confirm('booking', submit);
  assert.equal(h.alerts.length, 2);
});

test('a stale cancelled dialog cannot submit a newer attempt', async () => {
  const h = harness(); let submitted = 0;
  h.confirm('booking', () => { submitted++; });
  h.alerts[0].buttons[0].onPress();
  h.confirm('balance', () => { submitted++; });
  await h.alerts[0].buttons[1].onPress();
  assert.equal(submitted, 0);
  await h.alerts[1].buttons[1].onPress();
  assert.equal(submitted, 1);
});

test('leaving the payment screen prevents a queued confirmation from submitting', async () => {
  const h = harness(); let submitted = 0;
  h.confirm('booking', () => { submitted++; }); h.unmount();
  await h.alerts[0].buttons[1].onPress();
  assert.equal(submitted, 0);
});

test('a failed submission releases the confirmation guard for an explicit retry', async () => {
  const h = harness();
  h.confirm('booking', async () => { throw new Error('Request failed'); });
  await assert.rejects(h.alerts[0].buttons[1].onPress(), /Request failed/);
  h.confirm('booking', () => {});
  assert.equal(h.alerts.length, 2);
});
