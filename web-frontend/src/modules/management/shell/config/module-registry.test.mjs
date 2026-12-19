import * as managementPortal from '../../../../services/management/portal.ts';
managementPortal.setManagementApiUser({ roles: ['owner'] });
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(path, dependencies) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, { exports, require(name) {
    if (name === '@/services/management/portal') return managementPortal;
    if (name === 'lucide-react') return {};
    if (name in dependencies) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  } });
  return exports;
}
const registry = load('./module-registry.ts', {});
const visible = (portal, permissions, roles = [portal]) => Array.from(registry.managementModulesForPortal(portal, new Set(permissions), roles), module => module.id);

test('technical Admin sees monitoring and research without business modules', () => {
  assert.deepEqual(visible('admin', ['view dashboard', 'view fleet tracker', 'view driving analysis', 'manage geofences', 'view research', 'view activity log'], ['admin']),
    ['errors', 'geofences', 'fleetTracker', 'drivingAnalysis', 'research', 'modelExplorer', 'driveMonitoring']);
});

test('Owner sees business controls in the Owner portal without research', () => {
  const modules = visible('owner', ['view dashboard', 'manage bookings', 'manage vehicles', 'manage maintenance', 'review documents', 'view reports', 'view personnel', 'manage delivery pricing', 'view activity log']);
  assert.ok(modules.includes('personnel') && modules.includes('deliveryPricing') && modules.includes('bookings'));
  assert.ok(!modules.includes('research') && !modules.includes('modelExplorer'));
  assert.deepEqual(visible('owner', []), []);
});

test('Staff sees verified-edit pricing and Driver directory without technical administration', () => {
  const modules = visible('staff', ['view dashboard', 'manage bookings', 'manage vehicles', 'manage maintenance', 'review documents', 'view reports', 'view personnel', 'manage delivery pricing']);
  assert.ok(modules.includes('deliveryPricing') && modules.includes('personnel'));
  assert.ok(!modules.includes('research') && !modules.includes('errors'));
  assert.equal(registry.managementPath('staff', 'deliveryPricing'), '/staff/delivery-pricing');
});

test('each role lands in its separate portal', () => {
  const auth = load('../../../../services/auth/auth.service.ts', {
    '@/services/http': {}, '@/modules/management/shell/config/module-registry': registry,
  });
  assert.equal(auth.getDashboardPathForUser({ roles: ['owner'], permissions: ['view dashboard'] }), '/owner');
  assert.equal(auth.getDashboardPathForUser({ roles: ['admin'], permissions: ['view dashboard', 'view fleet tracker'] }), '/admin/fleet');
  assert.equal(auth.getDashboardPathForUser({ roles: ['staff'], permissions: ['view dashboard'] }), '/staff');
  assert.equal(auth.getDashboardPathForUser({ roles: ['customer'], permissions: [] }), '/login');
});


test('technical Admin landing avoids the dashboard even with stale grants and uses an authorized fallback', () => {
  const auth = load('../../../../services/auth/auth.service.ts', {
    '@/services/http': {}, '@/modules/management/shell/config/module-registry': registry,
  });
  assert.equal(auth.getDashboardPathForUser({ roles: ['admin'], permissions: ['view dashboard', 'view research'] }), '/admin/research');
  assert.equal(auth.getDashboardPathForUser({ roles: ['admin'], permissions: ['view dashboard'] }), '/login');
  assert.equal(auth.getDashboardPathForUser({ roles: ['owner', 'admin'], permissions: ['view dashboard'] }), '/owner');
  assert.ok(!visible('admin', ['view dashboard'], ['admin']).includes('dashboard'));
  assert.ok(visible('owner', ['view dashboard'], ['owner', 'admin']).includes('dashboard'));
});


test('portal paths and module lists reject other roles and stale research grants', () => {
  assert.equal(registry.managementPath('owner', 'research'), null);
  assert.equal(registry.managementPath('admin', 'bookings'), null);
  assert.equal(registry.managementPath('owner', 'bookings'), '/owner/booking');
  assert.equal(registry.managementModuleForPath('/owner/vehicle/7/edit', 'owner').id, 'vehicles');
  assert.deepEqual(visible('admin', ['view fleet tracker'], ['owner', 'admin']), []);
  assert.deepEqual(visible('staff', ['manage bookings'], ['owner', 'staff']), []);
  assert.deepEqual(visible('owner', ['view research'], ['owner']), []);
  assert.deepEqual(visible('owner', ['view fleet tracker'], ['owner', 'driver']), []);
});


test('accounts with no allowed module return to sign-in instead of redirecting to themselves', () => {
  const auth = load('../../../../services/auth/auth.service.ts', {
    '@/services/http': {}, '@/modules/management/shell/config/module-registry': registry,
  });
  for (const role of ['owner', 'admin', 'staff']) {
    assert.equal(auth.getDashboardPathForUser({ roles: [role], permissions: [] }), '/login');
  }
  assert.equal(auth.getDashboardPathForUser({ roles: ['owner'], permissions: ['manage bookings'] }), '/owner/booking');
  assert.equal(auth.getDashboardPathForUser({ roles: ['staff'], permissions: ['manage bookings'] }), '/staff/booking');
});
