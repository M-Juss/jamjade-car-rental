import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const compiled = ts.transpileModule(readFileSync(new URL('./LicenseDocumentScreen.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function screen(status, submitted = true) {
  const document = submitted ? { fullName: 'SAMPLE CUSTOMER', address: '123 EXAMPLE ROAD', dlCodes: 'B, B1', documentNumber: 'X99-11-123456', expiresAt: '2035-12-31', frontFileUrl: 'https://example.test/front.jpg', backFileUrl: 'https://example.test/back.jpg' } : null;
  const customer = { submittedLicense: document, documentStatuses: { 'driver-license': status } };
  let editing = false, tree;
  const exports = {};
  const jsx = (type, props) => ({ type, props });
  const imports = {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: { useState: () => [editing, value => { editing = value; }], useCallback: callback => callback },
    '@react-navigation/native': { useIsFocused: () => true, useFocusEffect() {} },
    'expo-router': { useRouter: () => ({ replace() {} }) },
    'react-native': { View: 'View', Text: 'Text' },
    '@/components/common/MetadataList': { MetadataList: 'Details' },
    '@/components/onboarding/OnboardingScreenFrame': { OnboardingScreenFrame: 'Frame' },
    '@/components/profile': { DocumentReviewBadge: 'Status' },
    '@/components/profile/DocumentImagePreview': { DocumentImagePreview: 'ImagePreview' },
    '@/components/profile/DocumentScreenHeader': { DocumentScreenHeader: 'Header' },
    '@/components/ui/BottomActionButton': { BottomActionButton: 'BottomAction' },
    '@/forms/profile/LicenseDocumentForm': { LicenseDocumentForm: 'CaptureForm' },
    '@/lib/customer/customer-store': { useCustomer: () => customer },
    '@/providers/AuthProvider': { useAuth: () => ({ refreshProfile: async () => {} }) },
    '@/utils/calculateAge': { formatDisplayDate: value => value },
  };
  vm.runInNewContext(compiled, { exports, require(name) {
    if (name in imports) return imports[name];
    throw new Error(`Unexpected import: ${name}`);
  } });
  function nodes(node) {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(nodes);
    return [node, ...nodes(node.props?.children)];
  }
  function render() { tree = exports.LicenseDocumentScreen({}); }
  render();
  return { document, customer, render, get tree() { return tree; }, find: type => nodes(tree).filter(node => node.type === type) };
}

for (const status of ['verified', 'pending-review', 'rejected']) test(`${status} opens the submitted details and image viewer without capture controls`, () => {
  const current = screen(status);
  assert.equal(current.find('CaptureForm').length, 0);
  assert.equal(current.find('ImagePreview').length, 2);
  const details = current.find('Details')[0].props.items;
  assert.equal(details.length, 5);
  assert.equal(details[0].value, 'SAMPLE CUSTOMER');
  assert.equal(details[1].value, '123 EXAMPLE ROAD');
  assert.equal(details[4].label, 'DL Codes');
  assert.equal(details[4].value, 'B, B1');
  if (status === 'pending-review') assert.equal(current.tree.props.action, undefined);
  else assert.equal(current.tree.props.action.props.label, 'Edit & resubmit');
});

test('Edit & resubmit opens capture; Cancel restores the existing submission without changing it', () => {
  const current = screen('verified');
  const saved = JSON.stringify(current.document);
  current.tree.props.action.props.onPress(); current.render();
  assert.equal(current.tree.type, 'CaptureForm');
  current.tree.props.onCancel(); current.render();
  assert.equal(current.tree.type, 'Frame');
  assert.equal(JSON.stringify(current.document), saved);
});

test('new submissions start capture and historical missing name/address are never copied from the profile', () => {
  assert.equal(screen('not-submitted', false).tree.type, 'CaptureForm');
  const current = screen('verified');
  current.document.fullName = null; current.document.address = null; current.document.dlCodes = null; current.render();
  assert.equal(current.find('Details')[0].props.items[0].value, '—');
  assert.equal(current.find('Details')[0].props.items[1].value, '—');
  assert.equal(current.find('Details')[0].props.items[4].value, '—');
});
