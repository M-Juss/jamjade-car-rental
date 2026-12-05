import { Text, View } from 'react-native';

export function TelematicsDisclosureSection({ title, items }: { title: string; items: string[] }) {
  return <View className="gap-2">
    <Text accessibilityRole="header" className="font-sans text-body font-semibold text-foreground">{title}</Text>
    {items.map((item) => <View key={item} className="flex-row items-start gap-2">
      <Text accessible={false} importantForAccessibility="no" className="font-sans text-body text-secondary-foreground">•</Text>
      <Text className="font-sans min-w-0 flex-1 text-body text-secondary-foreground">{item}</Text>
    </View>)}
  </View>;
}
