import { MapPin, Pause, Play } from 'lucide-react-native';
import { Alert, Linking, Platform, Text, View } from 'react-native';

import { ActionButton, SectionCard } from '@/components/bookings';
import type { useTelematicsMonitoring } from '@/hooks/telematics/useTelematicsMonitoring';
import type { useTelematicsMonitoringActions } from '@/hooks/telematics/useTelematicsMonitoringActions';

export function TelematicsGpsMonitoring({ monitoring, actions, disabled, ended, showMotionNotice, notice }: {
  monitoring: ReturnType<typeof useTelematicsMonitoring>; actions: ReturnType<typeof useTelematicsMonitoringActions>;
  disabled: boolean; ended: boolean; showMotionNotice: boolean; notice?: string | null;
}) {
  const phase = monitoring.sharing?.phase ?? 'idle';
  const state = ended ? 'Ended' : phase === 'sharing' ? 'Active' : phase === 'starting' ? 'Starting'
    : phase === 'waiting' ? 'Waiting for GPS' : phase === 'reconnecting' ? 'Reconnecting'
      : phase === 'error' || phase === 'offline' ? 'Interrupted' : 'Paused';
  return <SectionCard title="GPS sharing" icon={MapPin} density="compact" headerEnd={
    <Text accessibilityLiveRegion="polite" className="font-sans shrink text-caption font-medium text-foreground">{state}</Text>
  }>
    {monitoring.active && monitoring.sharing?.accuracy != null ? <Text className="font-sans mb-2 text-caption text-secondary-foreground">Accuracy ±{Math.round(monitoring.sharing.accuracy)} m</Text> : null}
    {showMotionNotice && Platform.OS === 'ios' ? <Text className="font-sans mb-3 text-caption text-secondary-foreground">iOS may keep its location indicator on for background motion.</Text> : null}
    {notice ? <Text accessibilityLiveRegion="polite" className="font-sans mb-3 text-caption text-secondary-foreground">{notice}</Text> : null}
    {monitoring.sharing?.needsSettings ? <View className="mb-2"><ActionButton density="compact" label="Open device settings" onPress={() => void Linking.openSettings().catch(() => Alert.alert('Settings unavailable', 'Open device Settings to allow location access.'))} /></View> : null}
    {!ended ? <View><ActionButton density="compact" label={monitoring.active ? 'Pause GPS' : 'Resume GPS'} icon={monitoring.active ? Pause : Play}
      disabled={!monitoring.active && (disabled || monitoring.loading || !monitoring.snapshot?.canMonitor)}
      onPress={() => monitoring.active ? actions.pause('gps') : void actions.requestStart('gps')} /></View> : null}
  </SectionCard>;
}
