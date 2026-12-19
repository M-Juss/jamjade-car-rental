import * as managementPortal from '../management/portal.ts';
managementPortal.setManagementApiUser({ roles: ['owner'] });
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const source = file => ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const point = { latitude: 14.5995, longitude: 120.9842, accuracy: 5, expiresAt: '2027-01-01T00:00:00Z' };
const now = Date.parse('2026-12-08T00:00:00Z');
const address = (text = 'Sample address', location = point) => ({ address: text, location, locationAt: new Date(now).toISOString(), attribution: [{ text: 'Powered by Geoapify', url: 'https://www.geoapify.com/' }], retryAfterSeconds: 0 });
const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
function service({ data = address(), failure = false, deferred = false } = {}) {
  const exports = {}, calls = [], timers = new Map(); let resolve;
  vm.runInNewContext(source('./location-address.ts'), {
    exports, Date: class extends Date { static now() { return now; } }, AbortController,
    setTimeout: fn => { timers.set(1, fn); return 1; }, clearTimeout: id => timers.delete(id),
    require(name) {
    if (name === '@/services/management/portal') return managementPortal;
      if (name !== '@/services/http') throw new Error(name);
      return { apiGet: async (url, options) => { calls.push({ url, options }); if (failure) throw new Error('Unavailable'); if (deferred) await new Promise(done => { resolve = done; }); return { data }; } };
    },
  });
  return { lookup: exports.getFleetLocationAddress, calls, timers, resolve: () => resolve?.() };
}

test('address reads use the authorized booking endpoint and return attribution without sending coordinates or a provider key', async () => {
  const h = service(); assert.equal((await h.lookup('BK/TEST', point)).address, 'Sample address');
  assert.equal(h.calls[0].url, '/owner/fleet-tracker/BK%2FTEST/location-address');
  assert.equal(h.timers.size, 0);
});
test('invalid expired missing and aborted points make no request', async () => {
  for (const value of [{ ...point, latitude: 91 }, { ...point, longitude: NaN }, { ...point, expiresAt: '2020-01-01' }]) {
    const h = service(); assert.equal(await h.lookup('BK', value), null); assert.equal(h.calls.length, 0);
  }
  const h = service(), controller = new AbortController(); controller.abort();
  assert.equal(await h.lookup('BK', point, controller.signal), null); assert.equal(h.calls.length, 0);
  assert.equal(await h.lookup('', point), null);
});
test('failures mismatched points expiry cancellation and timeout never expose outdated addresses', async () => {
  for (const options of [{ failure: true }, { data: address('Wrong point', { ...point, latitude: 14.7 }) }, { data: address('Expired', { ...point, expiresAt: '2020-01-01' }) }]) {
    assert.equal(await service(options).lookup('BK', point), null);
  }
  for (const kind of ['abort', 'timeout']) {
    const h = service({ deferred: true }), controller = new AbortController();
    const pending = h.lookup('BK', point, controller.signal); await flush();
    if (kind === 'abort') controller.abort(); else for (const callback of h.timers.values()) callback();
    assert.equal(h.calls[0].options.signal.aborted, true); h.resolve(); assert.equal(await pending, null);
    assert.equal(h.timers.size, 0);
  }
});

