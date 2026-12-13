import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FloatingTabBarSurface } from '@/components/navigation/FloatingTabBarSurface';
import { mobileLayout } from '@/constants/layout';
import type { useTelematicsMonitoring } from '@/hooks/telematics/useTelematicsMonitoring';
import type { useTelematicsMonitoringActions } from '@/hooks/telematics/useTelematicsMonitoringActions';

export function TelematicsMonitoringControls({ monitoring, actions, released, ended = false, blocked, unread, offerMotion, onActivity }: {
  monitoring: ReturnType<typeof useTelematicsMonitoring>; actions: ReturnType<typeof useTelematicsMonitoringActions>;
  released: boolean; ended?: boolean; blocked: boolean; unread: number; offerMotion: boolean; onActivity: () => void;
}) {
  const insets = useSafeAreaInsets();
  const active = monitoring.active || monitoring.motionActive || monitoring.motionStarting;
  const allActive = monitoring.active && (!offerMotion || monitoring.motionActive);
  const resuming = active || monitoring.snapshot?.tripStatus === 'paused' || monitoring.snapshot?.tripStatus === 'started'
    || ['paused', 'offline', 'error'].includes(monitoring.sharing?.phase ?? '');
  const label = ended ? 'Ended' : !released ? monitoring.prepared ? 'Ready' : 'Await release' : resuming ? 'Resume' : 'Start';
  return <View pointerEvents="box-none" className="absolute left-0 right-0 items-center" style={{ bottom: insets.bottom + mobileLayout.floatingGap, paddingLeft: Math.max(mobileLayout.screenPadding, insets.left), paddingRight: Math.max(mobileLayout.screenPadding, insets.right) }}>
    <FloatingTabBarSurface items={[
      { key: 'pause', label: 'Pause all', icon: 'pause', accessibilityLabel: 'Pause GPS sharing and motion readings', onPress: () => actions.pause(), disabled: !active || monitoring.motionStopping },
      { key: 'monitoring', label, icon: active ? 'steering' : 'play', featured: true, featuredActive: active,
        disabled: ended || allActive || monitoring.motionStarting || monitoring.motionStopping || !released || blocked || monitoring.loading || !monitoring.snapshot?.canMonitor,
        accessibilityLabel: !released ? 'Start is available after rental release' : label,
        onPress: () => void actions.requestStart() },
      { key: 'activity', label: 'Activity', icon: 'bell-outline', badgeCount: unread, onPress: onActivity, disabled: blocked },
    ]} />
  </View>;
}
