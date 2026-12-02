import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const settle = () => new Promise(resolve => setImmediate(resolve));
const channel = count => ({ count, background_count: 0, max_gap_ms: 20, gaps: 0 });
const result = (running, count = 0, gps = false, seconds = 60) => ({ running, reason: running ? 'running' : 'stopped', elapsed_ms: count * 20, duration_ms: seconds * 1000,
  channels: { accelerometer: channel(count), gyroscope: channel(count), device_motion: channel(count) },
  gps: { enabled: gps, fix_count: 0, background_fix_count: 0, max_gap_ms: 0, last_accuracy_m: null } });

function harness() {
  const slots = [], effects = [], calls = [];
  let cursor = 0, tick, cleanup, tree, status = result(false), delayedRead;
  const element = (type, props) => ({ type, props });
  const service = {
    iosMotionCheckAvailable: true, IosMotionCheckIssue: Error,
    startIosMotionCheck: async (current, gps, seconds) => { assert.equal(current(), true); calls.push(seconds === 600 ? 'gps-long-start' : gps ? 'gps-start' : 'start'); status = result(true, 1, gps, seconds); return status; },
    readIosMotionCheck: async () => { calls.push('read'); return delayedRead ? delayedRead() : status; },
    stopIosMotionCheck: async () => { calls.push('stop'); status = result(false, 20, status.gps.enabled, status.duration_ms / 1000); return status; },
    clearIosMotionCheck: async () => { calls.push('clear'); },
  };
  const react = {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = value; }]; },
    useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; },
    useCallback(callback, dependencies) {
      const i = cursor++;
      if (!slots[i] || dependencies.some((value, j) => value !== slots[i].dependencies[j])) slots[i] = { callback, dependencies };
      return slots[i].callback;
    },
  };
  const dependencies = {
    react, 'react/jsx-runtime': { jsx: element, jsxs: element },
    'expo-router': { useFocusEffect: callback => {
      const i = cursor++; if (slots[i] !== callback) { slots[i] = callback; effects.push(() => { cleanup?.(); cleanup = callback(); }); }
    } },
    'lucide-react-native': {},
    'react-native': { View: 'View', Text: 'Text', AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 34 }) },
    '@/components/bookings': { ActionButton: 'Action', InfoRow: 'Info', SectionCard: 'Section' },
    '@/components/common/KeyboardFormScrollView': { KeyboardFormScrollView: 'Scroll' },
    '@/constants/layout': { floatingTabBarContentPadding: 100 },
    '@/services/telematics/ios-motion-check': service,
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./IosMotionCheckPanel.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, setInterval: callback => { tick = callback; return 1; }, clearInterval: () => { tick = null; },
    require: name => { assert(name in dependencies, name); return dependencies[name]; } });
  function render() {
    cursor = 0;
    tree = exports.IosMotionCheckPanel({ active: true, onRunningChange: value => calls.push(value ? 'running' : 'not-running') });
    while (effects.length) effects.shift()();
  }
  function find(predicate, node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.map(child => find(predicate, child)).find(Boolean);
    return predicate(node) ? node : find(predicate, node.props?.children);
  }
  render();
  return { calls, render, tick: async () => { tick?.(); await settle(); render(); },
    press: label => find(node => node.type === 'Action' && node.props.label === label, tree).props.onPress(),
    sampleCount: () => find(node => node.type === 'Info' && node.props.label === 'Samples', tree)?.props.value,
    duration: () => find(node => node.type === 'Info' && node.props.label === 'Duration', tree)?.props.value,
    update: count => { status = result(true, count); },
    delayRead: callback => { delayedRead = callback; },
    unmount: () => cleanup(),
  };
}

test('opening the diagnostic never starts sensors, and polling continues after an explicit start', async () => {
  const h = harness();
  await h.tick();
  assert.equal(h.calls.includes('start'), false);
  h.press('Agree and start 60-second check'); await settle(); h.render();
  assert.equal(h.sampleCount(), '1');
  h.update(1000); await h.tick();
  assert.equal(h.sampleCount(), '1000');
  h.unmount();
  assert.equal(h.calls.at(-1), 'clear');
});

test('only the separately labeled GPS agreement starts the combined check', async () => {
  const h = harness();
  assert.equal(h.calls.includes('gps-start'), false);
  h.press('Agree and check GPS + motion'); await settle(); h.render();
  assert.equal(h.calls.includes('gps-start'), true);
  h.unmount();
  assert.equal(h.calls.at(-1), 'clear');
});

test('a status response started before Stop cannot publish a running result after Stop', async () => {
  const h = harness();
  h.press('Agree and start 60-second check'); await settle(); h.render();
  let release;
  h.delayRead(() => new Promise(resolve => { release = resolve; }));
  const tick = h.tick();
  h.press('Stop check'); await settle(); h.render();
  release(result(true, 3000)); await tick;
  assert.equal(h.sampleCount(), '20');
  assert.equal(h.calls.at(-1), 'not-running');
  h.unmount();
});


test('the 10-minute action starts only its explicitly agreed GPS mode and retains Stop', async () => {
  const h = harness();
  assert.equal(h.calls.includes('gps-long-start'), false);
  h.press('Agree and start 10-minute GPS + motion check'); await settle(); h.render();
  assert.equal(h.calls.includes('gps-long-start'), true);
  assert.equal(h.calls.includes('gps-start'), false);
  assert.equal(h.duration(), '10 minutes');
  h.press('Stop check'); await settle(); h.render();
  assert.equal(h.calls.includes('stop'), true);
  assert.equal(h.duration(), '10 minutes');
  h.unmount();
  assert.equal(h.calls.at(-1), 'clear');
});
