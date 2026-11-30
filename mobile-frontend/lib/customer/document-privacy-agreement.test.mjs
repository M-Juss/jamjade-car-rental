import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync(new URL('./document-privacy-agreement.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function store(saved = new Map(), overrides = {}) {
  const exports = {};
  let reads = 0;
  vm.runInNewContext(source, { exports, require(name) {
    assert.equal(name, 'expo-secure-store');
    return {
      getItemAsync: async key => { reads++; return saved.get(key) ?? null; },
      setItemAsync: async (key, value) => { saved.set(key, value); },
      deleteItemAsync: async key => { saved.delete(key); },
      ...overrides,
    };
  } });
  return { ...exports, get reads() { return reads; } };
}

test('a customer agreement survives a new app runtime and stays separate from other accounts', async () => {
  const saved = new Map();
  const first = store(saved);
  await first.restoreDocumentPrivacyAgreement(12);
  assert.equal(first.getDocumentPrivacyAgreement(12).accepted, false);
  await first.saveDocumentPrivacyAgreement(12, true);
  const restarted = store(saved);
  assert.equal(restarted.getDocumentPrivacyAgreement(12).isLoading, true);
  await restarted.restoreDocumentPrivacyAgreement(12);
  assert.equal(restarted.getDocumentPrivacyAgreement(12).accepted, true);
  await restarted.restoreDocumentPrivacyAgreement(99);
  assert.equal(restarted.getDocumentPrivacyAgreement(99).accepted, false);
  assert.equal(restarted.getDocumentPrivacyAgreement(null).accepted, false);
  assert.equal(first.getDocumentPrivacyAgreement(12).accepted, true);
});

test('explicitly unchecking is remembered after reopening the app', async () => {
  const saved = new Map();
  const first = store(saved);
  await first.saveDocumentPrivacyAgreement(12, true);
  await first.saveDocumentPrivacyAgreement(12, false);
  assert.equal(first.getDocumentPrivacyAgreement(12).accepted, false);
  const restarted = store(saved);
  await restarted.restoreDocumentPrivacyAgreement(12);
  assert.equal(restarted.getDocumentPrivacyAgreement(12).accepted, false);
  assert.equal(saved.size, 0);
});

test('an older or malformed saved version never accepts the current notice', async () => {
  for (const value of ['old-notice', '', 'true']) {
    const current = store(new Map([['jamjade.mobile.document_privacy.12', value]]));
    await current.restoreDocumentPrivacyAgreement(12);
    assert.equal(current.getDocumentPrivacyAgreement(12).accepted, false);
  }
});

test('concurrent subscribers share a single restore and receive stable snapshots', async () => {
  let finish;
  const current = store(new Map(), { getItemAsync: () => { currentReadCount++; return new Promise(resolve => { finish = resolve; }); } });
  let currentReadCount = 0;
  let notifications = 0;
  const unsubscribe = current.subscribeDocumentPrivacyAgreement(() => { notifications++; });
  const snapshot = current.getDocumentPrivacyAgreement(12);
  const restores = [current.restoreDocumentPrivacyAgreement(12), current.restoreDocumentPrivacyAgreement(12)];
  assert.equal(current.getDocumentPrivacyAgreement(12), snapshot);
  assert.equal(currentReadCount, 1);
  finish(current.DOCUMENT_PRIVACY_VERSION);
  await Promise.all(restores);
  assert.equal(notifications, 1);
  assert.equal(current.getDocumentPrivacyAgreement(12).accepted, true);
  unsubscribe();
  await current.saveDocumentPrivacyAgreement(12, false);
  assert.equal(notifications, 1);
});

test('a delayed restore for another customer cannot change the active customer choice', async () => {
  let finish;
  const current = store(new Map(), { getItemAsync: key => key.endsWith('.12') ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(null) });
  const pending = current.restoreDocumentPrivacyAgreement(12);
  await current.restoreDocumentPrivacyAgreement(99);
  finish(current.DOCUMENT_PRIVACY_VERSION);
  await pending;
  assert.equal(current.getDocumentPrivacyAgreement(12).accepted, true);
  assert.equal(current.getDocumentPrivacyAgreement(99).accepted, false);
});

test('storage failures never silently grant acceptance and an explicit retry can save it', async () => {
  let unavailable = true;
  const current = store(new Map(), {
    getItemAsync: async () => { throw new Error('Unavailable'); },
    setItemAsync: async () => { if (unavailable) throw new Error('Unavailable'); },
  });
  await current.restoreDocumentPrivacyAgreement(12);
  assert.equal(current.getDocumentPrivacyAgreement(12).accepted, false);
  assert.ok(current.getDocumentPrivacyAgreement(12).error);
  await current.saveDocumentPrivacyAgreement(12, true);
  assert.equal(current.getDocumentPrivacyAgreement(12).accepted, false);
  assert.equal(current.getDocumentPrivacyAgreement(12).isSaving, false);
  unavailable = false;
  await current.saveDocumentPrivacyAgreement(12, true);
  assert.equal(current.getDocumentPrivacyAgreement(12).accepted, true);
  assert.equal(current.getDocumentPrivacyAgreement(12).error, '');
});

test('a failed uncheck stays visibly accepted for retry, but an invalid notice is always blocked', async () => {
  const current = store(new Map(), { deleteItemAsync: async () => { throw new Error('Unavailable'); } });
  await current.saveDocumentPrivacyAgreement(12, true);
  await current.saveDocumentPrivacyAgreement(12, false);
  assert.equal(current.getDocumentPrivacyAgreement(12).accepted, true);
  assert.ok(current.getDocumentPrivacyAgreement(12).error);
  await current.invalidateDocumentPrivacyAgreement(12);
  assert.equal(current.getDocumentPrivacyAgreement(12).accepted, false);
});
