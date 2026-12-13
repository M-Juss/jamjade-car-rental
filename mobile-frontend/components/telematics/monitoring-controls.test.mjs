import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function controls({ gpsActive = false, motionActive = false, motionStarting = false, motionStopping = false, ended = false, offerMotion = true, automatic = false, released = true, blocked = false, canMonitor = true, focused = true, hasConsent = true, holdRefresh = false } = {}) {
  let finishRefresh;
  let resumeCheck;
  const effects = [];
  const disclosures = [];
  let taken = false;
  const starts = [];
  const alerts = [];
  let pauses = 0;
  const streamPauses = [];
  let consentReads = 0;
  const consent = { consent: true, consent_version: 3, sharing_mode: 'foreground' };
  const snapshot = { bookingCode: 'BK-1', canMonitor, tripStatus: 'started', policy: { consentVersion: 3 } };
  const monitoring = {
    active: gpsActive, motionActive, motionStarting, motionStopping, snapshot, loading: false,
    sharing: { phase: gpsActive ? 'waiting' : 'error' },
    refresh: async () => holdRefresh ? new Promise(resolve => { finishRefresh = () => resolve(snapshot); }) : snapshot,
    getRememberedConsent: async () => { consentReads++; return hasConsent ? consent : null; },
    rememberConsent: async () => {},
    pauseGps: () => streamPauses.push("gps"), pauseMotion: () => streamPauses.push("motion"),
    start: (...args) => starts.push(args),
    stop: () => { pauses++; },
  };
  const element = (type, props) => ({ type, props });
  const dependencies = {
    'react/jsx-runtime': { jsx: element, jsxs: element },
    react: {
      useCallback: callback => callback, useEffect: callback => effects.push(callback), useSyncExternalStore: (_subscribe, get) => get(),
      useRef: current => ({ current }), useState: value => [value, next => disclosures.push(next)],
    },
    '@react-navigation/native': { useIsFocused: () => focused, useFocusEffect: callback => effects.push(callback) },
    '@/lib/telematics/driver-release-start': { clearDriverReleaseStart() {}, getDriverReleaseStart: () => automatic ? { userId: 7, bookingCode: 'BK-1' } : null, subscribeDriverReleaseStart() {}, takeDriverReleaseStart: () => { if (taken) return false; taken = true; return automatic; } },
    'react-native': {
      Platform: { OS: 'android' },
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      Alert: { alert: (title, message, buttons) => alerts.push({ title, message, buttons }) },
      View: 'View',
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0 }) },
    '@/components/navigation/FloatingTabBarSurface': { FloatingTabBarSurface: 'Actions' },
    '@/constants/layout': { mobileLayout: { floatingGap: 8, screenPadding: 16 } },
    './LocationSharingDisclosureDialog': { LocationSharingDisclosureDialog: 'Consent' },
  };
  function load(path) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText, { exports, setTimeout, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
    return exports;
  }
  const actions = load('../../hooks/telematics/useTelematicsMonitoringActions.ts').useTelematicsMonitoringActions({
    monitoring, operatorId: 7, released, ended, offerMotion, blocked, onResumeCheck: callback => { resumeCheck = callback; },
  });
  const tree = load('./TelematicsMonitoringControls.tsx').TelematicsMonitoringControls({
    monitoring, actions, released, ended, offerMotion, blocked, unread: 0, onActivity() {},
  });
  const items = tree.props.children.props.items;
  return {
    actions, streamPauses, get consentReads() { return consentReads; },
    start: items.find(item => item.key === 'monitoring'),
    pause: items.find(item => item.key === 'pause'),
    finishRefresh: () => finishRefresh?.(), effects, disclosures, starts, alerts, resume: () => resumeCheck?.(),
    get requiresCheck() { return Boolean(resumeCheck); },
    get pauses() { return pauses; },
  };
}

test('Resume can retry a missing stream while Pause remains available for the running stream', () => {
  for (const streams of [{ gpsActive: true }, { motionActive: true }, { motionStarting: true }]) {
    const h = controls(streams);
    assert.equal(h.pause.disabled, false);
    assert.equal(h.start.disabled, streams.motionStarting === true);
    h.pause.onPress();
    h.alerts.at(-1).buttons.find(button => button.text === 'Pause').onPress();
    assert.equal(h.pauses, 1);
  }
  assert.equal(controls({ gpsActive: true, motionActive: true }).start.disabled, true);
  assert.equal(controls({ gpsActive: true, offerMotion: false }).start.disabled, true);
  assert.equal(controls({ ended: true }).start.disabled, true);
});

