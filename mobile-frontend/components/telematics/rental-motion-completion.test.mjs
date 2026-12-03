import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function render(server, status, ended = false) {
  const jsx = (type, props) => ({ type, props });
  let state = 0;
  const dependencies = {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: { useCallback: value => value, useEffect() {}, useRef: current => ({ current }),
      useState: initial => [state++ === 0 ? server : initial, () => {}] },
    '@react-navigation/native': { useFocusEffect() {} },
    'react-native': { AppState: { currentState: 'active' }, Text: 'Text', View: 'View' },
    'lucide-react-native': { Activity: 'Activity' },
    '@/components/bookings/ActionButton': { ActionButton: 'Action' },
    '@/components/bookings/SectionCard': { SectionCard: 'Card' },
    '@/services/api/rental-motion.service': {},
    '@/services/telematics/rental-drive-monitoring': {},
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./RentalMotionMonitoring.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
  return exports.RentalMotionMonitoring({ bookingCode: 'DEMO', userId: 1, status, starting: false,
    motionError: null, refreshStatus: async () => {}, ended });
}

function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value) return [];
  return typeof value === 'object' ? [value, ...nodes(value.props?.children)] : [value];
}
const pending = { active: false, booking_code: 'DEMO', pending_batches: 3,
  unfinished: [{ id: 'demo-session', booking_code: 'DEMO' }], state: 'stopped', error: null };

test('confirmed completion hides live monitoring and sync actions even while local cleanup is pending', () => {
  for (const active of [false, true]) {
    assert.equal(render({ report_sync_closed: true, available: false, active_session_id: null }, { ...pending, active }), null);
  }
});

test('return or a missing completion confirmation preserves pending-sync controls', () => {
  for (const server of [null, { report_sync_closed: false, available: false }]) {
    const actions = nodes(render(server, pending, true)).filter(node => node.type === 'Action');
    assert.equal(actions.some(node => node.props.label === 'Finish sync'), true);
  }
});
