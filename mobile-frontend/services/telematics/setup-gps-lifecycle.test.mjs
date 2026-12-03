import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, dependencies) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
  return exports;
}

test('setup forwards its current-action check to foreground GPS without creating background collection', async () => {
  const isCurrent = () => true;
  const api = load('./setup-readiness.ts', {
    './device-readiness': {}, './background-location': {}, './motion-readiness': {},
    './location-readiness': { getFreshLocationFix: async current => {
      assert.equal(current, isCurrent);
      return { latitude: 14, longitude: 121, accuracy: 27, speed: null, heading: null,
        capturedAt: '2026-12-03T00:00:00.000Z', locationServicesEnabled: true };
    } },
  });
  const result = await api.collectSetupReadiness('gps_check', undefined, isCurrent);
  assert.equal(result.accuracy, 27); assert.equal(result.location_services_enabled, true);
  assert.equal(result.captured_at, '2026-12-03T00:00:00.000Z');
});

for (const cancelled of [false, true]) test(`GPS workflow ${cancelled ? 'discards a cancelled capture' : 'submits one real result'} after acquisition`, async () => {
  let current = true, submissions = 0;
  const active = () => current;
  const handover = { eligibility: { canWorkSetup: true, testMode: false }, steps: [{ type: 'gps_check', status: 'passed' }] };
  const api = load('./setup-workflow.ts', {
    '@/lib/telematics/setup': { SETUP_CHECK_ORDER: ['gps_check'], missingSetupPrerequisite: () => false },
    './network-readiness': { getNetworkReadiness: async () => true },
    './setup-readiness': { collectSetupReadiness: async (step, mounted, isCurrent) => {
      assert.equal(step, 'gps_check'); assert.equal(isCurrent, active);
      if (cancelled) current = false;
      return { accuracy: 27 };
    } },
    '@/services/api': {
      getBookingTelematicsSetup: async () => handover,
      submitTelematicsSetupAttempt: async (_, step, evidence) => {
        submissions++; assert.equal(step, 'gps_check'); assert.equal(evidence.accuracy, 27); return handover;
      },
    },
  });
  await api.runSetupChecks('SYNTHETIC', { isActive: active, onStep() {}, onUpdate() {}, confirmPhoneMount: async () => true });
  assert.equal(submissions, cancelled ? 0 : 1);
});
