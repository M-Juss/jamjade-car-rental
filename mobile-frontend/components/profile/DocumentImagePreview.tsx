import { Eye, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/bookings';
import { themeColors } from '@/constants/theme';
import { fitDocumentPreview } from '@/lib/customer/document-preview';

export function DocumentImagePreview({ uri, label }: { uri: string; label: string }) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const failed = failedUri === uri;
  const [attempt, setAttempt] = useState(0);
  const [dimensions, setDimensions] = useState<{ uri: string; width: number; height: number } | null>(null);
  const [headerHeight, setHeaderHeight] = useState(64);
  const horizontalPadding = { left: Math.max(16, insets.left), right: Math.max(16, insets.right) };
  const maxWidth = Math.max(1, Math.min(900, window.width - horizontalPadding.left - horizontalPadding.right) - 2);
  const maxHeight = Math.max(1, window.height - insets.top - insets.bottom - 32 - headerHeight - 2);
  const preview = fitDocumentPreview(dimensions?.uri === uri ? dimensions : null, maxWidth, maxHeight);
  const frameWidth = Math.min(maxWidth + 2, Math.max(240, preview ? preview.width + 2 : 320));
  const source = { uri, ...(/^https?:\/\//i.test(uri) ? { headers: { 'ngrok-skip-browser-warning': 'true' } } : {}) };
  const retry = () => { setFailedUri(null); setAttempt(value => value + 1); };
  return (
    <View className="overflow-hidden rounded-card border border-border bg-surface">
      <Pressable accessibilityRole="button" accessibilityLabel={`View ${label.toLowerCase()} image`} disabled={!uri || failed} onPress={() => setOpen(true)}>
        <View className="flex-row items-center justify-between px-card py-2"><Text className="font-sans text-caption font-medium text-foreground">{label}</Text><Eye size={17} color={themeColors.primary} /></View>
        {uri && !failed ? <Image key={`${uri}-${attempt}`} accessibilityLabel={label} source={source} onLoad={({ nativeEvent }) => {
          const { width, height } = nativeEvent.source;
          if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) setDimensions({ uri, width, height });
          else setFailedUri(uri);
        }} onError={() => setFailedUri(uri)} resizeMode="contain" className="h-[170px] w-full bg-muted" />
          : <View className="min-h-[104px] items-center justify-center p-card"><Text className="font-sans text-caption text-secondary-foreground">{uri ? 'Image unavailable' : 'No image'}</Text></View>}
      </Pressable>
      {failed ? <View className="p-card"><ActionButton label="Retry" onPress={retry} /></View> : null}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View className="flex-1 items-center justify-center bg-foreground/45" style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingLeft: horizontalPadding.left, paddingRight: horizontalPadding.right }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close image preview" onPress={() => setOpen(false)} className="absolute inset-0" />
          <View accessibilityViewIsModal className="overflow-hidden rounded-card border border-border bg-surface" style={{ width: frameWidth }}>
            <View onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)} className="flex-row items-center gap-2 border-b border-border px-card py-2"><Text accessibilityRole="header" className="font-sans flex-1 text-body font-semibold text-foreground">{label}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close image" onPress={() => setOpen(false)} className="h-11 w-11 items-center justify-center"><X size={20} color={themeColors.foreground} /></Pressable></View>
            {failed ? <View className="justify-center gap-3 p-card"><Text className="font-sans text-center text-body text-foreground">Image unavailable</Text><ActionButton label="Retry" onPress={retry} /></View>
              : preview ? <Image key={`${uri}-${attempt}`} accessibilityLabel={label} source={source} onError={() => setFailedUri(uri)} resizeMode="contain" style={{ width: preview.width, height: preview.height, alignSelf: 'center' }} />
                : <View className="items-center justify-center" style={{ height: Math.min(140, maxHeight) }}><ActivityIndicator accessibilityLabel="Loading image" color={themeColors.primary} /></View>}
          </View>
        </View>
      </Modal>
    </View>
  );
}
