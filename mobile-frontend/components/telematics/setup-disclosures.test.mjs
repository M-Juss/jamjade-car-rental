import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as zod from 'zod';

function load(path, dependencies) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require(name) {
    if (name in dependencies) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  } });
  return exports;
}

const consentSchema = load('../../validation/telematics/location-monitoring.ts', { zod });

function disclosure(platform = 'android', overrides = {}, component = 'DeviceSetupDisclosureDialog') {
  const calls = [];
  const jsx = (type, props) => ({ type, props });
  const native = { Modal: 'Modal', ScrollView: 'ScrollView', Text: 'Text', View: 'View', Platform: { OS: platform } };
  const Dialog = load(`./${component}.tsx`, {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': native,
    './TelematicsDisclosureSection': load('./TelematicsDisclosureSection.tsx', { 'react-native': native, 'react/jsx-runtime': { jsx, jsxs: jsx } }),
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
    '@/components/bookings': { ActionButton: 'Action' },
    '@/validation/telematics/location-monitoring': consentSchema,
    '@/constants/theme': { themeColors: {} },
    'lucide-react-native': { Info: 'Info', X: 'X' },
  })[component];
  const tree = Dialog({ visible: true, disabled: false, rcDemo: false, resetsCalibration: false, offerMotion: false,
    monitoringPolicy: { consentVersion: 3, retentionHours: 24 },
    onCancel: () => calls.push('cancel'), onContinue: (...values) => calls.push(values), onAgree: () => calls.push('agree'), ...overrides });
  const nodes = [];
  function visit(node) {
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!node || typeof node !== 'object') return;
    if (typeof node.type === 'function') { visit(node.type(node.props)); return; }
    nodes.push(node); visit(node.props.children);
  }
  visit(tree);
  return { calls, nodes, action: label => nodes.find(n => n.type === 'Action' && n.props.label === label).props,
    text: nodes.filter(n => n.type === 'Text').map(n => n.props.children).join(' ') };
}

test('GPS-only disclosure keeps setup, battery, access, retention and manual control facts', () => {
  const h = disclosure();
  for (const fact of ['Park the vehicle', 'mount the phone securely', 'single GPS reading is not saved',
    'After rental start', 'screen locked', 'uses battery', 'Android shows a notification',
    'Authorized staff see the latest location', 'vehicle receipt', '25 hours',
    'Telematics open until monitoring starts', 'Pause anytime', 'resume manually']) assert.ok(h.text.includes(fact), fact);
  assert.doesNotMatch(h.text, /Motion summaries|acceleration and rotation|booking customer|Always location/);
  assert.deepEqual(h.calls, []);
});

test('iPhone Driver motion disclosure retains its distinct access and calibration consequences', () => {
  const h = disclosure('ios', { isDriver: true, offerMotion: true, resetsCalibration: true });
  for (const fact of ['acceleration and rotation', 'Always location access', 'background GPS and motion',
    'location indicator', 'staff and the booking customer', 'motion summaries and driving events',
    'JamJade staff review uploaded', 'phone moves before release', 'recalibrate',
    'Rechecking setup resets calibration']) assert.ok(h.text.includes(fact), fact);
  assert.doesNotMatch(h.text, /Android/);
  h.action('Agree and continue').onPress();
  const [consent, motion] = h.calls[0];
  assert.equal(consent.consent, true);
  assert.equal(consent.consent_version, 3);
  assert.equal(consent.sharing_mode, 'foreground_background');
  assert.equal(motion, true);
});

test('missing monitoring details disables agreement and cannot continue setup', () => {
  const h = disclosure('ios', { monitoringPolicy: undefined });
  assert.match(h.text, /Monitoring details unavailable/);
  assert.equal(h.action('Agree and continue').disabled, true);
  h.action('Agree and continue').onPress();
  assert.deepEqual(h.calls, []);
});

test('declining remains separate from consent and decorative bullets are hidden from accessibility', () => {
  const h = disclosure();
  h.action('Not now').onPress();
  assert.deepEqual(h.calls, ['cancel']);
  const bullets = h.nodes.filter(n => n.type === 'Text' && n.props.children === '•');
  assert.ok(bullets.length > 0);
  assert.ok(bullets.every(n => n.props.accessible === false && n.props.importantForAccessibility === 'no'));
});

test('calibration keeps both exercises, recording boundaries, summary-only storage and safety requirements', () => {
  const h = disclosure('ios', {}, 'CalibrationDisclosureDialog');
  for (const fact of ['Stationary:', 'Forward:', 'six seconds', 'with this screen open', 'move gently',
    'valid movement is detected, or cancel', 'staff supervising in a controlled area',
    'Park before each capture', 'Follow staff directions', 'parked and idling',
    'phone securely mounted and untouched', 'repeat if unstable',
    'accelerometer/gyroscope', 'Only Start recording activates', 'only summaries are saved',
    'leaving the screen or app stops recording', 'I consent to these rental recordings',
    'Each recording start confirms staff supervision']) assert.ok(h.text.includes(fact), fact);
  assert.doesNotMatch(h.text, /RC-car prototype|RC car powered/);
  assert.deepEqual(h.calls, []);
  h.action('Agree and continue').onPress();
  assert.deepEqual(h.calls, ['agree']);
});

test('RC calibration retains the prototype limitation and powered-on stationary instructions', () => {
  const h = disclosure('android', { rcDemo: true, disabled: true }, 'CalibrationDisclosureDialog');
  assert.match(h.text, /RC prototype tests/);
  assert.match(h.text, /do not validate full-size rental vehicles/);
  assert.match(h.text, /RC car powered on and stopped/);
  assert.equal(h.action('Agree and continue').disabled, true);
  h.action('Not now').onPress();
  assert.deepEqual(h.calls, ['cancel']);
});
