import { Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/bookings';
import { locationConsentSchemaFor, type LocationConsentInput, type LocationMonitoringPolicy } from '@/validation/telematics/location-monitoring';
import { TelematicsDisclosureSection } from './TelematicsDisclosureSection';

export function DeviceSetupDisclosureDialog({ visible, resetsCalibration, monitoringPolicy, isDriver = false, offerMotion, onCancel, onContinue, onDismiss }: {
  visible: boolean;
  resetsCalibration: boolean;
  monitoringPolicy?: LocationMonitoringPolicy;
  isDriver?: boolean;
  offerMotion: boolean;
  onCancel: () => void;
  onContinue: (consent: LocationConsentInput | null, includeMotion: boolean) => void;
  onDismiss?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const agree = () => {
    if (!monitoringPolicy) return;
    const consent = locationConsentSchemaFor(monitoringPolicy.consentVersion).parse({
      consent: true, consent_version: monitoringPolicy.consentVersion, sharing_mode: 'foreground_background',
    });
    onContinue(consent, offerMotion);
  };

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent visible={visible} animationType="none" onRequestClose={onCancel} onDismiss={onDismiss}>
      <View className="flex-1 justify-center bg-foreground/35" style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingLeft: Math.max(20, insets.left), paddingRight: Math.max(20, insets.right) }}>
        <View accessibilityViewIsModal className="max-h-full w-full max-w-[560px] self-center rounded-card border border-border bg-surface">
          <View className="border-b border-border p-card">
            <Text accessibilityRole="header" className="font-sans text-section font-semibold text-foreground">Before device setup</Text>
          </View>
          <ScrollView className="shrink" contentContainerClassName="gap-4 p-card" showsVerticalScrollIndicator>
            <TelematicsDisclosureSection title="Prepare" items={[
              'Park the vehicle; mount the phone securely. Setup checks sensors, location and permissions; its single GPS reading is not saved.',
            ]} />
            <TelematicsDisclosureSection title="Monitoring" items={[
              `After rental start, JamJade attempts GPS${offerMotion ? ' and driving-event detection using acceleration and rotation' : ''}. Monitoring uses battery and can run with the screen locked.`,
              Platform.OS === 'ios'
                ? `iOS requires Always location access for background GPS${offerMotion ? ' and motion' : ''} and shows a location indicator.`
                : 'Android shows a notification and may request background location access.',
            ]} />
            <TelematicsDisclosureSection title="Data and controls" items={[
              `${isDriver ? 'Authorized staff and the booking customer' : 'Authorized staff'} see the latest location; cleared at vehicle receipt or within ${monitoringPolicy ? monitoringPolicy.retentionHours + 1 : 'the configured number of'} hours after its last update.`,
              ...(offerMotion ? ['JamJade staff review uploaded motion summaries and driving events.'] : []),
              'Keep Telematics open until monitoring starts. Pause anytime; resume manually after interruptions.',
              ...(offerMotion ? ['If the phone moves before release, cancel automatic monitoring and recalibrate.'] : []),
            ]} />
            {resetsCalibration ? <Text className="font-sans text-caption leading-5 text-warning">Rechecking setup resets calibration.</Text> : null}
            {!monitoringPolicy ? <Text accessibilityRole="alert" className="font-sans text-body text-secondary-foreground">Monitoring details unavailable. Try again.</Text> : null}
          </ScrollView>
          <View className="gap-3 border-t border-border p-card">
            <ActionButton label="Agree and continue" variant="primary" disabled={!visible || !monitoringPolicy} onPress={agree} />
            <ActionButton label="Not now" onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
