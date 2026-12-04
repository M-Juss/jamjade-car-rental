import { Check } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { themeColors } from '@/constants/theme';

export type PaymentMethod = 'paypal' | 'cash';

export function PaymentMethodSelector({ value, onChange, disabled = false }: {
  value: PaymentMethod; onChange: (value: PaymentMethod) => void; disabled?: boolean;
}) {
  return <View accessibilityRole="radiogroup" accessibilityLabel="Payment method" className="mt-4 flex-row gap-3">
    {(['paypal', 'cash'] as const).map(method => <Pressable key={method} accessibilityRole="radio"
      accessibilityState={{ checked: value === method, disabled }} disabled={disabled} onPress={() => onChange(method)}
      className={`min-h-control flex-1 flex-row items-center justify-center gap-2 rounded-field border px-3 ${value === method ? 'border-primary bg-primary/10' : 'border-border bg-surface'} ${disabled ? 'opacity-60' : ''}`}>
      {value === method ? <Check accessible={false} size={17} color={themeColors.primary} /> : null}
      <Text className="font-sans text-button font-medium text-foreground">{method === 'cash' ? 'Cash' : 'PayPal'}</Text>
    </Pressable>)}
  </View>;
}
