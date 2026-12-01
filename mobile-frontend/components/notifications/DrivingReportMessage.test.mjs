import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
const jsx = (type, props) => ({ type, props });
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./DrivingReportMessage.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports, require(name) {
  if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
  if (name === 'react-native') return { View: 'View', Text: 'Text' };
  throw new Error(`Unexpected import ${name}`);
} });
function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (value === null || value === undefined || value === false) return [];
  return typeof value === 'object' ? [value, ...nodes(value.props.children)] : [value];
}
test('driving report shows the server grade and semantic remark without repeating the full message', () => {
  for (const [remark, label] of [['great','Great'],['good','Good'],['average','Average'],['poor','Poor']]) {
    const rendered = nodes(exports.DrivingReportMessage({ notification: { fullMessage: 'Legacy full text', data: {
      driving_grade: { score: 89.9, maximum: 100, remarks: remark }, report_body: 'Booking: DEMO\nSummary',
    } } }));
    const text = rendered.filter(node => typeof node === 'string').join('');
    assert.match(text, /89.9 \/ 100/);
    assert.ok(text.includes('Remarks:'));
    const gradeLine = rendered.find(node => node.type === 'Text' && Array.isArray(node.props.children) && node.props.children.includes('Overall grade: '));
    assert.ok(!nodes(gradeLine).includes(label));
    assert.ok(text.includes(label));
    assert.ok(text.includes('Booking: DEMO\nSummary'));
    assert.ok(!text.includes('Legacy full text'));
  }
});
test('ungraded reports never show a category and historical notices retain their full text', () => {
  const ungraded = nodes(exports.DrivingReportMessage({ notification: { data: { driving_grade: { score: null, maximum: 100, remarks: null }, report_body: 'No readings' } } }));
  assert.ok(ungraded.includes('Not graded'));
  assert.ok(!ungraded.includes('Poor'));
  assert.ok(!ungraded.includes('Remarks:'));
  const legacy = nodes(exports.DrivingReportMessage({ notification: { fullMessage: 'Overall grade: 98 / 100\nOriginal report' } }));
  assert.ok(legacy.includes('Overall grade: 98 / 100\nOriginal report'));
});
