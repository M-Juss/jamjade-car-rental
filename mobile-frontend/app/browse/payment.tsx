import { useCashPaymentConfirmation } from '@/hooks/use-cash-payment-confirmation';
import { PaymentMethodSelector, type PaymentMethod } from '@/components/payments/PaymentMethodSelector';
import { themeColors } from '@/constants/theme';
import { receiptSuccessRoute } from '@/lib/payments/receipt';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRootNavigationState, useRouter, type Href } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BookingStepper, ErrorState, SelectedVehicleSummary, browseIcons } from '@/components/browse';
import { AuthenticatedOnly } from '@/components/auth/AuthenticatedOnly';
import { FormToast, useFormToast } from '@/forms/shared/FormToast';
import { useVehicle } from '@/hooks/use-vehicles';
import { usePayPalBrowser } from '@/hooks/use-paypal-browser';
import { firstParam } from '@/lib/browse/booking-params';
import { getBookingFlow, resetBookingFlow } from '@/lib/browse/booking-flow';
import { canUseDownPayment } from '@/lib/browse/payment-options';
import { formatPeso } from '@/lib/browse/pricing';
import { TERMS_VERSION } from '@/lib/browse/rental-config';
import { getPaymentErrorMessage } from '@/lib/payments/payment-error';
import { createPayPalCallbackUrls } from '@/lib/payments/paypal-callbacks';
import {
  capturePayPalOrder,
  createPayPalOrder,
  createCashBookingPayment,
  type PayPalOrderResponse,
} from '@/services/api';

type PaymentSelection = 'down_payment' | 'full_payment';

function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

function PaymentChoiceCard({
  amount,
  disabled,
  description,
  isSelected,
  onPress,
  title,
}: {
  title: string;
  description: string;
  amount: string;
  disabled: boolean;
  isSelected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cx(
        'rounded-card border p-card',
        disabled && 'opacity-60',
        isSelected ? 'border-primary bg-muted' : 'border-border bg-surface',
      )}>
      <View className="flex-row items-start justify-between gap-4">
        <View className="min-w-0 flex-1">
          <Text className="font-sans text-[17px] font-semibold text-foreground">{title}</Text>
          <Text className="font-sans mt-2 text-[13px] font-normal leading-5 text-secondary-foreground">
            {description}
          </Text>
        </View>
        <View
          className={cx(
            'h-8 w-8 items-center justify-center rounded-full border',
            isSelected ? 'border-primary bg-primary' : 'border-[#C8D4E8] bg-surface',
          )}>
          {isSelected && <browseIcons.Check size={17} color={themeColors.surface} strokeWidth={3} />}
        </View>
      </View>
      <Text className="font-sans mt-4 text-[24px] font-semibold text-primary">{amount}</Text>
    </Pressable>
  );
}

