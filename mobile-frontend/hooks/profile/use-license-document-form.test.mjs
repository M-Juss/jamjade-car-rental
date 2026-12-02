import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as zod from 'zod';

function compile(path, imports) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, AbortController, Error, require(name) {
    if (name in imports) return imports[name];
    throw new Error(`Unexpected import: ${name}`);
  } });
  return exports;
}
const schemas = compile('../../validation/profile/license-ocr.ts', { zod });
const flow = compile('../../lib/customer/license-document-flow.ts', { '@/validation/profile/license-ocr': schemas });
const fields = { full_name: 'CUSTOMER SAMPLE', address: '123 EXAMPLE ROAD', document_number: 'X99-11-123456', expires_at: '2035-12-31', dl_codes: 'A, A1, B' };
class ApiError extends Error { constructor(message, status, errors) { super(message); this.status = status; this.errors = errors; } }
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }

function harness({ extract = async () => fields, upload = async () => ({ statusKey: 'pending' }), status = 'verified' } = {}) {
  const customer = { documents: {}, documentStatuses: { 'driver-license': status } };
  const hooks = [], effects = [], calls = [], uploads = [], saved = [], alerts = [], discarded = [];
  const values = {}, errors = {};
  let initialized = false, accepted = true, focused = true, cursor = 0, current, completed = 0;
  const react = {
    useRef(initial) { const index = cursor++; return hooks[index] ??= { current: initial }; },
    useReducer(reducer, initial) { const index = cursor++; if (!(index in hooks)) hooks[index] = initial; return [hooks[index], action => { hooks[index] = reducer(hooks[index], action); }]; },
    useEffect(callback, deps) {
      const index = cursor++, previous = hooks[index];
      if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) effects.push(() => { previous?.cleanup?.(); hooks[index] = { deps, cleanup: callback() }; });
    },
  };
  const form = {
    formState: { errors, isSubmitting: false }, control: {},
    setValue(key, value) { values[key] = value; }, clearErrors(key) { delete errors[key]; },
    setError(key, error) { errors[key] = error; }, handleSubmit: callback => () => callback({ ...values }),
  };
  const module = compile('./use-license-document-form.ts', {
    react, '@react-navigation/native': { useIsFocused: () => focused },
    '@hookform/resolvers/zod': { zodResolver: () => undefined },
    'react-hook-form': { useForm: options => { if (!initialized) { Object.assign(values, options.defaultValues); initialized = true; } return form; } },
    'react-native': { Alert: { alert: (...args) => alerts.push(args) } },
    '@/components/profile/DocumentPrivacyNotice': { DOCUMENT_PRIVACY_VERSION: 'document-privacy-v1', useDocumentPrivacyAgreement: () => ({ accepted }) },
    '@/lib/customer/customer-store': { useCustomer: () => customer, submitCustomerDocument: (...args) => saved.push(args) },
    '@/lib/customer/license-document-flow': flow,
    '@/services/api/document.service': {
      extractLicenseDetails: (uri, signal) => { calls.push({ uri, signal }); return extract(uri, signal); },
      uploadCustomerDocument: async (...args) => { uploads.push(args); return upload(...args); },
    },
    '@/services/documents/license-photo-files': { discardLicensePhoto: uri => discarded.push(uri) },
    '@/services/http': { ApiError }, '@/validation/profile/schemas': { getCustomerDocumentSchema: () => ({}) },
    '@/validation/profile/license-ocr': schemas,
  });
  function render() { cursor = 0; current = module.useLicenseDocumentForm(() => { completed++; }); effects.splice(0).forEach(effect => effect()); return current; }
  render();
  return {
    get current() { return current; }, get completed() { return completed; },
    render, values, errors, calls, uploads, saved, alerts, discarded,
    blur() { focused = false; render(); }, withdraw() { accepted = false; render(); },
    unmount() { hooks.forEach(hook => hook?.cleanup?.()); },
  };
}
async function accept(h, side, uri = `file:///${side}.jpg`, owned = false) {
  const result = await h.current.checkImage(side, uri, new AbortController().signal);
  h.current.acceptImage(side, uri, result, owned);
  h.render();
}
async function review(h) { await accept(h, 'front'); await accept(h, 'back'); }

test('front scanning precedes the back, and both images are required before submission', async () => {
  const h = harness();
  await h.current.onSubmit();
  assert.equal(h.uploads.length, 0);
  assert.equal(h.current.capture.step, 'front');
  await accept(h, 'front');
  assert.equal(h.current.capture.step, 'back');
  assert.equal(h.values.driverLicenseFullName, fields.full_name);
  assert.equal(h.values.driverLicenseAddress, fields.address);
  assert.equal(h.values.driverLicenseDlCodes, fields.dl_codes);
  await h.current.onSubmit();
  assert.equal(h.uploads.length, 0);
  await accept(h, 'back');
  assert.equal(h.current.capture.step, 'review');
  await h.current.onSubmit();
  assert.equal(h.uploads.length, 1);
  assert.equal(h.saved[0][2].statusKey, 'pending');
  assert.equal(h.completed, 1);
});

