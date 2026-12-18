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
    if (name === 'lucide-react') return {};
    if (name in dependencies) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  } });
  return exports;
}
const registry = load('./module-registry.ts', {});
const visible = (portal, permissions, roles = portal === 'staff' ? ['staff'] : ['owner']) => Array.from(registry.managementModulesForPortal(portal, new Set(permissions), roles), module => module.id);

test('technical Admin sees monitoring and research without business modules', () => {
  assert.deepEqual(visible('admin', ['view dashboard', 'view fleet tracker', 'view driving analysis', 'manage geofences', 'view research', 'view activity log'], ['admin']),
    ['errors', 'geofences', 'fleetTracker', 'drivingAnalysis', 'research', 'modelExplorer', 'driveMonitoring']);
});

test('Owner sees business controls without inheriting research from the admin route', () => {
  const modules = visible('admin', ['view dashboard', 'manage bookings', 'manage vehicles', 'manage maintenance', 'review documents', 'view reports', 'view personnel', 'manage delivery pricing', 'view activity log']);
  assert.ok(modules.includes('personnel') && modules.includes('deliveryPricing') && modules.includes('bookings'));
  assert.ok(!modules.includes('research') && !modules.includes('modelExplorer'));
  assert.deepEqual(visible('admin', []), []);
});

test('Staff sees verified-edit pricing and Driver directory without technical administration', () => {
  const modules = visible('staff', ['view dashboard', 'manage bookings', 'manage vehicles', 'manage maintenance', 'review documents', 'view reports', 'view personnel', 'manage delivery pricing']);
  assert.ok(modules.includes('deliveryPricing') && modules.includes('personnel'));
  assert.ok(!modules.includes('research') && !modules.includes('errors'));
  assert.equal(registry.managementPath('staff', 'deliveryPricing'), '/staff/delivery-pricing');
});

test('Owner-only accounts and technical Admins use the shared portal while Staff retains its portal', () => {
  const auth = load('../../../../services/auth/auth.service.ts', {
    '@/services/http': {}, '@/modules/management/shell/config/module-registry': registry,
  });
  assert.equal(auth.getDashboardPathForUser({ roles: ['owner'], permissions: ['view dashboard'] }), '/admin');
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
  assert.equal(auth.getDashboardPathForUser({ roles: ['owner', 'admin'], permissions: ['view dashboard'] }), '/admin');
  assert.ok(!visible('admin', ['view dashboard'], ['admin']).includes('dashboard'));
  assert.ok(visible('admin', ['view dashboard'], ['owner', 'admin']).includes('dashboard'));
});