function PaymentScreen() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const params = useLocalSearchParams<{
    flow?: string | string[];
    vehicleId?: string | string[];
  }>();
  const flowId = firstParam(params.flow);
  const routeVehicleId = firstParam(params.vehicleId);
  const flow = getBookingFlow(flowId);
  const customerSignature = flow?.stage === 'payment' ? flow.signature : null;
  const booking = flow?.stage === 'payment' && customerSignature ? flow.booking : null;
  const isDownPaymentAvailable = booking ? canUseDownPayment(booking.rentalDate) : false;
  const selectedVehicleId = booking?.vehicleId ?? routeVehicleId;
  const { vehicle, isLoading, error, reload } = useVehicle(selectedVehicleId);
  const [paymentSelection, setPaymentSelection] = useState<PaymentSelection>(
    isDownPaymentAvailable ? 'down_payment' : 'full_payment',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('paypal');
  const [checkout, setCheckout] = useState<PayPalOrderResponse | null>(null);
  const [approvalCompleted, setApprovalCompleted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(null);
  const openCheckout = usePayPalBrowser({ cancelInitialBooking: true });
  const confirmCashPayment = useCashPaymentConfirmation();
  const toast = useFormToast();

  useEffect(() => {
    if (!isDownPaymentAvailable && paymentSelection !== 'full_payment') {
      setPaymentSelection('full_payment');
    }
  }, [isDownPaymentAvailable, paymentSelection]);

  const restartBooking = useCallback(() => {
    resetBookingFlow(flowId);

    if (routeVehicleId) {
      router.replace(`/browse/booking?vehicleId=${encodeURIComponent(routeVehicleId)}` as Href);
      return;
    }

    router.replace('/' as Href);
  }, [flowId, routeVehicleId, router]);

  useFocusEffect(
    useCallback(() => {
      if (!rootNavigationState?.key) {
        return;
      }

      const currentFlow = getBookingFlow(flowId);

      if (!currentFlow || currentFlow.stage !== 'payment' || !currentFlow.signature) {
        const redirectTimer = setTimeout(restartBooking, 0);

        return () => clearTimeout(redirectTimer);
      }

      return undefined;
    }, [flowId, restartBooking, rootNavigationState?.key]),
  );

  if (booking && isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={themeColors.primary} size="large" />
      </View>
    );
  }

  if (!booking || !customerSignature) {
    return (
      <ErrorState
        onAction={restartBooking}
        title="Payment flow reset"
        subtitle="Signed Terms and Conditions are required before choosing payment."
      />
    );
  }

  if (!vehicle) {
    return (
      <ErrorState
        actionLabel={error ? 'Try Again' : 'Restart Booking'}
        title="Vehicle unavailable"
        subtitle={error ?? 'The selected vehicle could not be loaded.'}
        onAction={() => (error ? void reload() : restartBooking())}
      />
    );
  }

  const captureCheckout = async (order: PayPalOrderResponse) => {
    const capturedBooking = await capturePayPalOrder(order.orderId);

    resetBookingFlow(flowId);
    router.replace(
      receiptSuccessRoute(order.orderId, capturedBooking.bookingCode) as Href,
    );
  };

  const handlePayPalCheckout = async () => {
    if (isProcessing) {
      return;
    }

    setIsProcessing(true);
    setCheckoutMessage(null);
    let approved = approvalCompleted;
    let activeOrder = checkout;

    try {
      if (approvalCompleted && checkout) {
        await captureCheckout(checkout);
        return;
      }

      if (!activeOrder && booking.deliveryQuoteId && Date.parse(booking.deliveryQuoteExpiresAt ?? '') <= Date.now()) {
        throw new Error('Confirm your delivery location again before payment.');
      }

      if (!booking.priceBreakdown) throw new Error('Review the booking pricing and sign again before payment.');

      if (!booking.lateReturnPolicy && !activeOrder) throw new Error('Review the current late return terms before payment. Restart the booking.');

      const paymentPayload = {
          deliveryQuoteId: booking.deliveryQuoteId,
          vehicleId: booking.vehicleId,
          rentalStartAt: booking.rentalStartAt,
          rentalEndAt: booking.rentalEndAt,
          pickupLocationType: booking.pickupOption,
          pickupLocation: booking.pickupLocation,
          notes: booking.notes,
          returnLocation: booking.returnLocation,
          driverOption: booking.driverOption,
          ownerDriverCoverage: booking.ownerDriverCoverage,
          paymentOption: paymentSelection,
          reviewedPricing: booking.priceBreakdown,
          customerSignature,
          termsVersion: TERMS_VERSION,
          lateReturnPolicyVersion: booking.lateReturnPolicy?.version ?? '',
        };
      if (paymentMethod === 'cash') {
        const requested = await createCashBookingPayment(paymentPayload, flow?.bookingReference);
        resetBookingFlow(flowId);
        router.replace(`/bookings/${encodeURIComponent(requested.bookingCode)}` as Href);
        return;
      }
      const { returnUrl, cancelUrl } = createPayPalCallbackUrls();
      const order = activeOrder ?? await createPayPalOrder({ ...paymentPayload, appReturnUrl: returnUrl, appCancelUrl: cancelUrl }, flow?.bookingReference);
      activeOrder = order;

      if (!checkout) {
        setCheckout(order);
      }

      const result = await openCheckout(order);

      if (result === 'exited') {
        return;
      }

      if (result === 'interrupted') {
        setCheckoutMessage('Payment not completed. You can continue with PayPal.');
        return;
      }

      if (result === 'cancelled') {
        setCheckout(null);
        resetBookingFlow(flowId);
        router.replace('/(tabs)/bookings');
        return;
      }

      setApprovalCompleted(true);
      approved = true;
      await captureCheckout(order);
    } catch (checkoutError) {
      const message = getPaymentErrorMessage(checkoutError, 'PayPal checkout failed. Please try again.');

      if (!approved) {
        setCheckoutMessage(message);
        return;
      }

      const retryPath = activeOrder
        ? `/bookings/${encodeURIComponent(activeOrder.bookingCode)}`
        : '/(tabs)/bookings';
      router.replace(
        `/browse/success?status=failed&message=${encodeURIComponent(message)}${approved && activeOrder ? `&orderId=${encodeURIComponent(activeOrder.orderId)}` : ''}&retryPath=${encodeURIComponent(retryPath)}` as Href,
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const selectedAmount =
    paymentSelection === 'full_payment' ? booking.totalAmount : booking.downPaymentAmount;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="px-screen pb-8 pt-2">
          <View className="flex-row items-center gap-3">
            <Pressable
              disabled={isProcessing}
              accessibilityState={{ disabled: isProcessing }}
              accessibilityLabel="Restart booking"
              accessibilityRole="button"
              onPress={restartBooking}
              className="h-12 w-12 items-center justify-center rounded-field bg-surface">
              <ArrowLeft size={21} color={themeColors.foreground} strokeWidth={2} />
            </Pressable>
            <View className="min-w-0 flex-1">
              <Text className="font-sans text-title font-semibold text-foreground">Payment</Text>
            </View>
          </View>

          <View className="mt-section">
            <BookingStepper step={3} />
          </View>

          <View className="mt-section">
            <SelectedVehicleSummary vehicle={vehicle} />
          </View>

          <View className="mt-section gap-3">
            {isDownPaymentAvailable ? (
              <PaymentChoiceCard
                title="Down Payment"
                description="Pay 50% of the full cost first."
                amount={formatPeso(booking.downPaymentAmount)}
                disabled={isProcessing || Boolean(checkout)}
                isSelected={paymentSelection === 'down_payment'}
                onPress={() => {
                  if (checkout) {
                    toast.showToast('A PayPal order is already open. Complete it or restart the booking.');
                    return;
                  }

                  setPaymentSelection('down_payment');
                }}
              />
            ) : null}
            <PaymentChoiceCard
              title="Full Payment"
              description="Pay the full booking cost."
              amount={formatPeso(booking.totalAmount)}
              disabled={isProcessing || Boolean(checkout)}
              isSelected={paymentSelection === 'full_payment'}
              onPress={() => {
                if (checkout) {
                  toast.showToast('A PayPal order is already open. Complete it or restart the booking.');
                  return;
                }

                setPaymentSelection('full_payment');
              }}
            />
          </View>

          <View className="mt-section rounded-card border border-border bg-surface p-card">
            <View className="flex-row items-start justify-between gap-4">
              <View className="min-w-0 flex-1">
                <Text className="font-sans text-[18px] font-semibold text-foreground">{paymentMethod === 'cash' ? 'Cash' : 'PayPal Sandbox'}</Text>
                {paymentMethod === 'paypal' ? <Text className="font-sans mt-2 text-[13px] font-normal leading-5 text-secondary-foreground">
                  You will sign in to PayPal and approve the payment securely.
                </Text> : null}
              </View>
              <View className="rounded-full bg-[#FFF4D8] px-3 py-2">
                <Text className="font-sans text-[12px] font-semibold text-foreground">PHP</Text>
              </View>
            </View>

            <PaymentMethodSelector value={paymentMethod} onChange={setPaymentMethod} disabled={isProcessing || Boolean(checkout)} />
            <View className="my-5 h-px bg-border" />

            <View className="flex-row items-center justify-between gap-4">
              <Text className="font-sans text-[13px] font-medium text-secondary-foreground">
                Amount to pay
              </Text>
              <Text className="font-sans text-[23px] font-semibold text-foreground">
                {formatPeso(checkout?.amount ?? selectedAmount)}
              </Text>
            </View>

            {checkoutMessage ? (
              <Text accessibilityRole="alert" className="font-sans mt-4 text-caption leading-5 text-secondary-foreground">
                {checkoutMessage}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={isProcessing}
              onPress={() => {
                if (paymentMethod === 'cash') confirmCashPayment('booking', handlePayPalCheckout);
                else void handlePayPalCheckout();
              }}
              className={cx(
                'mt-section min-h-control flex-row items-center justify-center gap-3 rounded-field bg-primary',
                isProcessing && 'opacity-65',
              )}>
              {isProcessing ? (
                <ActivityIndicator color={themeColors.surface} />
              ) : (
                <Text className="font-sans text-button font-medium text-surface">
                  {approvalCompleted ? 'Retry payment confirmation' : paymentMethod === 'cash' ? 'Pay with cash' : 'Continue with PayPal'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <FormToast
        message={toast.message}
        onDismiss={toast.clearToast}
        title={toast.title}
        variant={toast.variant}
      />
    </SafeAreaView>
  );
}

export default function ProtectedPaymentScreen() {
  return (
    <AuthenticatedOnly>
      <PaymentScreen />
    </AuthenticatedOnly>
  );
}
