import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, Platform } from 'react-native';

import { clearDriverReleaseStart, getDriverReleaseStart, subscribeDriverReleaseStart, takeDriverReleaseStart } from '@/lib/telematics/driver-release-start';
import type { LocationConsentInput } from '@/validation/telematics/location-monitoring';
import type { useTelematicsMonitoring } from './useTelematicsMonitoring';

export type MonitoringStream = 'all' | 'gps' | 'motion';

export function useTelematicsMonitoringActions({ monitoring, released, ended = false, blocked, offerMotion, operatorId, onResumeCheck }: {
  monitoring: ReturnType<typeof useTelematicsMonitoring>; released: boolean; ended?: boolean; blocked: boolean;
  offerMotion: boolean; operatorId?: number; onResumeCheck: (onResume: () => void) => void;
}) {
  const focused = useIsFocused();
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const attempt = useRef(0);
  const pending = useRef<{ stream: MonitoringStream; automatic: boolean; consent: LocationConsentInput | null; attempt: number } | null>(null);
  const releaseIntent = useSyncExternalStore(subscribeDriverReleaseStart, getDriverReleaseStart, getDriverReleaseStart);
  const latest = useRef({ monitoring, released, ended, focused, offerMotion });
  latest.current = { monitoring, released, ended, focused, offerMotion };
  const bookingCode = monitoring.snapshot?.bookingCode;
  const cancel = useCallback(() => {
    attempt.current += 1;
    pending.current = null;
    setDisclosureOpen(false);
  }, []);
  const isCurrent = (id: number) => attempt.current === id && latest.current.focused && latest.current.released
    && !latest.current.ended && latest.current.monitoring.snapshot?.canMonitor && AppState.currentState === 'active';
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') { clearDriverReleaseStart(); cancel(); } });
    return () => subscription.remove();
  }, [cancel]);
  useFocusEffect(useCallback(() => () => {
    const release = getDriverReleaseStart();
    if (release?.userId === operatorId && release?.bookingCode === bookingCode) clearDriverReleaseStart();
    cancel();
  }, [bookingCode, operatorId, cancel]));
  const begin = () => {
    const request = pending.current;
    pending.current = null;
    if (!request || !bookingCode || !isCurrent(request.attempt)) return;
    const motion = request.stream !== 'gps' && latest.current.offerMotion;
    const gps = request.stream !== 'motion';
    const start = () => {
      if (isCurrent(request.attempt)) latest.current.monitoring.start(bookingCode, request.consent, motion, gps);
    };
    if (!motion || request.automatic) { start(); return; }
    Alert.alert(request.stream === 'motion' ? 'Resume motion readings?' : 'Start rental monitoring?',
      (request.stream === 'motion' ? 'Start motion readings. ' : 'Start GPS sharing and motion readings. ')
        + 'Start only while parked with the phone still in its calibrated position.'
        + (Platform.OS === 'ios' ? ' iOS requires Always location access for background motion and may show its location indicator while GPS sharing is paused.' : ''),
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Start', onPress: start }]);
  };
  const requestStart = async (stream: MonitoringStream = 'all', automatic = false) => {
    if (!released || ended || blocked || !focused || (stream !== 'gps' && monitoring.motionStopping) || (stream !== 'gps' && monitoring.motionStarting)) return;
    const id = ++attempt.current;
    pending.current = null;
    setDisclosureOpen(false);
    try {
      const current = await monitoring.refresh();
      if (!isCurrent(id) || !current?.canMonitor || !bookingCode) return;
      const consent = stream === 'motion' ? null : await monitoring.getRememberedConsent(current.policy.consentVersion);
      if (!isCurrent(id)) return;
      const start = () => {
        if (!isCurrent(id)) return;
        pending.current = { stream, automatic, consent, attempt: id };
        if (stream === 'motion' || consent) begin();
        else setDisclosureOpen(true);
      };
      const phase = monitoring.sharing?.phase;
      const resuming = current.tripStatus === 'paused' || current.tripStatus === 'started' || ['paused', 'offline', 'error'].includes(phase ?? '');
      if (!automatic && stream !== 'gps' && offerMotion && resuming && !monitoring.motionActive) onResumeCheck(start);
      else start();
    } catch {
      if (isCurrent(id)) Alert.alert('Monitoring could not start', 'Try again while connected.');
    }
  };
  const requestStartRef = useRef(requestStart);
  requestStartRef.current = requestStart;
  useEffect(() => {
    if (!focused || !releaseIntent || !operatorId || !bookingCode || !released || ended || blocked
      || monitoring.loading || !monitoring.snapshot?.canMonitor || AppState.currentState !== 'active') return;
    if (takeDriverReleaseStart(operatorId, bookingCode)) void requestStartRef.current('all', true);
  }, [focused, releaseIntent, operatorId, bookingCode, released, ended, blocked, monitoring.loading, monitoring.snapshot?.canMonitor]);
  const pause = (stream: MonitoringStream = 'all') => {
    const title = stream === 'gps' ? 'Pause GPS sharing?' : stream === 'motion' ? 'Pause motion readings?' : 'Pause all monitoring?';
    const message = stream === 'gps'
      ? 'Location uploads will stop. Motion readings can continue.' + (Platform.OS === 'ios' ? ' iOS may keep its location indicator on for background motion.' : '')
      : stream === 'motion' ? 'Motion readings will stop. GPS sharing can continue.' : 'GPS sharing and motion readings will stop until you resume.';
    Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Pause', onPress: () => {
      clearDriverReleaseStart();
      cancel();
      if (stream === 'gps') void latest.current.monitoring.pauseGps();
      else if (stream === 'motion') void latest.current.monitoring.pauseMotion();
      else latest.current.monitoring.stop();
    } }]);
  };
  const agree = (consent: LocationConsentInput) => {
    const request = pending.current;
    if (!request) return;
    void monitoring.rememberConsent(consent).then(() => {
      if (pending.current !== request || !isCurrent(request.attempt)) return;
      pending.current = { ...request, consent };
      setDisclosureOpen(false);
      if (Platform.OS !== 'ios') setTimeout(begin, 0);
    }).catch(() => {
      if (pending.current !== request) return;
      cancel();
      Alert.alert('Agreement could not be saved', 'Try again before sharing location.');
    });
  };
  return { requestStart, pause, disclosureOpen, agree, cancel, begin };
}