test('GPS recovery with active motion skips the sensor check and keeps the shared Start confirmation', async () => {
  const h = controls({ motionActive: true });
  h.start.onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.requiresCheck, false);
  assert.equal(h.starts.length, 0);
  h.alerts.at(-1).buttons.find(button => button.text === 'Start').onPress();
  assert.equal(h.starts.length, 1);
  assert.equal(h.starts[0][0], 'BK-1');
  assert.equal(h.starts[0][2], true);
});

test('resuming stopped motion retains the existing stationary check and explicit confirmation', async () => {
  const h = controls({ gpsActive: true });
  h.start.onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.requiresCheck, true);
  assert.equal(h.starts.length, 0);
  h.resume();
  h.alerts.at(-1).buttons.find(button => button.text === 'Start').onPress();
  assert.equal(h.starts.length, 1);
  assert.equal(h.starts[0][2], true);
});


test('a fresh Driver release starts both collectors once using saved consent', async () => {
  const h = controls({ automatic: true });
  h.effects.forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.starts.length, 1);
  assert.equal(h.starts[0][2], true);
  assert.equal(h.alerts.length, 0);
  assert.equal(h.requiresCheck, false);
  h.effects.forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.starts.length, 1);
});

test('automatic release respects focus, release, eligibility and ended gates', async () => {
  for (const gate of [{ released: false }, { focused: false }, { canMonitor: false }, { blocked: true }, { ended: true }]) {
    const h = controls({ automatic: true, ...gate });
    h.effects.forEach(effect => effect());
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.starts.length, 0);
  }
});

test('automatic release asks for missing location consent before collecting', async () => {
  const h = controls({ automatic: true, hasConsent: false });
  h.effects.forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.starts.length, 0);
  assert.ok(h.disclosures.includes(true));
});


test('leaving Telematics cancels a release start waiting for refreshed eligibility', async () => {
  const h = controls({ automatic: true, holdRefresh: true });
  const cleanups = h.effects.map(effect => effect()).filter(value => typeof value === 'function');
  cleanups.forEach(cleanup => cleanup());
  h.finishRefresh();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.starts.length, 0);
});

test('a fresh release starts only GPS when the calibration profile offers no motion', async () => {
  const h = controls({ automatic: true, offerMotion: false });
  h.effects.forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.starts.length, 1);
  assert.equal(h.starts[0][2], false);
});


test('opening a paused rental without a fresh release request does not restart it', async () => {
  const h = controls();
  h.effects.forEach(effect => effect());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.starts.length, 0);
});


test('GPS resume does not run a motion check or start motion, even when both streams are paused', async () => {
  const h = controls();
  await h.actions.requestStart('gps');
  assert.equal(h.requiresCheck, false);
  assert.equal(h.starts.length, 1);
  assert.equal(h.starts[0][2], false);
  assert.equal(h.starts[0][3], true);
});

test('motion-only resume retains the check and confirmation without requesting GPS consent or starting GPS', async () => {
  const h = controls();
  await h.actions.requestStart('motion');
  assert.equal(h.consentReads, 0);
  assert.equal(h.requiresCheck, true);
  h.resume();
  h.alerts.at(-1).buttons.find(button => button.text === 'Start').onPress();
  assert.equal(h.starts[0][1], null);
  assert.equal(h.starts[0][2], true);
  assert.equal(h.starts[0][3], false);
});

test('individual pause actions call only the selected stream', () => {
  const h = controls({ gpsActive: true, motionActive: true });
  for (const stream of ['gps', 'motion']) {
    h.actions.pause(stream);
    h.alerts.at(-1).buttons.find(button => button.text === 'Pause').onPress();
  }
  assert.deepEqual(h.streamPauses, ['gps', 'motion']);
  assert.equal(h.pauses, 0);
});

test('pausing all invalidates a motion-resume continuation and a delayed confirmation', async () => {
  const h = controls();
  await h.actions.requestStart('motion');
  h.actions.pause();
  h.alerts.at(-1).buttons.find(button => button.text === 'Pause').onPress();
  h.resume();
  assert.equal(h.starts.length, 0);

  const confirmed = controls({ motionActive: false });
  await confirmed.actions.requestStart('motion');
  confirmed.resume();
  const start = confirmed.alerts.at(-1).buttons.find(button => button.text === 'Start');
  confirmed.actions.pause();
  confirmed.alerts.at(-1).buttons.find(button => button.text === 'Pause').onPress();
  start.onPress();
  assert.equal(confirmed.starts.length, 0);
});
