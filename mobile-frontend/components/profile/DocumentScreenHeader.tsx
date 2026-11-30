import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { themeColors } from '@/constants/theme';

export function DocumentScreenHeader({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  return <View className="min-h-12 flex-row items-center gap-3 border-b border-border pb-3">
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} className="h-11 w-11 items-center justify-center"><ArrowLeft size={21} color={themeColors.foreground} strokeWidth={2} /></Pressable>
    <Text accessibilityRole="header" className="font-sans min-w-0 flex-1 text-[19px] font-semibold text-foreground">{title}</Text>
    {children}
  </View>;
}
