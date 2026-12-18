import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
const source = ts.transpileModule(readFileSync(new URL('./model-training.service.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInNewContext(source, { exports, require() { return {}; } });
const library = { baseline: { id: 'baseline', name: 'RC baseline', recording_count: 144, model_sha256: 'baseline-hash' }, active: { version_id: null }, versions: [] };

test('the original RC row is present and activated when the registry uses baseline', () => {
  const entries = exports.getRcModelEntries(library);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'baseline');
  assert.equal(entries[0].activated, true);
  assert.equal(entries[0].recording_count, 144);
  assert.equal(entries[0].version, null);
});

test('activation follows the registry rather than always labeling the baseline activated', () => {
  const version = { id: 'candidate', name: 'Candidate', recording_count: 150, state: 'ready' };
  const entries = exports.getRcModelEntries({ ...library, active: { version_id: version.id }, versions: [version] });
  assert.equal(entries[0].activated, false);
  assert.equal(entries[1].activated, true);
  assert.equal(entries[1].version, version);
});

test('missing private metadata keeps the baseline row without inventing its recording count', () => {
  const entries = exports.getRcModelEntries({ ...library, baseline: { ...library.baseline, recording_count: null } });
  assert.equal(entries[0].recording_count, null);
  assert.equal(entries[0].activated, true);
});
