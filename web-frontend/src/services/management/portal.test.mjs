import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as portal from './portal.ts';

function load(file, http) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, { exports, require(name) {
    if (name === '@/services/http') return http;
    if (name === '@/services/management/portal') return portal;
    if (name === '@/modules/management/shell/config/module-registry') return {};
    throw new Error(`Unexpected dependency: ${name}`);
  } });
  return exports;
}

test('authenticated roles determine service paths and preserve management precedence', async () => {
  const paths = [];
  const service = load('./navigation.service.ts', { apiGet: async path => { paths.push(path); return { data: {} }; } });
  for (const role of ['owner', 'admin', 'staff']) {
    portal.setManagementApiUser({ roles: [{ name: role }] });
    await service.getManagementNavigationCounts();
    assert.equal(paths.at(-1), `/api/management/${role}/navigation-counts`);
  }
  portal.setManagementApiUser({ roles: ['admin', 'staff', 'owner'] });
  assert.equal(portal.managementApiPath('/bookings/7'), '/api/management/owner/bookings/7');
  portal.setManagementApiUser({ roles: ['owner', 'driver'] });
  assert.throws(() => portal.managementApiPath('/bookings'));
  portal.setManagementApiUser({ roles: ['customer'] });
  assert.throws(() => portal.managementApiPath('/bookings'));
  portal.setManagementApiUser(null);
  assert.throws(() => portal.managementApiPath('/bookings'));
});

test('shared login establishes the role prefix and logout clears it even on a network failure', async () => {
  const calls = [];
  const auth = load('../auth/auth.service.ts', {
    apiPost: async (path, body) => {
      calls.push({ path, body });
      if (path.endsWith('/logout')) throw new Error('Synthetic network failure');
      return { data: { user: { roles: ['owner'] } } };
    },
  });
  await auth.login({ email: 'sample@example.test', password: 'synthetic' });
  assert.equal(calls[0].path, '/api/management/auth/login');
  assert.equal(portal.managementApiPath('/bookings'), '/api/management/owner/bookings');
  await assert.rejects(auth.logout());
  assert.equal(calls[1].path, '/api/management/auth/logout');
  assert.throws(() => portal.managementApiPath('/bookings'));
});

test('a refresh keeps concurrent page requests usable and a rejected session clears the prefix', async () => {
  let resolve;
  portal.setManagementApiUser({ roles: ['staff'] });
  const auth = load('../auth/auth.service.ts', {
    apiGet: path => {
      assert.equal(path, '/api/management/auth/me');
      return new Promise(done => { resolve = done; });
    },
  });
  const pending = auth.getAuthenticatedUser();
  assert.equal(portal.managementApiPath('/maintenance'), '/api/management/staff/maintenance');
  resolve({ data: { user: { roles: ['staff'] } } });
  await pending;
  assert.equal(portal.managementApiPath('/vehicles/7'), '/api/management/staff/vehicles/7');
  const expired = load('../auth/auth.service.ts', { apiGet: async () => { throw new Error('401'); } });
  await assert.rejects(expired.getAuthenticatedUser());
  assert.throws(() => portal.managementApiPath('/vehicles'));
});
