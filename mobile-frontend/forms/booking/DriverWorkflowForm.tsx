import { armDriverReleaseStart } from '@/lib/telematics/driver-release-start';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert, AppState, Text, View } from 'react-native';

import { ActionButton } from '@/components/bookings/ActionButton';
import { updateDriverWorkflow } from '@/services/api/driver-workflow.service';
import { ApiError } from '@/services/http';
import { driverWorkflowSchema, type DriverWorkflowInput } from '@/validation/booking/driver-workflow';
import type { Booking, DriverWorkflow } from '@/types/booking';

export function DriverWorkflowForm({ bookingId, bookingCode, workflow, operatorId, onUpdated }: {
  operatorId?: number;
  bookingId: number;
  bookingCode: string;
  workflow: DriverWorkflow;
  onUpdated: (booking: Booking, action: DriverWorkflowInput['action']) => void | Promise<void>;
}) {
  const router = useRouter();
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [error, setError] = useState('');
  const { handleSubmit, setValue, formState: { isSubmitting } } = useForm<DriverWorkflowInput>({ resolver: zodResolver(driverWorkflowSchema) });
  const submit = handleSubmit(async (values) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError('');
    try {
      const updated = await updateDriverWorkflow(bookingId, values);
      if (!mounted.current) return;
      if (values.action === 'start_rental' && operatorId && AppState.currentState === 'active') armDriverReleaseStart(operatorId, bookingCode);
      await onUpdated(updated, values.action);
    } catch (failure) {
      setError(failure instanceof ApiError
        ? failure.errors?.action?.[0] ?? failure.errors?.readiness?.[0] ?? failure.errors?.booking?.[0] ?? failure.message
        : 'This update could not be saved. Try again.');
    } finally {
      inFlight.current = false;
    }
  });
  const act = (action: DriverWorkflowInput['action']) => {
    if (inFlight.current || isSubmitting) return;
    const confirmation = {
      on_way: { title: 'On your way to pickup?', message: 'Confirm you are leaving for the pickup location. The customer will be notified.', label: 'On my way' },
      arrived: { title: 'Arrived at pickup?', message: 'Confirm you have arrived at the pickup location. The customer will be notified.', label: 'Arrived at pickup' },
      start_rental: { title: 'Start rental?', message: 'Confirm the vehicle is parked and the phone is still secured in its calibrated position. GPS sharing and supported motion monitoring will start using your consent settings.', label: 'Start rental' },
    }[action];
    Alert.alert(confirmation.title, confirmation.message, [
      { text: 'Cancel', style: 'cancel' },
      { text: confirmation.label, onPress: () => { setValue('action', action); void submit(); } },
    ]);
  };
  return <View className="gap-2">
    <View className="flex-row flex-wrap gap-2">
      {workflow.setupComplete && workflow.status === 'assigned' ? <ActionButton className="min-w-0 flex-1" density="compact" variant="primary" label="On my way to pickup" disabled={isSubmitting || !workflow.canReportOnWay} onPress={() => act('on_way')} /> : null}
      {workflow.setupComplete && workflow.status === 'on_way' ? <ActionButton className="min-w-0 flex-1" density="compact" variant="primary" label="Arrived at pickup" disabled={isSubmitting || !workflow.canReportArrival} onPress={() => act('arrived')} /> : null}
      {!workflow.setupComplete ? <ActionButton className="min-w-0 flex-1" density="compact" label="Begin setup" disabled={isSubmitting || !workflow.canBeginSetup} onPress={() => router.push(`/driver-telematics/${encodeURIComponent(bookingCode)}` as Href)} /> : null}
      {workflow.setupComplete && workflow.status === 'arrived' ? <ActionButton className="min-w-0 flex-1" density="compact" variant="primary" label={isSubmitting ? 'Starting…' : 'Start rental'} disabled={isSubmitting || !workflow.canStartRental} onPress={() => act('start_rental')} /> : null}
    </View>
    {workflow.releaseBlocker ? <Text className="font-sans text-caption text-secondary-foreground">{workflow.releaseBlocker}</Text> : null}
    {error ? <Text accessibilityRole="alert" className="font-sans text-caption text-destructive">{error}</Text> : null}
  </View>;
}
