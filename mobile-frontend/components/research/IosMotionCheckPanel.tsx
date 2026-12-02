import { useFocusEffect } from 'expo-router';
import { Activity, Info } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton, InfoRow, SectionCard } from '@/components/bookings';
import { KeyboardFormScrollView } from '@/components/common/KeyboardFormScrollView';
import { floatingTabBarContentPadding } from '@/constants/layout';
import type { IosMotionCheck } from '@/modules/rc-recorder/ios-motion-check';
import { clearIosMotionCheck, iosMotionCheckAvailable, IosMotionCheckIssue, readIosMotionCheck, startIosMotionCheck, stopIosMotionCheck } from '@/services/telematics/ios-motion-check';

export function IosMotionCheckPanel({ active, onRunningChange }: { active: boolean; onRunningChange: (running: boolean) => void }) {
  const insets = useSafeAreaInsets();
  const [result, setResult] = useState<IosMotionCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const operation = useRef(0);
  const focused = useRef(false);
  const starting = useRef(false);
  const change = useRef(onRunningChange);
  change.current = onRunningChange;
  const publish = useCallback((value: IosMotionCheck | null) => {
    setResult(value);
    change.current(Boolean(value?.running));
  }, []);

  useFocusEffect(useCallback(() => {
    focused.current = active;
    const current = ++generation.current;
    setBusy(false);
    setResult(null);
    setError(null);
    let reading = false;
    const refresh = async () => {
      if (!active || reading || starting.current || AppState.currentState !== 'active') return;
      reading = true;
      const request = operation.current;
      try {
        const value = await readIosMotionCheck();
        if (generation.current === current && operation.current === request) publish(value);
      } catch {
        if (generation.current === current) setError('Motion check status is unavailable. Stop the check and try again.');
      } finally { reading = false; }
    };
    const timer = setInterval(() => void refresh(), 1000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => {
      focused.current = false;
      generation.current++;
      operation.current++;
      starting.current = false;
      change.current(false);
      clearInterval(timer);
      subscription.remove();
      void clearIosMotionCheck().catch(() => {});
    };
  }, [active, publish]));

  const start = async (includeGps = false, durationSeconds: 60 | 600 = 60) => {
    if (!active || !focused.current || starting.current) return;
    const current = ++operation.current;
    starting.current = true;
    setBusy(true);
    setError(null);
    try {
      const value = await startIosMotionCheck(() => focused.current && operation.current === current, includeGps, durationSeconds);
      if (focused.current && operation.current === current) publish(value);
    } catch (failure) {
      if (focused.current && operation.current === current) setError(failure instanceof IosMotionCheckIssue
        ? failure.message : 'The motion check could not start. Check device access and try again.');
    } finally {
      if (operation.current === current) { starting.current = false; setBusy(false); }
    }
  };
  const stop = async () => {
    const current = ++operation.current;
    starting.current = false;
    setBusy(true);
    setError(null);
    try {
      const value = await stopIosMotionCheck();
      if (focused.current && operation.current === current) publish(value);
    } catch {
      if (focused.current && operation.current === current) setError('The check could not be stopped. Close JamJade to stop readings.');
    } finally { if (operation.current === current) setBusy(false); }
  };

  return <KeyboardFormScrollView contentContainerClassName="w-full max-w-[640px] self-center gap-4 px-screen pt-3" contentContainerStyle={{ paddingBottom: floatingTabBarContentPadding + insets.bottom }}>
    <View className="gap-2">
      <Text accessibilityRole="header" className="font-sans text-title font-semibold text-foreground">iOS motion check</Text>
      <Text className="font-sans text-body text-secondary-foreground">Experimental sensor timing check. iOS research recording and calibration are still being developed.</Text>
    </View>
    <SectionCard title="Before starting" icon={Info}>
      <Text className="font-sans text-body leading-6 text-foreground">Choose a 60-second check or a 10-minute GPS + motion check. Both read acceleration, rotation and processed motion. Motion only uses no GPS. GPS + motion also checks location delivery on this phone and requires Always location access; iOS shows a location indicator. No coordinates or raw motion are saved or uploaded. Leaving this screen clears the timing and count summaries.</Text>
      <Text className="font-sans mt-3 text-body leading-6 text-secondary-foreground">Keep the phone safely stationary. For 60 seconds: leave it open for 10 seconds, lock it for 40 seconds, then unlock and let it finish. For 10 minutes: leave it open for 1 minute, lock it for 7 minutes, use another app for 1 minute, then return for the final minute. You can stop at any time; iOS may interrupt delivery.</Text>
    </SectionCard>
    {!iosMotionCheckAvailable ? <Text accessibilityRole="alert" className="font-sans text-body text-secondary-foreground">Install the updated iOS app to run this check.</Text> : null}
    <View className="gap-3">
      <ActionButton label={busy ? 'Preparing…' : result?.running ? 'Check running' : 'Agree and start 60-second check'} variant="primary" disabled={!active || !iosMotionCheckAvailable || busy || result?.running} onPress={() => void start(false)} />
      <ActionButton label="Agree and check GPS + motion" disabled={!active || !iosMotionCheckAvailable || busy || result?.running} onPress={() => void start(true)} />
      <ActionButton label="Agree and start 10-minute GPS + motion check" disabled={!active || !iosMotionCheckAvailable || busy || result?.running} onPress={() => void start(true, 600)} />
      {result?.running || busy ? <ActionButton label="Stop check" onPress={() => void stop()} /> : null}
      {error ? <Text accessibilityRole="alert" className="font-sans text-body text-destructive">{error}</Text> : null}
    </View>
    {result && result.reason !== 'not_started' ? <SectionCard title="Check result" icon={Activity}>
      <InfoRow label="Status" value={result.reason === 'running' ? 'Running' : result.reason === 'completed' ? 'Completed' : result.reason === 'sensor_error' ? 'Sensor error' : result.reason === 'location_error' ? 'Location error' : 'Stopped'} />
      <InfoRow label="Check mode" value={result.gps.enabled ? 'GPS + motion' : 'Motion only'} />
      <InfoRow label="Elapsed" value={`${Math.round(result.elapsed_ms / 1000)} seconds`} />
      <InfoRow label="Duration" value={result.duration_ms === 600000 ? '10 minutes' : '60 seconds'} />
      <Text className="font-sans mt-2 text-caption leading-5 text-secondary-foreground">These counts measure delivery to the app. They do not verify calibration or driving accuracy.</Text>
      {result.gps.enabled ? <View className="mt-3 border-t border-border pt-3">
        <Text className="font-sans text-body font-semibold text-foreground">GPS</Text>
        <InfoRow label="Fixes" value={String(result.gps.fix_count)} />
        <InfoRow label="Background fixes" value={String(result.gps.background_fix_count)} />
        <InfoRow label="Longest gap" value={`${Math.round(result.gps.max_gap_ms)} ms`} />
        {result.gps.last_accuracy_m !== null ? <InfoRow label="Latest accuracy" value={`±${Math.round(result.gps.last_accuracy_m)} m`} /> : null}
      </View> : null}
      {(['accelerometer', 'gyroscope', 'device_motion'] as const).map(channel => {
        const value = result.channels[channel];
        if (!value) return null;
        return <View key={channel} className="mt-3 border-t border-border pt-3">
          <Text className="font-sans text-body font-semibold text-foreground">{channel === 'device_motion' ? 'Processed motion' : channel === 'accelerometer' ? 'Accelerometer' : 'Gyroscope'}</Text>
          <InfoRow label="Samples" value={String(value.count)} />
          <InfoRow label="Background callbacks" value={String(value.background_count)} />
          <InfoRow label="Longest gap" value={`${Math.round(value.max_gap_ms)} ms`} />
          <InfoRow label="Gaps over 250 ms" value={String(value.gaps)} />
        </View>;
      })}
    </SectionCard> : null}
  </KeyboardFormScrollView>;
}