function hookHarness() {
  let cursor = 0, time = now, nextTimer = 0;
  const slots = [], effects = [], timers = new Map(), requests = [], listeners = new Set();
  const exports = {}, doc = { visibilityState: 'visible', addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) };
  const hooks = {
    useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial; return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }]; },
    useRef(value) { const index = cursor++; return slots[index] ??= { current: value }; },
    useEffect(effect, dependencies) { const index = cursor++, previous = slots[index]; if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) { previous?.cleanup?.(); slots[index] = { dependencies }; effects.push(() => { slots[index].cleanup = effect(); }); } },
  };
  vm.runInNewContext(source('../../modules/management/fleet-tracker/useFleetLocationAddress.ts'), {
    exports, AbortController, document: doc, Date: class extends Date { static now() { return time; } },
    setTimeout(fn, ms) { timers.set(++nextTimer, { fn, due: time + ms }); return nextTimer; }, clearTimeout: id => timers.delete(id),
    require(name) {
    if (name === '@/services/management/portal') return managementPortal;
      if (name === 'react') return hooks;
      if (name === '@/services/fleet/location-address') return { getFleetLocationAddress: (bookingCode, point, signal) => new Promise(resolve => requests.push({ bookingCode, point, signal, resolve })) };
      throw new Error(name);
    },
  });
  return {
    render(value = point, revision = 0, booking = 'BK') { cursor = 0; const result = exports.useFleetLocationAddress(booking, value, revision); while (effects.length) effects.shift()(); return result; },
    advance(ms) { time += ms; for (const [id, timer] of [...timers]) if (timer.due <= time) { timers.delete(id); timer.fn(); } },
    visibility(value) { doc.visibilityState = value; for (const fn of listeners) fn(); },
    unmount() { for (const slot of slots) slot?.cleanup?.(); }, requests,
  };
}
test('opening fetches immediately unchanged points reuse results and moving points wait a minute with the dated address visible', async () => {
  const h = hookHarness(); assert.equal(h.render().label, 'Loading address…'); h.advance(0); assert.equal(h.requests.length, 1);
  h.requests[0].resolve(address()); await flush(); assert.equal(h.render().label, 'Sample address');
  assert.equal(h.render({ ...point, expiresAt: '2027-01-02' }).label, 'Sample address'); h.advance(30_000); assert.equal(h.requests.length, 1);
  const moved = { ...point, latitude: 14.6 };
  const old = h.render(moved); assert.equal(old.label, 'Sample address'); assert.equal(old.locationAt, new Date(now).toISOString());
  h.advance(29_999); assert.equal(h.requests.length, 1); h.advance(1); assert.equal(h.requests.length, 2);
  h.requests[1].resolve(address('New address', moved)); await flush(); assert.equal(h.render(moved).label, 'New address'); h.unmount();
});
test('closing reopening hidden tabs missing points and expiry respect collection and retention boundaries', async () => {
  const h = hookHarness(); h.render(); h.advance(0); h.requests[0].resolve(address()); await flush(); h.render();
  const moved = { ...point, latitude: 14.6 }; h.render(moved); h.visibility('hidden'); h.render(moved); h.advance(60_000); assert.equal(h.requests.length, 1);
  h.visibility('visible'); h.render(moved); h.advance(0); assert.equal(h.requests.length, 2);
  h.unmount(); assert.equal(h.requests[1].signal.aborted, true);
  const fresh = hookHarness(); fresh.render(); fresh.advance(0); assert.equal(fresh.requests.length, 1); fresh.unmount();
  const expiry = hookHarness(), short = { ...point, expiresAt: new Date(now + 20_000).toISOString() };
  expiry.render(short); expiry.advance(0); expiry.requests[0].resolve(address('Short-lived', short)); await flush(); expiry.render(short);
  expiry.advance(20_000); assert.equal(expiry.render(short).label, 'Unavailable'); assert.equal(expiry.render(null).attribution.length, 0); expiry.unmount();
});
test('outdated responses and a different rental cannot replace or inherit the displayed address', async () => {
  const h = hookHarness(); h.render(); h.advance(0);
  const moved = { ...point, latitude: 14.7 }; h.render(moved); assert.equal(h.requests[0].signal.aborted, true);
  h.requests[0].resolve(address('Outdated')); await flush(); assert.equal(h.render(moved).label, 'Loading address…');
  h.advance(60_000); h.requests[1].resolve(address('Current', moved)); await flush(); assert.equal(h.render(moved).label, 'Current');
  assert.equal(h.render(moved, 0, 'OTHER').label, 'Loading address…'); h.unmount();
});
test('failed requests retry at most twice at one-minute intervals and manual refresh stays throttled', async () => {
  const h = hookHarness(); h.render(); h.advance(0); h.requests[0].resolve(null); await flush(); assert.equal(h.render().label, 'Address unavailable');
  h.advance(59_999); assert.equal(h.requests.length, 1); h.advance(1); h.requests[1].resolve(null); await flush(); h.render();
  h.advance(60_000); h.requests[2].resolve(null); await flush(); h.render(); h.advance(600_000); assert.equal(h.requests.length, 3);
  h.render(point, 1); h.advance(0); assert.equal(h.requests.length, 4); h.unmount();
});
