import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { isLocationForeground } from '@/lib/telematics/location-monitoring';

import { getLocationMonitoring, type LocationMonitoringSnapshot } from '@/services/api/location-monitoring.service';
import { locationMonitoring } from '@/services/telematics/location-monitoring';

export function useLocationMonitoringLifecycle(userId: number | null) {
  useEffect(() => {
    locationMonitoring.reset();
    const subscription = AppState.addEventListener('change', (state) => {
      void locationMonitoring.onAppStateChange(isLocationForeground(state, Platform.OS));
    });
    return () => { subscription.remove(); locationMonitoring.reset(); };
  }, [userId]);
}

export function useRentalLocationMonitoring(bookingCode: string) {
  const sharing = useSyncExternalStore(locationMonitoring.subscribe, locationMonitoring.getSnapshot, locationMonitoring.getSnapshot);
  const [snapshot, setSnapshot] = useState<LocationMonitoringSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<{
    bookingCode: string;
    controller: AbortController;
    result: Promise<LocationMonitoringSnapshot | null>;
  } | null>(null);
  const focused = useRef(false);
  const refresh = useCallback(() => {
    // Handover refresh and the release Start check can run on the same mount.
    // Share that read instead of aborting the check that owns the start request.
    if (request.current?.bookingCode === bookingCode && !request.current.controller.signal.aborted) return request.current.result;
    request.current?.controller.abort();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    setLoading(true);
    setError(null);
    const result = (async () => {
      try {
        const current = await getLocationMonitoring(bookingCode, controller.signal);
        if (request.current?.controller !== controller || !focused.current || controller.signal.aborted) return null;
        setSnapshot(current);
        if (current.canMonitor) locationMonitoring.connectionRestored(bookingCode);
        return current;
      } catch {
        if (request.current?.controller === controller && focused.current) {
          setSnapshot(null);
          setError('Monitoring could not be checked. Check your connection and try again.');
        }
        return null;
      } finally {
        clearTimeout(timeout);
        if (request.current?.controller === controller) {
          request.current = null;
          if (focused.current) setLoading(false);
        }
      }
    })();
    request.current = { bookingCode, controller, result };
    return result;
  }, [bookingCode]);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    void refresh();
    return () => { focused.current = false; request.current?.controller.abort(); };
  }, [refresh]));

  return { snapshot, loading, error, refresh, sharing: sharing.bookingCode === bookingCode ? sharing : null,
    start: locationMonitoring.start.bind(locationMonitoring),
    stop: (scope: 'all' | 'gps' = 'all') => locationMonitoring.getSnapshot().bookingCode === bookingCode ? locationMonitoring.stop(undefined, undefined, undefined, undefined, scope) : Promise.resolve() };
}
