import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
const source = ts.transpileModule(readFileSync(new URL('./date-picker.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInNewContext(source, { exports, require: createRequire(import.meta.url), Date, Intl });
const { pickerDate, pickerDateKey, pickerToday, pickerValueParts, pickerValueLabel, pickerDateInBounds } = exports;

test('calendar parsing rejects impossible dates and accepts leap days', () => {
  for (const value of ['', undefined, '2026-2-01', '2026-02-29', '2026-04-31', '2026-00-12', '2026-13-01', '2026-12-32']) {
    assert.equal(pickerDate(value), undefined, String(value));
  }
  for (const value of ['2024-02-29', '2026-12-07', '2027-01-01']) {
    assert.equal(pickerDateKey(pickerDate(value)), value);
  }
});

test('date selection uses inclusive bounds, including a same-day maintenance range', () => {
  assert.equal(pickerDateInBounds('2026-12-07', '2026-12-07', '2026-12-07'), true);
  assert.equal(pickerDateInBounds('2026-12-06', '2026-12-07'), false);
  assert.equal(pickerDateInBounds('2026-12-08', undefined, '2026-12-07'), false);
  assert.equal(pickerDateInBounds('2026-12-07', '2026-12-07T00:00:00', '2026-12-07T23:59:59'), true);
  assert.equal(pickerDateInBounds('2026-02-30'), false);
});

test('the date and displayed time remain Manila-based in different browser timezones', () => {
  const previous = process.env.TZ;
  try {
    for (const zone of ['UTC', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Asia/Manila']) {
      process.env.TZ = zone;
      assert.equal(pickerDateKey(pickerDate('2026-12-07')), '2026-12-07');
      assert.equal(pickerDateKey(new Date('2026-12-06T16:00:00Z')), '2026-12-07');
      assert.equal(pickerDateKey(new Date('2026-12-06T15:59:59Z')), '2026-12-06');
      assert.match(pickerValueLabel('2026-12-07T00:03:09', true, true), /Dec 7, 2026.*12:03:09\s*AM/);
      assert.equal(pickerValueLabel('2026-12-07', false, false), 'Dec 7, 2026');
      assert.equal(pickerDateKey(pickerToday()), pickerDateKey(new Date()));
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('date-time drafts preserve seconds and optional blank fields', () => {
  assert.deepEqual({ ...pickerValueParts('2026-12-07T23:59:08') }, { date: '2026-12-07', hour: '23', minute: '59', second: '08' });
  assert.deepEqual({ ...pickerValueParts('') }, { date: '', hour: '00', minute: '00', second: '00' });
  assert.equal(pickerValueLabel('', true, true), '');
  assert.equal(pickerValueLabel('invalid', true, true), '');
  assert.match(pickerValueLabel('2026-12-07T23:59:08', true, true), /11:59:08\s*PM/);
});
