import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./document-preview.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports });
const fit = exports.fitDocumentPreview;

test('document previews preserve the complete landscape or portrait image within phone and tablet bounds', () => {
  for (const image of [{ width: 1600, height: 1000 }, { width: 1000, height: 1600 }, { width: 600, height: 600 }]) {
    for (const [width, height] of [[286, 400], [396, 650], [898, 820], [700, 190]]) {
      const result = fit(image, width, height);
      assert.ok(result.width <= width + 1e-8 && result.height <= height + 1e-8);
      assert.ok(Math.abs(result.width / result.height - image.width / image.height) < 1e-8);
      assert.ok(Math.abs(result.width - width) < 1e-8 || Math.abs(result.height - height) < 1e-8);
    }
  }
  assert.equal(fit({ width: 1600, height: 1000 }, 396, 650).height, 247.5);
});

test('unknown or invalid dimensions never reserve a full-screen image holder', () => {
  for (const image of [null, { width: 0, height: 1 }, { width: NaN, height: 5 }, { width: 100, height: Infinity }]) {
    assert.equal(fit(image, 300, 600), null);
  }
  assert.equal(fit({ width: 100, height: 200 }, 0, 500), null);
});
