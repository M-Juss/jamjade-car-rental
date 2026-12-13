import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function harness(file, platform) {
  const slots = [], calls = [], timers = [], cleanups = [], listeners = [];
  let cursor = 0, effectsMounted = false;
  const app = { currentState: 'active', addEventListener: (_event, callback) => {
    listeners.push(callback); return { remove() {} };
  } };
  const policy = { consentVersion: 3 };
  const consent = { consent: true, consent_version: 3, sharing_mode: 'foreground_background' };
  const element = (type, props) => ({ type, props });
  const dependencies = {
    'react/jsx-runtime': { jsx: element, jsxs: element },
    react: {
      useRef(value) { const index = cursor++; return slots[index] ??= { current: value }; },
      useState(value) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = value;
        return [slots[index], next => { slots[index] = next; }];
      },
      useCallback: callback => callback,
      useSyncExternalStore: (_subscribe, get) => get(),
      useEffect(callback) { if (!effectsMounted) cleanups.push(callback()); },
    },
    '@react-navigation/native': { useIsFocused: () => true, useFocusEffect(callback) { if (!effectsMounted) cleanups.push(callback()); } },
    '@/lib/telematics/driver-release-start': {
      subscribeDriverReleaseStart() {}, getDriverReleaseStart: () => null,
      clearDriverReleaseStart() {}, takeDriverReleaseStart: () => false,
    },
    'react-native': { AppState: app, Platform: { OS: platform }, View: 'View', Text: 'Text',
      Linking: { openSettings: async () => calls.push('settings') } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 60, bottom: 34, left: 0, right: 0 }) },
    '@/constants/layout': { mobileLayout: { floatingGap: 8, screenPadding: 16 } },
    '@/components/navigation/FloatingTabBarSurface': { FloatingTabBarSurface: 'Actions' },
    '@/components/bookings': { ActionButton: 'Action', InfoRow: 'Info', SectionCard: 'Section' },
    '@/constants/theme': { themeColors: {} },
    '@/lib/telematics/setup': { DEVICE_SETUP_STEPS: { device_check: {} }, SETUP_CHECK_ORDER: ['device_check'],
      deviceSetupProgress: () => ({ total: 1, nextStep: 'device_check', passedCount: 0 }) },
    '@/lib/telematics/location-monitoring': { formatLastShared: value => value },
    '@/services/telematics/location-monitoring-session': { isLocationSharingActive: () => false },
    '@/hooks/telematics/useBackgroundLocationAccess': { useBackgroundLocationAccess: () => ({
      access: { status: 'background_required', canAskAgain: true }, prepare: () => calls.push('permissions'),
    }) },
    '@/hooks/telematics/useLocationMonitoring': { useRentalLocationMonitoring: () => ({
      snapshot: { canMonitor: true, policy }, refresh: async () => ({ canMonitor: true, policy }),
      start: () => calls.push('sharing'),
    }) },
    './DeviceSetupDisclosureDialog': { DeviceSetupDisclosureDialog: 'Disclosure' },
    './BackgroundLocationDisclosureDialog': { BackgroundLocationDisclosureDialog: 'Disclosure' },
    './LocationSharingDisclosureDialog': { LocationSharingDisclosureDialog: 'Disclosure' },
    './RentalBackgroundLocationAccess': { RentalBackgroundLocationAccess: 'BackgroundAccess' },
    'lucide-react-native': {},
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, setTimeout: callback => timers.push(callback), require: name => {
    assert(name in dependencies, name); return dependencies[name];
  } });
  let component = Object.values(exports)[0];
  if (file === './TelematicsMonitoringControls.tsx') {
    const actionExports = {};
    vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../../hooks/telematics/useTelematicsMonitoringActions.ts', import.meta.url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    }).outputText, { exports: actionExports, setTimeout: callback => timers.push(callback), require: name => {
      assert(name in dependencies, name); return dependencies[name];
    } });
    const Controls = component;
    component = props => {
      const actions = actionExports.useTelematicsMonitoringActions(props);
      return element('Screen', { children: [Controls({ ...props, actions }), element('Disclosure', {
        onAgree: actions.agree, onCancel: actions.cancel, onDismiss: actions.begin, visible: actions.disclosureOpen,
      })] });
    };
  }
  const props = { bookingCode: 'DEMO', ensureAvailable: async () => true, monitoringPolicy: policy,
    released: true, offerMotion: false,
    monitoring: { snapshot: { bookingCode: 'DEMO', canMonitor: true, policy },
      refresh: async () => ({ canMonitor: true, policy }), getRememberedConsent: async () => null,
      rememberConsent: async () => {}, start: () => calls.push('monitoring') },
    handover: { calibration: { profile: { id: 'standard' } }, eligibility: { canWorkSetup: true }, steps: [] },
    onCheckSetup: () => calls.push('setup') };
  let tree;
  function render() { cursor = 0; tree = component(props); effectsMounted = true; }
  function find(predicate, node = tree) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.map(child => find(predicate, child)).find(Boolean);
    if (predicate(node)) return node;
    return find(predicate, node.props?.children ?? null);
  }
  render();
  return { calls, consent, render, disclosure: () => find(node => node.type === 'Disclosure').props,
    press: label => {
      const action = find(node => node.type === 'Action' && node.props.label === label);
      return action ? action.props.onPress() : find(node => node.type === 'Actions').props.items.find(item => item.key === 'monitoring').onPress();
    },
    flush: () => { while (timers.length) timers.shift()(); },
    leave() { app.currentState = 'background'; listeners.forEach(callback => callback('background')); cleanups.forEach(cleanup => cleanup?.()); },
  };
}

const flows = [
  { file: './TelematicsSetupChecklist.tsx', label: 'Check setup', action: 'setup', agree: h => h.disclosure().onContinue(h.consent, false) },
  { file: './RentalBackgroundLocationAccess.tsx', label: 'Prepare background access', action: 'permissions', agree: h => h.disclosure().onContinue() },
  { file: './RentalLocationMonitoring.tsx', label: 'Share location', action: 'sharing', agree: h => h.disclosure().onAgree(h.consent) },
  { file: './TelematicsMonitoringControls.tsx', label: 'Start', action: 'monitoring', agree: h => h.disclosure().onAgree(h.consent) },
];

for (const flow of flows) for (const platform of ['android', 'ios']) {
  test(`${platform}: ${flow.action} continues exactly once after disclosure closes`, async () => {
    const h = harness(flow.file, platform);
    await h.press(flow.label); await new Promise(resolve => setImmediate(resolve)); h.render();
    flow.agree(h); await new Promise(resolve => setImmediate(resolve)); h.render(); h.flush();
    assert.deepEqual(h.calls, platform === 'ios' ? [] : [flow.action]);
    h.disclosure().onDismiss(); h.disclosure().onDismiss();
    assert.deepEqual(h.calls, [flow.action]);
  });
  test(`${platform}: cancelling or leaving ${flow.action} cannot launch a late permission or sharing action`, async () => {
    for (const leave of [false, true]) {
      const h = harness(flow.file, platform);
      await h.press(flow.label); await new Promise(resolve => setImmediate(resolve)); h.render();
      if (leave) { flow.agree(h); h.render(); h.leave(); }
      else h.disclosure().onCancel();
      h.render(); h.disclosure().onDismiss(); h.flush();
      // Android setup starts immediately, before any later navigation event.
      assert.deepEqual(h.calls, leave && platform === 'android' && flow.action === 'setup' ? ['setup'] : []);
    }
  });
}