test('an unreadable front stays on capture and cannot be bypassed by manual fields', async () => {
  const h = harness({ extract: async () => { throw new ApiError('Incomplete', 422, { document: ['Could not read address. Retake the license front or choose a clearer image.'] }); } });
  await assert.rejects(accept(h, 'front'), /Could not read address/);
  h.values.driverLicenseFullName = 'MANUAL NAME';
  h.values.driverLicenseAddress = 'MANUAL ADDRESS';
  h.values.driverLicenseFront = 'file:///front.jpg';
  h.values.driverLicenseBack = 'file:///back.jpg';
  await h.current.onSubmit();
  assert.equal(h.current.capture.step, 'front');
  assert.equal(h.uploads.length, 0);
});

test('review fields stay editable and saved corrections are sent only after both images pass', async () => {
  const h = harness();
  await review(h);
  h.current.form.setValue('driverLicenseFullName', 'CORRECTED NAME');
  h.current.form.setValue('driverLicenseAddress', 'CORRECTED ADDRESS');
  h.current.form.setValue('driverLicenseDlCodes', 'B, B1');
  await h.current.onSubmit();
  assert.equal(h.uploads[0][1].driverLicenseFullName, 'CORRECTED NAME');
  assert.equal(h.uploads[0][1].driverLicenseAddress, 'CORRECTED ADDRESS');
  assert.equal(h.uploads[0][1].driverLicenseDlCodes, 'B, B1');
});

test('returning through front and back preserves images and manual corrections without rescanning unchanged bytes', async () => {
  const h = harness();
  await review(h);
  h.current.form.setValue('driverLicenseFullName', 'CORRECTED NAME');
  h.current.form.setValue('driverLicenseDlCodes', 'B, B1');
  h.current.dispatch({ type: 'showFront' }); h.render();
  await accept(h, 'front');
  assert.equal(h.current.capture.back, 'file:///back.jpg');
  await accept(h, 'back');
  assert.equal(h.values.driverLicenseFullName, 'CORRECTED NAME');
  assert.equal(h.values.driverLicenseDlCodes, 'B, B1');
  assert.equal(h.calls.length, 1);
  await accept(h, 'front', 'file:///replacement.jpg');
  assert.equal(h.calls.length, 2);
  assert.equal(h.values.driverLicenseFullName, fields.full_name);
  assert.equal(h.values.driverLicenseDlCodes, fields.dl_codes);
});

for (const cancel of ['blur', 'withdraw', 'unmount']) {
  test(`${cancel} blocks late gallery callbacks and discards pending scan results`, async () => {
    const result = deferred(), h = harness({ extract: () => result.promise });
    const callback = h.current.checkImage;
    const scan = callback('front', 'file:///front.jpg', new AbortController().signal);
    const rejected = assert.rejects(scan, /canceled/);
    h[cancel]();
    assert.equal(h.calls[0].signal.aborted, true);
    result.resolve(fields);
    await rejected;
    await assert.rejects(callback('front', 'file:///new.jpg', new AbortController().signal));
    assert.equal(h.calls.length, 1);
    assert.equal(h.values.driverLicenseFront, '');
  });
}

test('a server scan rejection returns to the front and requires a new successful scan', async () => {
  const h = harness({ upload: async () => { throw new ApiError('Incomplete', 422, { front_file: ['Could not read address.'] }); } });
  await review(h);
  await h.current.onSubmit(); h.render();
  assert.equal(h.current.capture.step, 'front');
  assert.equal(h.current.capture.fields, null);
  assert.equal(h.alerts.length, 1);
  await accept(h, 'front');
  assert.equal(h.calls.length, 2);
  assert.equal(h.saved.length, 0);
});

test('server field errors appear on their review inputs without a duplicate dialog', async () => {
  const h = harness({ upload: async () => { throw new ApiError('Invalid', 422, { full_name: ['Use at most 200 characters.'], dl_codes: ['Use at most 100 characters.'] }); } });
  await review(h); await h.current.onSubmit(); h.render();
  assert.equal(h.current.capture.step, 'review');
  assert.equal(h.errors.driverLicenseFullName.message, 'Use at most 200 characters.');
  assert.equal(h.errors.driverLicenseDlCodes.message, 'Use at most 100 characters.');
  assert.equal(h.alerts.length, 0);
});

test('network failure keeps the review retryable and duplicate submissions are blocked', async () => {
  const pending = deferred(), h = harness({ upload: () => pending.promise });
  await review(h);
  const first = h.current.onSubmit();
  await h.current.onSubmit();
  assert.equal(h.uploads.length, 1);
  pending.resolve({ statusKey: 'pending' }); await first;
  const offline = harness({ upload: async () => { throw new Error('Offline'); } });
  await review(offline); await offline.current.onSubmit(); offline.render();
  assert.equal(offline.current.capture.step, 'review');
  assert.equal(offline.saved.length, 0);
  assert.equal(offline.alerts.length, 1);
});

test('Pending documents cannot start editing and cancel cleans owned captures only', async () => {
  const pending = harness({ status: 'pending-review' });
  await assert.rejects(accept(pending, 'front'));
  const h = harness();
  await accept(h, 'front', 'file:///capture.jpg', true);
  await accept(h, 'back', 'file:///gallery.jpg', false);
  h.unmount();
  assert.deepEqual(h.discarded, ['file:///capture.jpg']);
  assert.equal(h.saved.length, 0);
});
