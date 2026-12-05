import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { z } from 'zod';
import android, { type RcRecorderNative } from './index';

type RentalNative = Pick<RcRecorderNative, 'beginRentalMotion' | 'readRentalMotion' | 'cancelRentalMotion'
  | 'rentalMonitoringPrepare' | 'rentalMonitoringStart' | 'rentalMonitoringStop' | 'rentalMonitoringLock'
  | 'rentalMonitoringStatus' | 'rentalMonitoringRecover' | 'rentalMonitoringDiscardStart' | 'rentalMonitoringDiscardCompleted'> & {
  modelRegistryVersion?(): number;
  capabilities?(): unknown;
};
const ios = Platform.OS === 'ios' ? requireOptionalNativeModule<RentalNative>('JamJadeIosMotionRuntime') : null;
const native: RentalNative | null = Platform.OS === 'ios' ? ios : android;
export const iosCanonicalMotionSource = 'ios_core_motion_canonical_v1' as const;
const capabilities = z.object({ version: z.literal(1), calibration_protocol: z.literal(5), sensor_source: z.literal(iosCanonicalMotionSource), feature_count: z.literal(35) });
export function assertRentalMotionBuild() {
  if (Platform.OS === 'ios' && (!native?.capabilities || !capabilities.safeParse(native.capabilities()).success)) {
    throw new Error('Install the updated iOS app to use calibration and motion monitoring.');
  }
}
export default native;
