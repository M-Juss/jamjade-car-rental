import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
const jsx = (type, props) => ({ type, props });
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('./DrivingGradeDetails.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports, require(name) {
  if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
  if (name === 'react') return { useState: value => [value, () => {}] };
  if (name === 'lucide-react') return { Info: 'Info' };
  if (name === './DrivingRemarkBadge') return { DrivingRemarkBadge: 'Remark' };
  if (name.endsWith('/button')) return { Button: 'Button' };
  if (name.endsWith('/dialog')) return { Dialog: 'Dialog', DialogTrigger: 'Trigger' };
  if (name.endsWith('/FormDialogLayout')) return { FormDialogContent: 'Content', FormDialogHeader: 'Header' };
  throw new Error(`Unexpected import: ${name}`);
} });
function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (value === null || value === undefined || value === false) return [];
  return typeof value === 'object' ? [value, ...nodes(value.props.children)] : [value];
}

test('grade formatting uses the server display value and preserves finalizing and ungraded states', () => {
  assert.equal(exports.formatDrivingGrade({ score: 89, display_score: 89.0, maximum: 100, status: 'final' }), '89.0 / 100');
  assert.equal(exports.formatDrivingGrade({ score: 89.95, display_score: 90, maximum: 100, status: 'final' }), '90.0 / 100');
  assert.equal(exports.formatDrivingGrade({ score: 100, display_score: null, maximum: 100, status: 'pending' }), 'Finalizing');
  assert.equal(exports.formatDrivingGrade({ score: null, status: 'not_graded' }), 'Not graded');
});

test('Grading info renders the server-provided bands without inventing client thresholds', () => {
  const grading = { maximum: 100, breakdown: Object.fromEntries(['harsh_acceleration','harsh_braking','harsh_cornering','harsh_swerve'].map(key => [key, { points_each: 2 }])),
    remark_bands: [ { key: 'great', minimum: 90, maximum: 100 }, { key: 'good', minimum: 75, maximum: 89.9 },
      { key: 'average', minimum: 60, maximum: 74.9 }, { key: 'poor', minimum: 0, maximum: 59.9 } ] };
  const rendered = nodes(exports.GradingDialog({ grading }));
  const text = rendered.filter(node => typeof node === 'string').join('');
  for (const range of ['90.0–100.0', '75.0–89.9', '60.0–74.9', '0.0–59.9']) assert.ok(text.includes(range));
  assert.match(text, /Deduction Points/);
  assert.deepEqual(rendered.filter(node => node.type === 'Remark').map(node => node.props.remark), ['great', 'good', 'average', 'poor']);
});

test('score calculation shows the server remark beside the one-decimal final grade only', () => {
  const grading = { score: 94, display_score: 94, maximum: 100, deductions: 6, remarks: 'great', status: 'final',
    breakdown: Object.fromEntries(['harsh_acceleration','harsh_braking','harsh_cornering','harsh_swerve'].map(key => [key, { count: 0, points_each: 2, deduction: 0 }])) };
  const rendered = nodes(exports.ScoreCalculation({ grading }));
  assert.deepEqual(rendered.filter(node => node.type === 'Remark').map(node => node.props.remark), ['great']);
  assert.ok(rendered.includes('94.0'));
  for (const status of ['pending', 'not_graded']) {
    const result = nodes(exports.ScoreCalculation({ grading: { ...grading, status, score: null, remarks: null } }));
    assert.equal(result.filter(node => node.type === 'Remark').length, 0);
  }
});
