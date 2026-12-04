import { requireOptionalNativeModule } from 'expo';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Controller } from 'react-hook-form';
import { ActivityIndicator, Alert, BackHandler, Text, View } from 'react-native';

import { ActionButton } from '@/components/bookings';
import { OnboardingScreenFrame } from '@/components/onboarding/OnboardingScreenFrame';
import { DocumentImagePreview } from '@/components/profile/DocumentImagePreview';
import { DocumentScreenHeader } from '@/components/profile/DocumentScreenHeader';
import type { LicenseCameraProps } from '@/components/profile/LicenseCamera';
import { BottomActionButton } from '@/components/ui/BottomActionButton';
import { DatePickerInput, getRelativeDateKey } from '@/components/ui/DatePickerInput';
import { FormInput } from '@/components/ui/FormInput';
import { themeColors } from '@/constants/theme';
import { useLicenseDocumentForm } from '@/hooks/profile/use-license-document-form';
import { formatDriverLicenseNumber } from '@/lib/customer/driver-license';
import { pickImageFromDevice } from '@/lib/customer/image-picker';

const LicenseCamera = lazy(() => import('@/components/profile/LicenseCamera').then(module => ({ default: module.LicenseCamera })));

function LicenseImagePicker({ side, onBack, onClose, onUse, checkImage }: LicenseCameraProps) {
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => { request.current?.abort(); }, []);
  const pick = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const result = await pickImageFromDevice();
      if (controller.signal.aborted) return;
      if (result.error) throw new Error(result.error === 'too-large' ? 'Maximum image size is 5 MB.' : 'Could not open your photos.');
      if (!result.uri) return;
      const fields = await checkImage(result.uri, controller.signal);
      if (!controller.signal.aborted) onUse(result.uri, fields, false);
    } catch (error) {
      if (!controller.signal.aborted) Alert.alert('Image not accepted', error instanceof Error ? error.message : 'Choose a clearer image.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  return <OnboardingScreenFrame action={<BottomActionButton label={busy ? 'Checking image…' : 'Choose image from gallery'} disabled={busy} onPress={() => { void pick(); }} secondaryLabel="Cancel" onSecondaryPress={onClose} />}>
    <DocumentScreenHeader title={`License ${side}`} onBack={onBack} />
    <Text className="font-sans mt-section text-body text-secondary-foreground">Camera capture requires an app update.</Text>
  </OnboardingScreenFrame>;
}

export function LicenseDocumentForm({ onCancel, onSubmitted, resubmitting = false }: {
  onCancel: () => void;
  onSubmitted: () => void;
  resubmitting?: boolean;
}) {
  const flow = useLicenseDocumentForm(onSubmitted);
  const { form, capture, dispatch } = flow;
  const busy = form.formState.isSubmitting;
  const [hasCamera] = useState(() => Boolean(requireOptionalNativeModule('ExpoCamera') && requireOptionalNativeModule('ExpoImageManipulator')));
  const goBack = () => {
    if (capture.step === 'front') onCancel();
    else dispatch({ type: capture.step === 'back' ? 'showFront' : 'showBack' });
  };

  useEffect(() => {
    if (capture.step !== 'review') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) dispatch({ type: 'showBack' });
      return true;
    });
    return () => listener.remove();
  }, [busy, capture.step, dispatch]);

  if (capture.step !== 'review') {
    const side = capture.step;
    const props: LicenseCameraProps = {
      side, initialUri: side === 'front' ? capture.front : capture.back,
      onBack: goBack, onClose: onCancel,
      checkImage: (uri, signal) => flow.checkImage(side, uri, signal),
      onUse: (uri, fields, owned) => flow.acceptImage(side, uri, fields, owned),
    };
    return hasCamera ? <Suspense fallback={<View className="flex-1 items-center justify-center bg-background"><ActivityIndicator accessibilityLabel="Opening camera" color={themeColors.primary} /></View>}><LicenseCamera key={side} {...props} /></Suspense>
      : <LicenseImagePicker key={side} {...props} />;
  }

  return <OnboardingScreenFrame action={<BottomActionButton
    label={busy ? 'Submitting…' : 'Submit'} disabled={busy || !flow.allowed}
    onPress={() => { void flow.onSubmit(); }} secondaryLabel="Cancel" onSecondaryPress={onCancel}
    footer={resubmitting ? <Text className="font-sans mb-2 text-caption text-secondary-foreground">Resubmitting requires a new review.</Text> : undefined}
  />}>
    <DocumentScreenHeader title="Review license" onBack={() => { if (!busy) goBack(); }} />
    <View className="mt-section gap-section">
      <View className="gap-4 rounded-card border border-border bg-surface p-card">
        <Controller control={form.control} name="driverLicenseFullName" render={({ field, fieldState }) => <FormInput ref={field.ref} label="Name" value={field.value} onBlur={field.onBlur} onChangeText={field.onChange} editable={!busy} error={fieldState.error?.message} />} />
        <Controller control={form.control} name="driverLicenseAddress" render={({ field, fieldState }) => <FormInput ref={field.ref} label="Address" value={field.value} onBlur={field.onBlur} onChangeText={field.onChange} editable={!busy} multiline error={fieldState.error?.message} />} />
        <Controller control={form.control} name="driverLicenseNumber" render={({ field, fieldState }) => <FormInput ref={field.ref} label="License number" value={field.value} onBlur={field.onBlur} onChangeText={value => field.onChange(formatDriverLicenseNumber(value))} autoCapitalize="characters" maxLength={13} editable={!busy} error={fieldState.error?.message} />} />
        <Controller control={form.control} name="driverLicenseExpirationDate" render={({ field, fieldState }) => <DatePickerInput label="Expiration date" value={field.value} onChange={field.onChange} minimumDate={getRelativeDateKey(1)} disabled={busy} error={fieldState.error?.message} />} />
        <Controller control={form.control} name="driverLicenseDlCodes" render={({ field, fieldState }) => <FormInput ref={field.ref} label="DL Codes" value={field.value ?? ''} onBlur={field.onBlur} onChangeText={field.onChange} autoCapitalize="characters" editable={!busy} error={fieldState.error?.message} />} />
      </View>
      <View className="flex-row gap-3">
        <View className="min-w-0 flex-1 gap-2"><DocumentImagePreview label="Front" uri={capture.front} /><ActionButton label="Change front" disabled={busy} onPress={() => dispatch({ type: 'showFront' })} /></View>
        <View className="min-w-0 flex-1 gap-2"><DocumentImagePreview label="Back" uri={capture.back} /><ActionButton label="Change back" disabled={busy} onPress={() => dispatch({ type: 'showBack' })} /></View>
      </View>
    </View>
  </OnboardingScreenFrame>;
}
