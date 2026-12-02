import { zodResolver } from '@hookform/resolvers/zod';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useReducer, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from 'react-native';

import { DOCUMENT_PRIVACY_VERSION, useDocumentPrivacyAgreement } from '@/components/profile/DocumentPrivacyNotice';
import { submitCustomerDocument, useCustomer } from '@/lib/customer/customer-store';
import { canSubmitLicense, emptyLicenseCapture, licenseCaptureReducer } from '@/lib/customer/license-document-flow';
import { extractLicenseDetails, uploadCustomerDocument } from '@/services/api/document.service';
import { discardLicensePhoto } from '@/services/documents/license-photo-files';
import { ApiError } from '@/services/http';
import type { CustomerDocumentUploads } from '@/types/customer';
import { getCustomerDocumentSchema } from '@/validation/profile/schemas';
import { completeLicenseOcrFieldsSchema, type LicenseOcrFields } from '@/validation/profile/license-ocr';

export function useLicenseDocumentForm(onSubmitted: () => void) {
  const customer = useCustomer();
  const { accepted } = useDocumentPrivacyAgreement();
  const focused = useIsFocused();
  const [capture, dispatch] = useReducer(licenseCaptureReducer, emptyLicenseCapture);
  const currentCapture = useRef(capture);
  currentCapture.current = capture;
  const allowed = accepted && focused && customer.documentStatuses['driver-license'] !== 'pending-review';
  const active = useRef(allowed);
  active.current = allowed;
  const mounted = useRef(true);
  const checking = useRef<AbortController | null>(null);
  const submitting = useRef(false);
  const ownedFiles = useRef(new Set<string>());
  const form = useForm<CustomerDocumentUploads>({
    defaultValues: { ...customer.documents, driverLicenseFullName: '', driverLicenseAddress: '', driverLicenseDlCodes: '', driverLicenseNumber: '', driverLicenseExpirationDate: '', driverLicenseFront: '', driverLicenseBack: '' },
    resolver: zodResolver(getCustomerDocumentSchema('driver-license')),
  });

  useEffect(() => {
    mounted.current = true;
    const files = ownedFiles.current;
    return () => {
      mounted.current = false;
      checking.current?.abort();
      files.forEach(discardLicensePhoto);
      files.clear();
    };
  }, []);
  useEffect(() => {
    if (!allowed) checking.current?.abort();
  }, [allowed]);

  const checkImage = async (side: 'front' | 'back', uri: string, signal: AbortSignal) => {
    if (!mounted.current || !active.current || signal.aborted || checking.current) throw new Error('Please try again.');
    if (side === 'back') return undefined;
    const current = currentCapture.current;
    if (current.front === uri && current.fields) return current.fields;
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    checking.current = controller;
    try {
      const fields = await extractLicenseDetails(uri, controller.signal);
      if (!mounted.current || !active.current || controller.signal.aborted) throw new Error('Scan canceled.');
      return fields;
    } catch (error) {
      if (controller.signal.aborted) throw error;
      const message = error instanceof ApiError ? error.errors?.document?.[0] ?? error.message : 'Could not read the license front.';
      throw new Error(message.replace(/ Retake the license front or choose a clearer image\.$/, ''));
    } finally {
      signal.removeEventListener('abort', abort);
      if (checking.current === controller) checking.current = null;
    }
  };

  const acceptImage = (side: 'front' | 'back', uri: string, fields: LicenseOcrFields | undefined, owned: boolean) => {
    if (!mounted.current || !active.current) { if (owned) discardLicensePhoto(uri); return; }
    if (owned) ownedFiles.current.add(uri);
    if (side === 'front') {
      if (!completeLicenseOcrFieldsSchema.safeParse(fields).success || !fields) return;
      if (currentCapture.current.front !== uri || !currentCapture.current.fields) {
        form.setValue('driverLicenseFullName', fields.full_name ?? '');
        form.setValue('driverLicenseAddress', fields.address ?? '');
        form.setValue('driverLicenseDlCodes', fields.dl_codes ?? '');
        form.setValue('driverLicenseNumber', fields.document_number ?? '');
        form.setValue('driverLicenseExpirationDate', fields.expires_at ?? '');
      }
      form.setValue('driverLicenseFront', uri);
      form.clearErrors('driverLicenseFront');
      dispatch({ type: 'frontAccepted', uri, fields });
    } else {
      form.setValue('driverLicenseBack', uri);
      form.clearErrors('driverLicenseBack');
      dispatch({ type: 'backAccepted', uri });
    }
  };

  const submit = async (values: CustomerDocumentUploads) => {
    const current = currentCapture.current;
    if (!mounted.current || !active.current || submitting.current || !canSubmitLicense(current)
      || values.driverLicenseFront !== current.front || values.driverLicenseBack !== current.back) return;
    submitting.current = true;
    try {
      const document = await uploadCustomerDocument('driver-license', values, DOCUMENT_PRIVACY_VERSION);
      submitCustomerDocument('driver-license', values, document, customer.id);
      if (mounted.current) onSubmitted();
    } catch (error) {
      if (!mounted.current) return;
      const fieldMap: Record<string, keyof CustomerDocumentUploads> = {
        full_name: 'driverLicenseFullName', address: 'driverLicenseAddress', document_number: 'driverLicenseNumber',
        dl_codes: 'driverLicenseDlCodes',
        expires_at: 'driverLicenseExpirationDate', front_file: 'driverLicenseFront', back_file: 'driverLicenseBack',
      };
      if (error instanceof ApiError && error.errors) {
        Object.entries(error.errors).forEach(([key, messages]) => {
          if (fieldMap[key] && messages[0]) form.setError(fieldMap[key], { type: 'server', message: messages[0] });
        });
        if (error.errors.front_file) dispatch({ type: 'invalidateFront' });
        else if (error.errors.back_file) dispatch({ type: 'invalidateBack' });
        if (!error.errors.front_file && !error.errors.back_file && Object.keys(error.errors).some(key => fieldMap[key])) return;
      }
      Alert.alert('Could not submit', error instanceof ApiError
        ? Object.values(error.errors ?? {}).flat()[0] ?? error.message
        : 'Check your connection and try again.',
      error instanceof ApiError && error.status > 0 && error.status < 500 && error.status !== 408
        ? [{ text: 'OK' }]
        : [{ text: 'Close' }, { text: 'Retry', onPress: () => { void form.handleSubmit(submit)(); } }]);
    } finally { submitting.current = false; }
  };

  return { form, capture, dispatch, checkImage, acceptImage, allowed, onSubmit: form.handleSubmit(submit) };
}
