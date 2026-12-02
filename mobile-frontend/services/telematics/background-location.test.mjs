import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function readiness(platform, foreground = true, background = false) {
  const tasks = new Map(), calls = [];
  const exports = {};
  const dependencies = {
    'react-native': { Platform: { OS: platform } },
    'expo-task-manager': { isTaskDefined: name => tasks.has(name), defineTask: (name, handler) => tasks.set(name, handler), isAvailableAsync: async () => true },
    'expo-location': {
      getForegroundPermissionsAsync: async () => ({ granted: foreground }),
      getBackgroundPermissionsAsync: async () => ({ granted: background, status: background ? 'granted' : 'denied', canAskAgain: !background }),
      isBackgroundLocationAvailableAsync: async () => true,
      requestBackgroundPermissionsAsync: async () => { calls.push('background-permission'); },
    },
  };
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./background-location.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { exports, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
  return { ...exports, tasks, calls };
}

for (const platform of ['android', 'ios']) {
  test(`${platform}: setup registers only an inert readiness definition and never starts a location watcher`, async () => {
    const api = readiness(platform);
    assert.equal(api.tasks.size, 1);
    await api.tasks.get(api.BACKGROUND_LOCATION_READINESS_TASK)();
    assert.equal((await api.getBackgroundLocationReadiness()).taskDefined, true);
    assert.deepEqual(api.calls, []);
  });
  test(`${platform}: foreground permission is required and declining background stays denied`, async () => {
    const denied = readiness(platform, false);
    assert.equal((await denied.requestBackgroundLocationAccess()).permissionState, 'denied');
    assert.deepEqual(denied.calls, []);
    const whenInUse = readiness(platform);
    assert.equal((await whenInUse.requestBackgroundLocationAccess()).permissionState, 'denied');
    assert.deepEqual(whenInUse.calls, ['background-permission']);
    assert.equal((await readiness(platform, true, true).getBackgroundLocationReadiness()).permissionState, 'granted');
  });
}

test('unsupported runtimes do not define a readiness task', () => {
  assert.equal(readiness('web').tasks.size, 0);
});
