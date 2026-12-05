import { Info, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/bookings';
import { themeColors } from '@/constants/theme';
import { TelematicsDisclosureSection } from './TelematicsDisclosureSection';

export function CalibrationDisclosureDialog({ visible, disabled, rcDemo, onCancel, onAgree }: {
  visible: boolean;
  disabled: boolean;
  rcDemo: boolean;
  onCancel: () => void;
  onAgree: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent visible={visible} animationType="none" onRequestClose={onCancel}>
      <View className="flex-1 justify-center bg-foreground/35" style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingLeft: Math.max(20, insets.left), paddingRight: Math.max(20, insets.right) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close calibration disclosure" onPress={onCancel} className="absolute inset-0" />
        <View accessibilityViewIsModal className="max-h-full w-full max-w-[560px] self-center rounded-card border border-border bg-surface">
          <View className="flex-row items-center gap-2 border-b border-border p-card">
            <Info size={21} color={themeColors.primary} accessible={false} />
            <Text accessibilityRole="header" className="font-sans min-w-0 flex-1 text-section font-semibold text-foreground">Before calibration</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close disclosure" onPress={onCancel} className="h-11 w-11 items-center justify-center rounded-field bg-background">
              <X size={20} color={themeColors.foreground} />
            </Pressable>
          </View>
          <ScrollView className="shrink" contentContainerClassName="gap-4 p-card" showsVerticalScrollIndicator>
            {rcDemo ? <Text className="font-sans text-body leading-6 text-foreground">RC prototype tests do not validate full-size rental vehicles.</Text> : null}
            <TelematicsDisclosureSection title="Captures" items={[
              rcDemo
                ? 'Stationary: six seconds, RC car powered on and stopped, to measure background vibration.'
                : 'Stationary: six seconds, parked and idling, to measure background vibration.',
              'Forward: move gently with this screen open until valid movement is detected, or cancel.',
            ]} />
            <TelematicsDisclosureSection title="Safety" items={[
              'Park before each capture, with staff supervising in a controlled area. Follow staff directions when moving.',
              'Keep the phone securely mounted and untouched; repeat if unstable.',
            ]} />
            <TelematicsDisclosureSection title="Recording and consent" items={[
              'Only Start recording activates accelerometer/gyroscope capture; only summaries are saved. Stop anytime; leaving the screen or app stops recording.',
              'Agree and continue: I consent to these rental recordings. Each recording start confirms staff supervision, a parked vehicle and secure mount.',
            ]} />
          </ScrollView>
          <View className="gap-3 border-t border-border p-card">
            <ActionButton label="Agree and continue" variant="primary" disabled={disabled} onPress={onAgree} />
            <ActionButton label="Not now" onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
