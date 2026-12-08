import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = file => ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const point = { latitude: 14.58, longitude: 120.98, accuracy: 5, expiresAt: '2027-01-01T00:00:00Z' };
const now = Date.parse('2026-12-07T00:00:00Z');
const fixedDate = class extends Date { static now() { return now; } };
const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
function service({ apiKey = 'test-key', results = [], failure, load = async () => {}, pending = false } = {}) {
  const calls = [], timers = new Map();
  let id = 0;
  const exports = {};
  vm.runInNewContext(source('./location-address.ts'), {
    exports, Date: fixedDate, process: { env: { NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: apiKey } },
    setTimeout: fn => { timers.set(++id, fn); return id; }, clearTimeout: id => timers.delete(id),
    require(name) {
      if (name === '@/lib/google-maps') return { loadGoogleMaps: load };
      if (name === '@googlemaps/js-api-loader') return { importLibrary: async () => ({ Geocoder: class {
        async geocode(request) { calls.push(request); if (pending) await new Promise(() => {}); if (failure) throw failure; return { results }; }
      } }) };
      throw new Error(`Unexpected import ${name}`);
    },
  });
  return { lookup: exports.getFleetLocationAddress, calls, timers };
}

test('reverse geocoding returns an address using the original point, never a plus-code fallback', async () => {
  const h = service({ results: [
    { types: ['plus_code'], formatted_address: 'CODE+00' },
    { types: ['street_address'], formatted_address: '  Sample Street, Sample City  ' },
  ] });
  assert.equal(await h.lookup(point), 'Sample Street, Sample City');
  assert.equal(h.calls[0].location.lat, point.latitude);
  assert.equal(h.calls[0].location.lng, point.longitude);
  assert.equal(h.timers.size, 0);
});

test('missing key, invalid/expired coordinates, and aborted lookups make no geocoder request', async () => {
  assert.equal(await service({ apiKey: '' }).lookup(point), null);
  for (const value of [{ ...point, latitude: 91 }, { ...point, longitude: NaN }, { ...point, expiresAt: '2020-01-01' }]) {
    const h = service(); assert.equal(await h.lookup(value), null); assert.equal(h.calls.length, 0);
  }
  const h = service(), controller = new AbortController(); controller.abort();
  assert.equal(await h.lookup(point, controller.signal), null); assert.equal(h.calls.length, 0);
});

test('provider denial, zero results, timeout and abort return a safe unavailable result', async () => {
  assert.equal(await service({ failure: new Error('REQUEST_DENIED') }).lookup(point), null);
  assert.equal(await service().lookup(point), null);
  const timed = service({ pending: true });
  const request = timed.lookup(point); await flush();
  for (const fn of [...timed.timers.values()]) fn();
  assert.equal(await request, null); assert.equal(timed.timers.size, 0);
  const aborted = service({ pending: true }), controller = new AbortController();
  const abandoned = aborted.lookup(point, controller.signal); controller.abort();
  assert.equal(await abandoned, null); assert.equal(aborted.timers.size, 0);
});

function hookHarness() {
  let cursor = 0, time = now, nextTimer = 0;
  const slots = [], effects = [], timers = new Map(), requests = [];
  const exports = {};
  const hooks = {
    useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial; return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }]; },
    useRef(value) { const index = cursor++; return slots[index] ??= { current: value }; },
    useEffect(effect, dependencies) { const index = cursor++, previous = slots[index]; if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) { previous?.cleanup?.(); slots[index] = { dependencies }; effects.push(() => { slots[index].cleanup = effect(); }); } },
  };
  vm.runInNewContext(source('../../modules/management/fleet-tracker/useFleetLocationAddress.ts'), {
    exports, AbortController, Date: class extends Date { static now() { return time; } },
    setTimeout(fn, ms) { timers.set(++nextTimer, { fn, due: time + ms }); return nextTimer; }, clearTimeout: id => timers.delete(id),
    require(name) {
      if (name === 'react') return hooks;
      if (name === '@/services/fleet/location-address') return { getFleetLocationAddress: (point, signal) => new Promise(resolve => requests.push({ point, signal, resolve })) };
      throw new Error(`Unexpected import ${name}`);
    },
  });
  return {
    render(value = point, revision = 0) { cursor = 0; const result = exports.useFleetLocationAddress(value, revision); while (effects.length) effects.shift()(); return result; },
    advance(ms) { time += ms; for (const [id, timer] of [...timers]) if (timer.due <= time) { timers.delete(id); timer.fn(); } },
    unmount() { for (const slot of slots) slot?.cleanup?.(); }, requests,
  };
}

test('unchanged coordinates reuse the result; changed coordinates hide the old address and throttle requests', async () => {
  const h = hookHarness();
  assert.equal(h.render(), 'Loading address…'); h.advance(0);
  h.requests[0].resolve('First address'); await flush();
  assert.equal(h.render(), 'First address');
  assert.equal(h.render({ ...point, expiresAt: '2027-01-02T00:00:00Z' }), 'First address');
  assert.equal(h.requests.length, 1);
  const moved = { ...point, latitude: 14.59 };
  assert.equal(h.render(moved), 'Loading address…'); h.advance(14_999);
  assert.equal(h.requests.length, 1); h.advance(1);
  assert.equal(h.requests.length, 2); assert.equal(h.requests[1].point.latitude, 14.59);
  h.requests[1].resolve('Second address'); await flush();
  assert.equal(h.render(moved), 'Second address'); h.unmount();
});

test('outdated responses, missing locations, expiry, and close never reveal an old address', async () => {
  const h = hookHarness(); h.render(); h.advance(0);
  const moved = { ...point, latitude: 14.6, expiresAt: new Date(now + 20_000).toISOString() };
  assert.equal(h.render(moved), 'Loading address…');
  assert.equal(h.requests[0].signal.aborted, true);
  h.requests[0].resolve('Old address'); await flush();
  assert.equal(h.render(moved), 'Loading address…');
  h.advance(15_000); h.requests[1].resolve('New address'); await flush();
  assert.equal(h.render(moved), 'New address');
  h.advance(5_000); assert.equal(h.render(moved), 'Unavailable');
  assert.equal(h.render(null), 'Unavailable'); h.unmount();
});

test('refresh permits a throttled retry after failure without printing coordinates', async () => {
  const h = hookHarness(); h.render(); h.advance(0); h.requests[0].resolve(null); await flush();
  assert.equal(h.render(), 'Address unavailable');
  assert.equal(h.render(point, 1), 'Loading address…'); h.advance(15_000);
  assert.equal(h.requests.length, 2); h.requests[1].resolve('Recovered address'); await flush();
  assert.equal(h.render(point, 1), 'Recovered address'); h.unmount();
});
