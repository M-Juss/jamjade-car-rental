import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function harness({ iosFailure = false, remoteFailure = false } = {}) {
  const calls = [], exports = {};
  const dependencies = {
    '@/services/telematics/rental-drive-monitoring': { lockRentalDriveMonitoring: async () => { calls.push('shared-lock'); } },
    'react-native': { Platform: { OS: 'ios' } },
    '@/services/telematics/native-recorder': { nativeRecorder: { lock: async () => { calls.push('android-lock'); } } },
    '@/services/telematics/ios-research-recorder': { lockIosResearchRecorder: async () => { calls.push('ios-lock'); if (iosFailure) throw Error('native cleanup failed'); } },
    './profile-mapping': { mapUserProfile: user => user },
    '@/services/http': {
      apiPost: async route => { calls.push(route); if (remoteFailure) throw Error('offline'); return { data: { user: { id: 7 }, token: 'synthetic-test-token' } }; },
      persistApiAuthToken: async () => { calls.push('persist'); }, removeApiAuthToken: async () => { calls.push('remove'); },
    },
  };
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./auth.service.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
  return { ...exports, calls };
}
test('account replacement locks both collectors before requesting a new token', async () => {
  const h = harness(); await h.login({ email: 'synthetic@example.test', password: 'synthetic' });
  assert.deepEqual(h.calls, ['shared-lock', 'ios-lock', 'android-lock', '/mobile/login', 'persist']);
});
test('a failed local stop cannot replace the account token', async () => {
  const h = harness({ iosFailure: true });
  await assert.rejects(h.login({ email: 'synthetic@example.test', password: 'synthetic' }));
  assert.deepEqual(h.calls, ['shared-lock', 'ios-lock']);
});
test('logout still removes credentials when native cleanup and the remote request fail', async () => {
  const h = harness({ iosFailure: true, remoteFailure: true }); await h.logout();
  assert.deepEqual(h.calls, ['shared-lock', 'ios-lock', 'android-lock', '/mobile/logout', 'remove']);
});
