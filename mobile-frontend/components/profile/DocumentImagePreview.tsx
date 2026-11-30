import { Eye, X } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/bookings';
import { themeColors } from '@/constants/theme';

export function DocumentImagePreview({ uri, label }: { uri: string; label: string }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const failed = failedUri === uri;
  const [attempt, setAttempt] = useState(0);
  const source = { uri, ...(/^https?:\/\//i.test(uri) ? { headers: { 'ngrok-skip-browser-warning': 'true' } } : {}) };
  const retry = () => { setFailedUri(null); setAttempt(value => value + 1); };
  return (
    <View className="overflow-hidden rounded-card border border-border bg-surface">
      <Pressable accessibilityRole="button" accessibilityLabel={`View ${label.toLowerCase()} image`} disabled={!uri || failed} onPress={() => setOpen(true)}>
        <View className="flex-row items-center justify-between px-card py-2"><Text className="font-sans text-caption font-medium text-foreground">{label}</Text><Eye size={17} color={themeColors.primary} /></View>
        {uri && !failed ? <Image key={`${uri}-${attempt}`} accessibilityLabel={label} source={source} onError={() => setFailedUri(uri)} resizeMode="contain" className="h-[170px] w-full bg-muted" />
          : <View className="min-h-[104px] items-center justify-center p-card"><Text className="font-sans text-caption text-secondary-foreground">{uri ? 'Image unavailable' : 'No image'}</Text></View>}
      </Pressable>
      {failed ? <View className="p-card"><ActionButton label="Retry" onPress={retry} /></View> : null}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View className="flex-1 bg-foreground/45 px-screen" style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
          <View className="flex-1 overflow-hidden rounded-card border border-border bg-surface">
            <View className="flex-row items-center gap-2 border-b border-border px-card py-2"><Text accessibilityRole="header" className="font-sans flex-1 text-body font-semibold text-foreground">{label}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close image" onPress={() => setOpen(false)} className="h-11 w-11 items-center justify-center"><X size={20} color={themeColors.foreground} /></Pressable></View>
            {!failed ? <Image key={`${uri}-${attempt}`} accessibilityLabel={label} source={source} onError={() => setFailedUri(uri)} resizeMode="contain" className="w-full flex-1 bg-background" /> : <View className="flex-1 justify-center gap-3 p-card"><Text className="font-sans text-center text-body text-foreground">Image unavailable</Text><ActionButton label="Retry" onPress={retry} /></View>}
          </View>
        </View>
      </Modal>
    </View>
  );
}
