import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const compiled = ts.transpileModule(readFileSync(new URL('./DeliveryPointMap.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;

function render(platform, apiKey, onReady) {
  const exports = {};
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(compiled, { exports, process: { env: { EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY: apiKey } }, require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'react-native') return { Platform: { OS: platform }, Text: 'Text', View: 'View' };
    if (name === 'react-native-maps') return { __esModule: true, default: 'MapView', Marker: 'Marker', PROVIDER_GOOGLE: 'google' };
    throw new Error(`Unexpected dependency: ${name}`);
  } });
  return exports.DeliveryPointMap({ point: { latitude: 0, longitude: 0 }, onReady });
}

test('iPhone details map supplies a callable native ready handler without an optional consumer', () => {
  const map = render('ios').props.children;
  assert.equal(map.type, 'MapView');
  assert.equal(map.props.provider, undefined);
  assert.doesNotThrow(() => map.props.onMapReady());
  assert.equal(map.props.showsUserLocation, false);
});

test('map ready still notifies delivery confirmation and preserves Android provider', () => {
  let ready = 0;
  const map = render('android', 'synthetic-key', () => { ready++; }).props.children;
  assert.equal(map.props.provider, 'google');
  map.props.onMapReady();
  assert.equal(ready, 1);
});

test('an unconfigured Android map retains its unavailable state', () => {
  const tree = render('android');
  assert.equal(tree.type, 'Text');
  assert.equal(tree.props.accessibilityRole, 'alert');
});
