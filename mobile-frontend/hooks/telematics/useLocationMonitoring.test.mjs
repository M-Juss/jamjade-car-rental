import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const settle = () => new Promise(resolve => setImmediate(resolve));

// Model the real mount order: child controls start their refresh before the
// parent's handover-change effect requests the same monitoring snapshot.
function harness({ automatic = true, mountControlsEarly = false } = {}) {
  const parent = { slots: [], effects: [] };
  const child = { slots: [], effects: [] };
  let scope;
  let cursor;
  let scheduled = false;
  let alive = true;
  let handover = mountControlsEarly;
  let code = 'BK-1';
  let current;
  let tree;
  let releaseIntent = automatic ? { userId: 7, bookingCode: code } : null;
  const reads = [];
  const starts = [];
  const snapshot = bookingCode => ({ bookingCode, canMonitor: true, tripStatus: null, policy: { consentVersion: 3 } });
  const consent = { consent: true, consent_version: 3, sharing_mode: 'foreground' };
  const appState = { currentState: 'active', addEventListener: () => ({ remove() {} }) };
  function schedule() {
    if (scheduled || !alive) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; if (alive) render(); });
  }
  function effect(callback, dependencies) {
    const owner = scope;
    const index = cursor++;
    const previous = owner.slots[index];
    if (previous && dependencies?.every((value, i) => Object.is(value, previous.dependencies[i]))) return;
    owner.slots[index] = { dependencies, cleanup: previous?.cleanup };
    owner.effects.push(() => {
      owner.slots[index].cleanup?.();
      owner.slots[index].cleanup = callback();
    });
  }
  const react = {
    useRef(initial) { const index = cursor++; scope.slots[index] ??= { current: initial }; return scope.slots[index]; },
    useState(initial) {
      const owner = scope;
      const index = cursor++;
      owner.slots[index] ??= { value: initial };
      return [owner.slots[index].value, next => {
        const value = typeof next === 'function' ? next(owner.slots[index].value) : next;
        if (!Object.is(value, owner.slots[index].value)) { owner.slots[index].value = value; schedule(); }
      }];
    },
    useEffect: effect,
    useCallback(callback, dependencies) {
      const index = cursor++;
      if (!scope.slots[index] || dependencies.some((value, i) => !Object.is(value, scope.slots[index].dependencies[i]))) {
        scope.slots[index] = { value: callback, dependencies };
      }
      return scope.slots[index].value;
    },
    useSyncExternalStore: (_subscribe, get) => get(),
  };
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    '@react-navigation/native': { useFocusEffect: callback => effect(callback, [callback]), useIsFocused: () => true },
    'react-native': { AppState: appState, Platform: { OS: 'android' }, Alert: { alert() {} }, View: 'View' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0 }) },
    '@/lib/telematics/location-monitoring': { isLocationForeground: state => state === 'active' },
    '@/services/api/location-monitoring.service': {
      getLocationMonitoring(bookingCode, signal) {
        return new Promise((resolve, reject) => {
          const read = { bookingCode, signal, finish: () => resolve(snapshot(bookingCode)), fail: () => reject(new Error('Offline')) };
          reads.push(read);
          signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
        });
      },
    },
    '@/services/telematics/location-monitoring': { locationMonitoring: {
      subscribe() {}, getSnapshot: () => ({ bookingCode: null, phase: 'idle' }), connectionRestored() {},
      start: (...args) => starts.push(args),
    } },
    '@/lib/telematics/driver-release-start': {
      subscribeDriverReleaseStart() {}, getDriverReleaseStart: () => releaseIntent,
      clearDriverReleaseStart() { releaseIntent = null; schedule(); },
      takeDriverReleaseStart(userId, bookingCode) {
        if (releaseIntent?.userId !== userId || releaseIntent?.bookingCode !== bookingCode) return false;
        releaseIntent = null; schedule(); return true;
      },
    },
    '@/components/navigation/FloatingTabBarSurface': { FloatingTabBarSurface: 'Actions' },
    '@/constants/layout': { mobileLayout: { floatingGap: 8, screenPadding: 16 } },
    './LocationSharingDisclosureDialog': { LocationSharingDisclosureDialog: 'Consent' },
  };
  function load(path) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText, { exports, require: name => { assert(name in dependencies, name); return dependencies[name]; }, AbortController, setTimeout, clearTimeout });
    return exports;
  }
  const { useRentalLocationMonitoring } = load('./useLocationMonitoring.ts');
  const { TelematicsMonitoringControls } = load('../../components/telematics/TelematicsMonitoringControls.tsx');
  const { useTelematicsMonitoringActions } = load('./useTelematicsMonitoringActions.ts');
  function render() {
    scope = parent; cursor = 0;
    current = useRentalLocationMonitoring(code);
    react.useEffect(() => { if (handover) void current.refresh(); }, [handover, current.refresh]);
    if (handover) {
      scope = child; cursor = 0;
      const props = {
        monitoring: { ...current, getRememberedConsent: async () => consent },
        operatorId: 7, released: true, ended: false, blocked: false, offerMotion: true,
        unread: 0, onActivity() {}, onResumeCheck() {},
      };
      const actions = useTelematicsMonitoringActions(props);
      tree = TelematicsMonitoringControls({ ...props, actions });
    }
    while (child.effects.length) child.effects.shift()();
    while (parent.effects.length) parent.effects.shift()();
  }
  render();
  return {
    reads, starts,
    get current() { return current; },
    get tree() { return tree; },
    handoverReady() { handover = true; render(); },
    changeBooking(value) { code = value; render(); },
    leave() { alive = false; for (const owner of [child, parent]) for (const slot of owner.slots) slot?.cleanup?.(); },
  };
}

