import { DeviceMotion } from 'expo-sensors';
import { AppState } from 'react-native';
import { prepareRentalBackgroundAccess } from './background-location-access';
import { foregroundAfterPermission } from './ios-motion-check';

export async function prepareIosRentalMotion(isCurrent: () => boolean) {
  if (!isCurrent() || AppState.currentState !== 'active') throw new Error('Monitoring start was cancelled.');
  const motion = await DeviceMotion.requestPermissionsAsync();
  if (!await foregroundAfterPermission(isCurrent)) throw new Error('Monitoring start was cancelled.');
  if (!motion.granted) throw new Error('Allow Motion & Fitness access in Settings before monitoring.');
  const access = await prepareRentalBackgroundAccess(() => isCurrent() && (AppState.currentState === 'active' || AppState.currentState === 'inactive'));
  if (!await foregroundAfterPermission(isCurrent) || !access) throw new Error('Monitoring start was cancelled.');
  if (access.status !== 'ready') throw new Error('Allow Always location access and enable location services for background motion monitoring.');
}
