import { useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton } from '@/components/bookings';
import { cancelCashPayment } from '@/services/api/payment.service';
import { getPaymentErrorMessage } from '@/lib/payments/payment-error';
import { formatPaymentAmount } from '@/lib/payments/settlement-summary';
import type { CashPayment } from '@/types/booking';

export function CashPaymentStatus({ payment, onUpdated }: { payment: CashPayment; onUpdated: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const act = async (cancel: boolean) => {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      if (cancel) await cancelCashPayment(payment.id);
      await onUpdated();
    } catch (error) { setMessage(getPaymentErrorMessage(error, 'The cash request could not be updated.')); }
    finally { setBusy(false); }
  };
  return <View className="mt-4 gap-3 rounded-field border border-border bg-surface p-3">
    <Text className="font-sans text-body font-semibold text-foreground">Awaiting cash payment</Text>
    <Text className="font-sans text-body font-semibold text-foreground">{formatPaymentAmount(payment.amount)}</Text>
    <Text className="font-sans text-caption text-secondary-foreground">Payment is recorded after staff receives the cash.</Text>
    {message ? <Text accessibilityRole="alert" className="font-sans text-caption text-destructive">{message}</Text> : null}
    <ActionButton label="Check payment" disabled={busy} onPress={() => { void act(false); }} />
    <ActionButton label="Cancel cash request" disabled={busy} onPress={() => { void act(true); }} />
  </View>;
}
