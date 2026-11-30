import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function harness({ failRender = false, failSave = false, oversized = false } = {}) {
  const files = new Map([['file:///raw.jpg', 1000]]);
  const actions = [];
  const released = [];
  const exports = {};
  class File {
    constructor(uri) { this.uri = uri; }
    get exists() { return files.has(this.uri); }
    get size() { return files.get(this.uri); }
    delete() { files.delete(this.uri); }
  }
  const rendered = {
    release() { released.push('rendered'); },
    async saveAsync(options) {
      if (failSave) throw new Error('Save failed');
      actions.push(options);
      files.set('file:///cropped.jpg', oversized ? 6 * 1024 * 1024 : 3000);
      return { uri: 'file:///cropped.jpg' };
    },
  };
  const context = {
    crop(rect) { actions.push(rect); }, resize(size) { actions.push(size); },
    async renderAsync() { if (failRender) throw new Error('Render failed'); return rendered; },
    release() { released.push('context'); },
  };
  const imports = {
    './license-photo-files': { discardLicensePhoto: uri => { if (uri) files.delete(uri); } },
    'expo-image-manipulator': { ImageManipulator: { manipulate() { return context; } }, SaveFormat: { JPEG: 'jpeg' } },
    'expo-file-system': { File },
    '@/lib/customer/license-camera': { getLicenseCrop: () => ({ originX: 10, originY: 10, width: 2400, height: 1513 }) },
    '@/lib/customer/image-picker': { MAX_IMAGE_UPLOAD_BYTES: 5 * 1024 * 1024 },
  };
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./license-camera.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, require: (name) => imports[name] });
  return { ...exports, files, actions, released };
}
const image = { width: 3000, height: 4000, uri: 'file:///raw.jpg' };
const preview = { width: 300, height: 400 };
test('capture crops, resizes and compresses a private photo while removing the full-size original', async () => {
  const h = harness();
  assert.equal(await h.prepareLicensePhoto(image, preview), 'file:///cropped.jpg');
  assert.equal(h.files.has(image.uri), false);
  assert.equal(h.files.has('file:///cropped.jpg'), true);
  assert.equal(h.actions[1].width, 1600);
  assert.equal(h.actions[2].compress, 0.85);
  assert.deepEqual(h.released, ['rendered', 'context']);
  h.discardLicensePhoto('file:///cropped.jpg');
  assert.equal(h.files.size, 0);
});
test('render/save/size failures release native resources and leave no captured files', async () => {
  for (const options of [{ failRender: true }, { failSave: true }, { oversized: true }]) {
    const h = harness(options);
    await assert.rejects(h.prepareLicensePhoto(image, preview));
    assert.equal(h.files.size, 0);
    assert.ok(h.released.includes('context'));
    if (!options.failRender) assert.ok(h.released.includes('rendered'));
  }
});
