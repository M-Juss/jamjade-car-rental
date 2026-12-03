import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';

// Sampling target matches the current setup default. Laravel remains the
// authority: an available poorer fix is submitted honestly when the wait ends.
const setupGpsTargetMeters = 50;
const setupGpsWaitMs = 30_000;
const cancelledGpsCheck = () => new Error('GPS check paused. Return to setup and try again.');

function freshIosFix(isCurrent: () => boolean): Promise<Location.LocationObject> {
  return new Promise((resolve, reject) => {
    let finished = false;
    let best: Location.LocationObject | undefined;
    let bestAccuracy = Infinity;
    let subscription: Location.LocationSubscription | undefined;
    let appSubscription: ReturnType<typeof AppState.addEventListener> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let cancellation: ReturnType<typeof setInterval> | undefined;
    const current = () => isCurrent() && AppState.currentState === 'active';
    const finish = (error?: Error) => {
      if (finished) return;
      finished = true;
      clearTimeout(deadline); clearInterval(cancellation);
      subscription?.remove(); appSubscription?.remove();
      if (error) reject(error);
      else if (best) resolve(best);
      else reject(new Error('A fresh GPS reading was not available. Check location access and try again in a clearer area.'));
    };
    if (!current()) { finish(cancelledGpsCheck()); return; }
    appSubscription = AppState.addEventListener('change', state => {
      if (state !== 'active') finish(cancelledGpsCheck());
    });
    cancellation = setInterval(() => { if (!current()) finish(cancelledGpsCheck()); }, 200);
    deadline = setTimeout(() => finish(current() ? undefined : cancelledGpsCheck()), setupGpsWaitMs);
    void Location.watchPositionAsync({ accuracy: Location.Accuracy.Highest, distanceInterval: 0 }, fix => {
      if (finished) return;
      if (!current()) { finish(cancelledGpsCheck()); return; }
      const { latitude, longitude, accuracy } = fix.coords;
      const age = Date.now() - fix.timestamp;
      if (accuracy === null || ![latitude, longitude, accuracy, fix.timestamp].every(Number.isFinite)
        || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0 || accuracy > 10000 || age < -5000 || age > 5000) return;
      if (!best || accuracy < bestAccuracy || (accuracy === bestAccuracy && fix.timestamp > best.timestamp)) {
        best = fix; bestAccuracy = accuracy;
      }
      if (accuracy <= setupGpsTargetMeters) finish();
    }, () => finish(new Error('GPS readings were interrupted. Check location access and try again.')))
      .then(value => {
        if (finished) value.remove();
        else { subscription = value; if (!current()) finish(cancelledGpsCheck()); }
      }).catch(() => finish(new Error('GPS readings could not start. Check location access and try again.')));
  });
}

function permissionState(permission: { granted: boolean; status: string }) {
  return permission.granted ? 'granted' : permission.status === 'denied' ? 'denied' : 'unavailable';
}

export async function requestForegroundLocation() {
  const permission = await Location.requestForegroundPermissionsAsync();

  return {
    permissionState: permissionState(permission),
    canAskAgain: permission.canAskAgain,
    platform: Platform.OS,
    checkedAt: new Date().toISOString(),
  } as const;
}

export async function getFreshLocationFix(isCurrent: () => boolean = () => true) {
  if (!isCurrent()) throw cancelledGpsCheck();
  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!isCurrent()) throw cancelledGpsCheck();
  if (!servicesEnabled) {
    throw new Error('Location services are disabled. Enable location services and try again.');
  }
  const permission = await Location.getForegroundPermissionsAsync();
  if (!isCurrent()) throw cancelledGpsCheck();
  if (!permission.granted) {
    throw new Error('Foreground location permission is required before getting a GPS fix.');
  }
  const fix = Platform.OS === 'ios' ? await freshIosFix(isCurrent)
    : await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  if (!isCurrent()) throw cancelledGpsCheck();
  if (fix.coords.accuracy === null) {
    throw new Error('The device did not provide GPS accuracy. Move to a clearer area and try again.');
  }

  return {
    latitude: fix.coords.latitude,
    longitude: fix.coords.longitude,
    accuracy: fix.coords.accuracy,
    speed: fix.coords.speed !== null && fix.coords.speed >= 0 ? fix.coords.speed : null,
    heading: fix.coords.heading !== null && fix.coords.heading >= 0 ? fix.coords.heading : null,
    capturedAt: new Date(fix.timestamp).toISOString(),
    locationServicesEnabled: servicesEnabled,
    platform: Platform.OS,
  };
}
