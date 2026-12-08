import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { clearDriverReleaseStart, getDriverReleaseStart, subscribeDriverReleaseStart, takeDriverReleaseStart } from '@/lib/telematics/driver-release-start';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FloatingTabBarSurface } from '@/components/navigation/FloatingTabBarSurface';
import { mobileLayout } from '@/constants/layout';
import type { useTelematicsMonitoring } from '@/hooks/telematics/useTelematicsMonitoring';
import type { LocationConsentInput } from '@/validation/telematics/location-monitoring';
import { LocationSharingDisclosureDialog } from './LocationSharingDisclosureDialog';

export function TelematicsMonitoringControls({ monitoring, released, ended = false, blocked, unread, offerMotion, operatorId, onActivity, onResumeCheck }: {
  monitoring: ReturnType<typeof useTelematicsMonitoring>; released: boolean; ended?: boolean; blocked: boolean;
  unread: number; onActivity: () => void;
  operatorId?: number;
  offerMotion: boolean;
  onResumeCheck: (onResume: () => void) => void;
}) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const releaseStart = useRef(false);
  const startAttempt = useRef(0);
  const releaseIntent = useSyncExternalStore(subscribeDriverReleaseStart, getDriverReleaseStart, getDriverReleaseStart);
  const pending = useRef<LocationConsentInput | null>(null);
  const startRef = useRef(monitoring.start);
  startRef.current = monitoring.start;
  const bookingCode = monitoring.snapshot?.bookingCode;
  const begin = useCallback(() => {
    const consent = pending.current;
    pending.current = null;
    const automatic = releaseStart.current;
    releaseStart.current = false;
    if (!consent || !bookingCode || AppState.currentState !== 'active') return;
    if (!offerMotion) { startRef.current(bookingCode, consent); return; }
    if (automatic) { startRef.current(bookingCode, consent, true); return; }
    Alert.alert('Start rental monitoring?',
      'Start GPS sharing and motion monitoring. Motion can continue with the screen locked. Start only if the phone is still in its calibrated position.'
        + (Platform.OS === 'ios' ? ' iOS requires Always location access to support background motion and shows a location indicator.' : ''),
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Start', onPress: () => startRef.current(bookingCode, consent, true) },
      ]);
  }, [bookingCode, offerMotion]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state !== 'active') { startAttempt.current += 1; clearDriverReleaseStart(); releaseStart.current = false; pending.current = null; setDisclosureOpen(false); } });
    return () => { subscription.remove(); pending.current = null; };
  }, []);
  useFocusEffect(useCallback(() => () => {
    startAttempt.current += 1;
    const intent = getDriverReleaseStart();
    if (intent?.userId === operatorId && intent?.bookingCode === bookingCode) clearDriverReleaseStart();
    releaseStart.current = false;
    pending.current = null;
    setDisclosureOpen(false);
  }, [operatorId, bookingCode]));
  const requestStart = async (automatic = false) => {
    const attempt = ++startAttempt.current;
    const isCurrent = () => startAttempt.current === attempt && AppState.currentState === 'active';
    const current = await monitoring.refresh();
    if (!isCurrent() || !current?.canMonitor || !bookingCode) return;
    const consent = await monitoring.getRememberedConsent(current.policy.consentVersion);
    if (!isCurrent()) return;
    releaseStart.current = automatic;
    const start = () => {
      if (AppState.currentState !== 'active') return;
      if (consent) { pending.current = consent; begin(); }
      else setDisclosureOpen(true);
    };
    const phase = monitoring.sharing?.phase;
    const resuming = current.tripStatus === 'paused' || current.tripStatus === 'started' || ['paused', 'offline', 'error'].includes(phase ?? '');
    if (!automatic && resuming && !monitoring.motionActive && AppState.currentState === 'active') {
      onResumeCheck(start);
      return;
    }
    start();
  };
  const requestStartRef = useRef(requestStart);
  requestStartRef.current = requestStart;
  useEffect(() => {
    if (!focused || !releaseIntent || !operatorId || !bookingCode || !released || ended || blocked
      || monitoring.loading || !monitoring.snapshot?.canMonitor || AppState.currentState !== 'active') return;
    if (!takeDriverReleaseStart(operatorId, bookingCode)) return;
    const attempt = startAttempt.current + 1;
    void requestStartRef.current(true).catch(() => {
      if (startAttempt.current !== attempt || AppState.currentState !== 'active') return;
      releaseStart.current = false;
      Alert.alert('Monitoring could not start', 'Use Start in Telematics to try again.');
    });
  }, [focused, releaseIntent, operatorId, bookingCode, released, ended, blocked, monitoring.loading, monitoring.snapshot?.canMonitor]);
  const confirmPause = () => Alert.alert(
    'Pause monitoring?',
    'GPS sharing and motion capture will stop until you resume monitoring.',
    [
      { text: 'Keep sharing', style: 'cancel' },
      { text: 'Pause', onPress: () => { startAttempt.current += 1; clearDriverReleaseStart(); monitoring.stop(); } },
    ],
  );
  const active = monitoring.active || monitoring.motionActive || monitoring.motionStarting;
  const allActive = monitoring.active && (!offerMotion || monitoring.motionActive);
  const resuming = active || monitoring.snapshot?.tripStatus === 'paused' || monitoring.snapshot?.tripStatus === 'started'
    || ['paused', 'offline', 'error'].includes(monitoring.sharing?.phase ?? '');
  const label = ended ? 'Ended' : !released ? monitoring.prepared ? 'Ready' : 'Await release' : resuming ? 'Resume' : 'Start';

  return <>
    <View pointerEvents="box-none" className="absolute left-0 right-0 items-center" style={{ bottom: insets.bottom + mobileLayout.floatingGap, paddingLeft: Math.max(mobileLayout.screenPadding, insets.left), paddingRight: Math.max(mobileLayout.screenPadding, insets.right) }}>
      <FloatingTabBarSurface items={[
        { key: 'pause', label: 'Pause', icon: 'pause', accessibilityLabel: 'Pause vehicle activity monitoring', onPress: confirmPause, disabled: !active },
        { key: 'monitoring', label, icon: active ? 'steering' : 'play', featured: true, featuredActive: active,
          disabled: ended || allActive || monitoring.motionStarting || !released || blocked || monitoring.loading || !monitoring.snapshot?.canMonitor,
          accessibilityLabel: !released ? 'Start is available after rental release' : label,
          onPress: () => void requestStart() },
        { key: 'activity', label: 'Activity', icon: 'bell-outline', badgeCount: unread, onPress: onActivity, disabled: blocked },
      ]} />
    </View>
    {monitoring.snapshot ? <LocationSharingDisclosureDialog visible={disclosureOpen} policy={monitoring.snapshot.policy}
      onDismiss={begin}
      onCancel={() => { releaseStart.current = false; pending.current = null; setDisclosureOpen(false); }}
      onAgree={(consent) => {
        pending.current = consent;
        void monitoring.rememberConsent(consent).then(() => {
          if (pending.current !== consent || AppState.currentState !== 'active') return;
          setDisclosureOpen(false);
          if (Platform.OS !== 'ios') setTimeout(begin, 0);
        }).catch(() => {
          if (pending.current !== consent) return;
          pending.current = null;
          Alert.alert('Agreement could not be saved', 'Try again before starting location sharing.');
        });
      }} /> : null}
  </>;
}
