import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';

type ConfirmationAttempt = { phase: 'prompt' | 'submitting' };

export function useCashPaymentConfirmation() {
  const mounted = useRef(true);
  const current = useRef<ConfirmationAttempt | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; current.current = null; };
  }, []);

  return (kind: 'booking' | 'balance', submit: () => void | Promise<void>) => {
    if (!mounted.current || current.current) return;
    const attempt: ConfirmationAttempt = { phase: 'prompt' };
    current.current = attempt;
    const cancel = () => {
      if (current.current === attempt && attempt.phase === 'prompt') current.current = null;
    };
    Alert.alert('Pay with cash?', kind === 'booking'
      ? 'Your booking will stay pending until staff manually confirms receipt of your cash payment.'
      : 'Your cash payment will stay pending until staff manually confirms receipt. Your balance will update after verification.', [
      { text: 'Cancel', style: 'cancel', onPress: cancel },
      { text: kind === 'booking' ? 'Submit booking' : 'Continue with cash', onPress: async () => {
        if (!mounted.current || current.current !== attempt || attempt.phase !== 'prompt') return;
        attempt.phase = 'submitting';
        try { await submit(); }
        finally { if (current.current === attempt) current.current = null; }
      } },
    ], { cancelable: true, onDismiss: cancel });
  };
}
