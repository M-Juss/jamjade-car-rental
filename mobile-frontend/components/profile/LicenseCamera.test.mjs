import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const compiled = ts.transpileModule(readFileSync(new URL('./LicenseCamera.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}
function camera({ capture = async () => ({ uri: 'file:///raw.jpg' }), prepare = async () => 'file:///crop.jpg', validate = async () => undefined, pick = async () => ({ uri: null }) } = {}) {
  const hooks = [];
  const effects = [];
  const discarded = [];
  const used = [];
  const alerts = [];
  let cursor = 0;
  let listener;
  let tree;
  const jsx = (type, props) => ({ type, props });
  const getPermission = async () => ({ granted: true });
  const imports = {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in hooks)) hooks[index] = initial;
        return [hooks[index], value => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value; }];
      },
      useRef(initial) {
        const index = cursor++;
        return hooks[index] ??= { current: index === 0 ? { takePictureAsync: capture } : initial };
      },
      useEffect(callback, deps) {
        const index = cursor++;
        const previous = hooks[index];
        if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) {
          effects.push(() => { previous?.cleanup?.(); hooks[index] = { deps, cleanup: callback() }; });
        }
      },
    },
    'react-native': {
      ActivityIndicator: 'Spinner', Image: 'Image', Modal: 'Modal', Pressable: 'Pressable', Text: 'Text', View: 'View', Linking: {}, Alert: { alert: (title, message, buttons) => alerts.push({ title, message, buttons }) },
      AppState: { currentState: 'active', addEventListener: (_event, callback) => { listener = callback; return { remove() {} }; } },
    },
    'expo-camera': { CameraView: 'Camera', useCameraPermissions: () => [{ granted: true }, getPermission, getPermission] },
    'lucide-react-native': { Camera: 'Icon', Flashlight: 'Icon', X: 'Icon', ArrowLeft: 'Icon', ImagePlus: 'Icon' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 24 }) },
    '@/components/bookings': { ActionButton: 'Action' },
    '@/constants/theme': { themeColors: {} },
    '@/lib/customer/license-camera': { getLicenseGuide: () => ({ x: 10, y: 100, width: 280, height: 176 }) },
    '@/lib/customer/image-picker': { pickImageFromDevice: pick },
    '@/services/documents/license-camera': { prepareLicensePhoto: prepare, discardLicensePhoto: uri => { if (uri) discarded.push(uri); } },
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, AbortController, Error, require(name) {
    if (name in imports) return imports[name];
    throw new Error(`Unexpected import: ${name}`);
  } });
  function nodes(node) {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(nodes);
    return [node, ...nodes(node.props?.children)];
  }
  function render() {
    cursor = 0;
    tree = exports.LicenseCamera({ side: 'front', onUse: uri => used.push(uri), onClose() {}, onBack() {}, checkImage: validate });
    effects.splice(0).forEach(effect => effect());
  }
  function find(predicate) { return nodes(tree).find(predicate)?.props; }
  render();
  find(node => node.props?.onLayout).onLayout({ nativeEvent: { layout: { width: 300, height: 400 } } });
  render();
  find(node => node.type === 'Camera').onCameraReady();
  render();
  return {
    discarded, used, render, alerts,
    capture: () => find(node => node.props?.accessibilityLabel === 'Take license front photo').onPress(),
    action: label => find(node => node.type === 'Action' && node.props.label === label),
    background() { listener('background'); render(); },
    unmount() { hooks.forEach(hook => hook?.cleanup?.()); },
    text: () => nodes(tree).filter(node => node.type === 'Text').map(node => node.props.children).join(' '),
  };
}

// Button callbacks intentionally return void; flush the bounded async capture/confirmation chain.
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

for (const interrupt of ['background', 'unmount']) {
  test(`${interrupt} discards a late raw capture`, async () => {
    const pending = deferred();
    const current = camera({ capture: () => pending.promise });
    current.capture();
    current[interrupt]();
    pending.resolve({ uri: 'file:///raw.jpg' });
    await settle();
    assert.deepEqual(current.discarded, ['file:///raw.jpg']);
    assert.deepEqual(current.used, []);
  });
  test(`${interrupt} discards a crop that finishes after the camera is interrupted`, async () => {
    const pending = deferred();
    const current = camera({ prepare: () => pending.promise });
    current.capture();
    await settle();
    current[interrupt]();
    pending.resolve('file:///crop.jpg');
    await settle();
    assert.deepEqual(current.discarded, ['file:///crop.jpg']);
    assert.deepEqual(current.used, []);
  });
}

test('failed OCR keeps the camera preview available for Retake without accepting the photo', async () => {
  const current = camera({ validate: async () => { throw new Error('Could not read address. Retake the license front.'); } });
  current.capture();
  await settle();
  current.render();
  assert.match(current.alerts[0].message, /Could not read address/);
  assert.equal(current.alerts.length, 1);
  assert.deepEqual(current.used, []);
  assert.equal(current.action('Retake').disabled, false);
  current.action('Retake').onPress();
  assert.deepEqual(current.discarded, ['file:///crop.jpg']);
});

test('backgrounding during OCR aborts confirmation and does not transfer photo ownership', async () => {
  const pending = deferred();
  let signal;
  const current = camera({ validate: (_uri, value) => { signal = value; return pending.promise; } });
  current.capture();
  await settle();
  current.render();
  current.background();
  assert.equal(signal.aborted, true);
  pending.resolve();
  await settle();
  assert.deepEqual(current.used, []);
  current.unmount();
  assert.deepEqual(current.discarded, ['file:///crop.jpg']);
});

test('capture automatically checks and transfers the image exactly once without a separate read action', async () => {
  let checked = 0, captured = 0;
  const current = camera({ capture: async () => { captured++; return { uri: 'file:///raw.jpg' }; }, validate: async () => { checked++; } });
  current.capture(); current.capture();
  await settle();
  assert.equal(captured, 1);
  assert.equal(checked, 1);
  assert.deepEqual(current.used, ['file:///crop.jpg']);
  current.unmount();
  assert.deepEqual(current.discarded, []);
});

test('Choose image runs the same automatic check and never deletes the gallery original', async () => {
  let checked;
  const current = camera({ pick: async () => ({ uri: 'file:///gallery.jpg' }), validate: async uri => { checked = uri; } });
  current.action('Choose image').onPress();
  await settle();
  assert.equal(checked, 'file:///gallery.jpg');
  assert.deepEqual(current.used, ['file:///gallery.jpg']);
  current.unmount();
  assert.deepEqual(current.discarded, []);
});

test('the retry dialog rechecks the failed photo instead of using a stale empty preview', async () => {
  let readable = false, checked = 0;
  const current = camera({ validate: async () => { checked++; if (!readable) throw new Error('Could not read address.'); } });
  current.capture(); await settle(); current.render();
  readable = true;
  current.alerts[0].buttons.find(button => button.text === 'Retry').onPress();
  await settle();
  assert.equal(checked, 2);
  assert.deepEqual(current.used, ['file:///crop.jpg']);
  assert.equal(current.alerts.length, 1);
});