test('Driver release starts both streams when child and parent refresh on the same mount', async () => {
  const h = harness();
  try {
    h.reads[0].finish(); await settle();
    h.handoverReady(); await settle();
    assert.equal(h.reads.length, 2, 'the automatic Start check and handover effect must share their read');
    assert.equal(h.reads[1].signal.aborted, false);
    h.reads[1].finish(); await settle();
    assert.equal(h.starts.length, 1);
    assert.equal(h.starts[0][0], 'BK-1');
    assert.equal(h.starts[0][2], true);
  } finally { h.leave(); }
});

test('concurrent refresh callers receive the same successful snapshot and a later refresh is fresh', async () => {
  const h = harness({ automatic: false });
  try {
    const first = h.current.refresh();
    const second = h.current.refresh();
    assert.equal(h.reads.length, 1);
    h.reads[0].finish();
    const [one, two] = await Promise.all([first, second]);
    assert.equal(one, two);
    assert.equal(one.bookingCode, 'BK-1');
    await settle();
    const later = h.current.refresh();
    assert.equal(h.reads.length, 2);
    h.reads[1].finish(); await later;
  } finally { h.leave(); }
});

test('a failed shared read remains retryable without starting collection', async () => {
  const h = harness({ automatic: false });
  try {
    const pending = h.current.refresh();
    h.reads.at(-1).fail();
    assert.equal(await pending, null); await settle();
    assert.ok(h.current.error);
    assert.equal(h.current.loading, false);
    const retry = h.current.refresh();
    h.reads.at(-1).finish();
    assert.equal((await retry).canMonitor, true); await settle();
    assert.equal(h.current.error, null);
    assert.equal(h.starts.length, 0);
  } finally { h.leave(); }
});

test('changing booking cancels the old read and cannot share another booking snapshot', async () => {
  const h = harness({ automatic: false });
  try {
    const old = h.current.refresh();
    h.changeBooking('BK-2');
    assert.equal(h.reads[0].signal.aborted, true);
    assert.equal(await old, null);
    h.reads.at(-1).finish(); await settle();
    assert.equal(h.current.snapshot.bookingCode, 'BK-2');
    assert.equal(h.starts.length, 0);
  } finally { h.leave(); }
});

test('leaving during the shared release read cancels it without starting collection', async () => {
  const h = harness();
  h.reads[0].finish(); await settle();
  h.handoverReady(); await settle();
  h.leave();
  assert.equal(h.reads.at(-1).signal.aborted, true);
  await settle();
  assert.equal(h.starts.length, 0);
});


test('initial GPS snapshot loading preserves the matching Driver release request until it can start', async () => {
  const h = harness({ mountControlsEarly: true });
  try {
    h.reads[0].finish(); await settle();
    assert.equal(h.reads.length, 2);
    h.reads[1].finish(); await settle();
    assert.equal(h.starts.length, 1);
    assert.equal(h.starts[0][0], 'BK-1');
    assert.equal(h.starts[0][2], true);
  } finally { h.leave(); }
});
