import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as portalHelpers from '../../../../services/management/portal.ts';

function load(file, dependencies) {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(source, { exports, require(name) {
    if (name === 'lucide-react') return {};
    if (name === '@/services/management/portal') return portalHelpers;
    if (name in dependencies) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  } });
  return exports;
}

const registry = load('../config/module-registry.ts', {});
const auth = load('../../../../services/auth/auth.service.ts', {
  '@/services/http': {}, '@/modules/management/shell/config/module-registry': registry,
});

function render(portal, path, roles, permissions, status = 'ready') {
  const redirects = [];
  const guard = load('./ManagementAccessGuard.tsx', {
    react: { useEffect: effect => effect() },
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    'next/navigation': { usePathname: () => path, useRouter: () => ({ replace: path => redirects.push(path) }) },
    '@/services/auth': auth,
    '../config/module-registry': registry,
    '../context/ManagementSessionProvider': { useManagementSession: () => ({ status, user: roles ? { roles, permissions } : null }) },
  });
  const output = guard.ManagementAccessGuard({ portal, children: 'authorized content' });
  return { output, redirects };
}

test('matching role pages render while cross-portal visits redirect without rendering module content', () => {
  for (const role of ['owner', 'admin', 'staff']) {
    const matching = render(role, `/${role}/fleet`, [role], ['view fleet tracker']);
    assert.equal(matching.output.props.children, 'authorized content');
    assert.deepEqual(matching.redirects, []);
    const other = role === 'owner' ? 'admin' : 'owner';
    const denied = render(other, `/${other}/fleet`, [role], ['view fleet tracker']);
    assert.notEqual(denied.output.props.children, 'authorized content');
    assert.deepEqual(denied.redirects, [`/${role}/fleet`]);
  }
});

test('Owner profile and retained mixed membership stay inside Owner', () => {
  assert.equal(render('owner', '/owner/profile', ['owner', 'admin'], []).output.props.children, 'authorized content');
  assert.deepEqual(render('admin', '/admin/fleet', ['owner', 'admin'], ['view dashboard']).redirects, ['/owner']);
  assert.deepEqual(render('owner', '/owner/profile', ['admin'], ['view fleet tracker']).redirects, ['/admin/fleet']);
});

test('loading waits and expired or permissionless sessions return to sign-in', () => {
  assert.deepEqual(render('owner', '/owner', null, [], 'loading').redirects, []);
  assert.deepEqual(render('owner', '/owner', null, [], 'error').redirects, ['/login']);
  assert.deepEqual(render('owner', '/owner', ['owner'], []).redirects, ['/login']);
});
