import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./license-camera.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports });
const { getLicenseGuide, getLicenseCrop, LICENSE_ASPECT_RATIO } = exports;

test('license guide stays centered and inside small, large and tablet preview areas', () => {
  for (const size of [{ width: 280, height: 374 }, { width: 400, height: 534 }, { width: 750, height: 1000 }]) {
    const rect = getLicenseGuide(size);
    assert.ok(Math.abs(rect.width / rect.height - LICENSE_ASPECT_RATIO) < 0.001);
    assert.ok(rect.x > 0 && rect.y > 0);
    assert.ok(Math.abs(rect.x * 2 + rect.width - size.width) < 0.001);
    assert.ok(Math.abs(rect.y * 2 + rect.height - size.height) < 0.001);
  }
});
test('crop maps the visible guide to portrait and landscape sensor images with aspect-fit previews without leaving image bounds', () => {
  for (const image of [{ width: 3000, height: 4000 }, { width: 4000, height: 3000 }]) {
    const rect = getLicenseCrop(image, { width: 300, height: 400 });
    assert.ok(Math.abs(rect.width / rect.height - LICENSE_ASPECT_RATIO) < 0.01);
    assert.ok(rect.originX >= 0 && rect.originY >= 0);
    assert.ok(rect.originX + rect.width <= image.width);
    assert.ok(rect.originY + rect.height <= image.height);
    assert.ok(Math.abs(rect.originX * 2 + rect.width - image.width) <= 2);
    assert.ok(Math.abs(rect.originY * 2 + rect.height - image.height) <= 2);
  }
});
test('an unmeasured preview cannot produce an accidental whole-image crop', () => {
  assert.throws(() => getLicenseCrop({ width: 3000, height: 4000 }, { width: 0, height: 0 }));
  assert.throws(() => getLicenseCrop({ width: 0, height: 0 }, { width: 300, height: 400 }));
  assert.throws(() => getLicenseCrop({ width: 1080, height: 1920 }, { width: 300, height: 400 }));
});
