import { themeColors } from '@/constants/theme';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ArrowLeft, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardFormScrollView } from '@/components/common/KeyboardFormScrollView';

import {
  BookingStepper,
  ErrorState,
  PriceBreakdownCard,
  SelectedVehicleSummary,
  browseIcons,
} from '@/components/browse';
import {
  DateWithLabel,
  getNextDateKey,
  getPreviousDateKey,
  TimePickerWithLabel,
} from '@/components/common';
import { FormToast, useFormToast } from '@/forms/shared/FormToast';
import { bookingFormSchema, type BookingValidationInput } from '@/validation';
import { useVehicle } from '@/hooks/use-vehicles';
import { firstParam } from '@/lib/browse/booking-params';
import { isReadyDeliveryQuote } from '@/lib/browse/delivery-quotes';
import { GarageLocationLink } from '@/components/browse/GarageLocationLink';
import { DeliveryRouteForm } from '@/forms/booking/DeliveryRouteForm';
import { quoteMatches, type DeliveryQuote } from '@/services/api/delivery.service';
import { getBooking } from '@/services/api/booking.service';
import type { Booking } from '@/types/booking';
import { getBookingDetailsDraft, saveBookingDetailsDraft } from '@/lib/browse/booking-details-draft';
import { startBookingFlow } from '@/lib/browse/booking-flow';
import { canReviewBooking, overlapsUnavailableDates } from '@/lib/browse/booking-readiness';
import { getEarliestPickupDate, isFuturePickupTime } from '@/lib/browse/pickup-time';
import { JAMJADE_GARAGE } from '@/lib/browse/rental-config';
import {
  OWNER_DRIVER_METRO_MANILA_DAILY_RATE,
  OWNER_DRIVER_OUTSIDE_MANILA_DAILY_RATE,
  formatPeso,
  getNumberOfDays,
  getPriceBreakdown,
} from '@/lib/browse/pricing';
import {
  getBookingAvailability,
  getSelfDriveBookingAvailability,
  useCustomer,
} from '@/lib/customer/customer-store';
import type { BookingFormData, Vehicle, VehicleUnavailableDateRange } from '@/types/browse';

function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

function getMaximumReturnDate(rentalDate: string, unavailableDateRanges: VehicleUnavailableDateRange[]) {
  if (!rentalDate) {
    return undefined;
  }

  const nextUnavailableDate = unavailableDateRanges
    .map((range) => range.startDate)
    .filter((startDate) => startDate > rentalDate)
    .sort()[0];

  return nextUnavailableDate ? getPreviousDateKey(nextUnavailableDate) : undefined;
}

function Section({ children, title }: { title: string; children: ReactNode }) {
  return (
    <View className="mt-section">
      <View className="mb-3">
        <Text accessibilityRole="header" className="font-sans text-[18px] font-semibold text-foreground">{title}</Text>
      </View>
      {children}
    </View>
  );
}

function SelectableCard({
  description,
  disabled = false,
  icon: Icon,
  infoText,
  isSelected,
  onPress,
  title,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  isSelected: boolean;
  onPress: () => void;
  disabled?: boolean;
  infoText?: string;
}) {
  const [isInfoVisible, setIsInfoVisible] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState({
    arrowLeft: 24,
    placement: 'below' as 'above' | 'below',
    left: 16,
    top: 16,
    width: 260,
  });
  const infoAnchorRef = useRef<View>(null);
  const { height: screenHeight, width: screenWidth } = useWindowDimensions();

  const showInfo = () => {
    infoAnchorRef.current?.measureInWindow((x, y, width, height) => {
      const tooltipWidth = Math.min(280, screenWidth - 32);
      const estimatedHeight = 132;
      const anchorCenter = x + width / 2;
      const left = Math.min(Math.max(16, anchorCenter - tooltipWidth + 34), screenWidth - tooltipWidth - 16);
      const shouldPlaceAbove = y + height + estimatedHeight + 24 > screenHeight;
      const top = shouldPlaceAbove ? Math.max(16, y - estimatedHeight - 12) : y + height + 12;

      setTooltipPosition({
        arrowLeft: Math.min(Math.max(18, anchorCenter - left - 7), tooltipWidth - 32),
        placement: shouldPlaceAbove ? 'above' : 'below',
        left,
        top,
        width: tooltipWidth,
      });
      setIsInfoVisible(true);
    });
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled, selected: isSelected }}
        onPress={() => {
          if (!disabled) {
            onPress();
          }
        }}
        className={cx(
          'min-h-[76px] rounded-card border p-3',
          isSelected ? 'border-primary bg-muted' : 'border-border bg-surface',
          disabled && 'opacity-60',
        )}>
        <View className="flex-row items-center gap-3">
          <View
            className={cx(
              'h-10 w-10 items-center justify-center rounded-full',
              isSelected ? 'bg-primary' : 'bg-muted',
            )}>
            <Icon size={20} color={isSelected ? themeColors.surface : themeColors.primary} strokeWidth={2} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="font-sans text-[15px] font-semibold text-foreground">{title}</Text>
            <Text className="font-sans mt-1 text-caption text-secondary-foreground">{description}</Text>
          </View>
          {infoText ? (
            <View ref={infoAnchorRef} collapsable={false}>
              <Pressable
                accessibilityLabel={`${title} information`}
                accessibilityRole="button"
                onPress={(event) => {
                  event.stopPropagation();
                  showInfo();
                }}
                className="h-11 w-11 items-center justify-center rounded-field bg-surface">
                <browseIcons.Info size={18} color={themeColors.primary} />
              </Pressable>
            </View>
          ) : null}
          {isSelected && <browseIcons.Check size={18} color={themeColors.primary} />}
        </View>
      </Pressable>

      {infoText ? (
        <Modal
          animationType="fade"
          transparent
          visible={isInfoVisible}
          onRequestClose={() => setIsInfoVisible(false)}>
          <Pressable className="flex-1 bg-foreground/20" onPress={() => setIsInfoVisible(false)}>
            <Pressable
              accessibilityRole="alert"
              onPress={(event) => event.stopPropagation()}
              style={{
                backgroundColor: themeColors.foreground,
                borderColor: themeColors.primary,
                borderWidth: 1,
                left: tooltipPosition.left,
                position: 'absolute',
                top: tooltipPosition.top,
                width: tooltipPosition.width,
              }}
              className="rounded-card px-screen py-4 shadow-black/30">
              <View
                style={{
                  backgroundColor: themeColors.foreground,
                  left: tooltipPosition.arrowLeft,
                  position: 'absolute',
                  [tooltipPosition.placement === 'below' ? 'top' : 'bottom']: -7,
                  transform: [{ rotate: '45deg' }],
                }}
                className="h-4 w-4"
              />
              <Text className="font-sans text-[14px] font-semibold leading-6 text-surface">{infoText}</Text>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

export function BookingForm() {
  const router = useRouter();
  const { vehicleId, bookingId } = useLocalSearchParams<{ vehicleId?: string; bookingId?: string }>();
  const revisionId = firstParam(bookingId);
  const [revision, setRevision] = useState<Booking | null>(null);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const resolvedVehicleId = firstParam(vehicleId);
  const { vehicle, isLoading, error, reload, refresh: refreshVehicle } = useVehicle(resolvedVehicleId);
  const scheduleRequest = useRef(false);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const customer = useCustomer();
  const draftKey = customer.id && resolvedVehicleId ? JSON.stringify([customer.id, resolvedVehicleId, revisionId ?? null]) : null;
  const [initialDraft] = useState(() => getBookingDetailsDraft(draftKey));
  const bookingAvailability = useMemo(() => getBookingAvailability(customer), [customer]);
  const selfDriveAvailability = useMemo(() => getSelfDriveBookingAvailability(customer), [customer]);
  const toast = useFormToast();
  const {
    clearErrors,
    formState: { errors },
    handleSubmit,
    getValues,
    setError,
    setValue,
    trigger,
    watch,
  } = useForm<BookingValidationInput>({
    defaultValues: {
      deliveryTime: '',
      driverOption: selfDriveAvailability.canSelfDrive ? 'self_drive' : 'owners_driver',
      numberOfDays: 0,
      ownerDriverCoverage: 'metro_manila',
      pickupLocation: '',
      notes: '',
      pickupOption: 'shop',
      rentalDate: '',
      returnDate: '',
      ...initialDraft?.values,
      canSelfDrive: selfDriveAvailability.canSelfDrive,
      selfDriveMessage: selfDriveAvailability.message,
    },
    resolver: zodResolver(bookingFormSchema),
  });
  useEffect(() => {
    if (!revisionId) return;
    let active = true;
    getBooking(revisionId).then((current) => {
      if (!active) return;
      if (current.status !== 'Pending' || current.paymentStatus !== 'Unpaid' || current.vehicleId !== resolvedVehicleId) {
        setRevisionError('This booking can no longer be changed.');
        return;
      }
      if (!initialDraft) {
        setValue('driverOption', current.driverType === 'Self-Drive' ? 'self_drive' : 'owners_driver');
        setValue('ownerDriverCoverage', current.ownerDriverCoverage ?? 'metro_manila');
        setValue('pickupLocation', current.pickupType === 'Delivery' ? current.pickupLocation : '');
        setValue('notes', current.notes ?? '');
        setIsGaragePickup(current.pickupType !== 'Delivery');
      }
      setRevision(current);
    }).catch(() => { if (active) setRevisionError('The booking could not be loaded.'); });
    return () => { active = false; };
  }, [initialDraft, revisionId, resolvedVehicleId, setValue]);

  const rentalDate = watch('rentalDate');
  const returnDate = watch('returnDate');
  const pickupLocation = watch('pickupLocation');
  const notes = watch('notes') ?? '';
  const deliveryTime = watch('deliveryTime');
  const driverOption = watch('driverOption');
  const [isGaragePickup, setIsGaragePickup] = useState(initialDraft?.values.pickupOption !== 'delivery');
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(() =>
    initialDraft?.deliveryQuote && isReadyDeliveryQuote(initialDraft.deliveryQuote) ? initialDraft.deliveryQuote : null,
  );
  useEffect(() => {
    const save = () => saveBookingDetailsDraft(draftKey, getValues(), deliveryQuote);
    save();
    const subscription = watch(save);
    return () => subscription.unsubscribe();
  }, [deliveryQuote, draftKey, getValues, watch]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const pickupOption: BookingFormData['pickupOption'] = driverOption === 'self_drive' || isGaragePickup ? 'shop' : 'delivery';
  const ownerDriverCoverage = watch('ownerDriverCoverage');
  const numberOfDays = useMemo(() => getNumberOfDays(rentalDate, returnDate), [rentalDate, returnDate]);

  useEffect(() => {
    setValue('canSelfDrive', selfDriveAvailability.canSelfDrive);
    setValue('selfDriveMessage', selfDriveAvailability.message);

    if (!selfDriveAvailability.canSelfDrive && driverOption === 'self_drive') {
      setValue('driverOption', 'owners_driver');
      setValue('pickupOption', 'shop');
      setValue('pickupLocation', '');
      setIsGaragePickup(true);
      clearErrors(['deliveryTime', 'driverOption', 'pickupLocation']);
    }
  }, [
    clearErrors,
    driverOption,
    selfDriveAvailability.canSelfDrive,
    selfDriveAvailability.message,
    setValue,
  ]);

  useEffect(() => {
    setValue('numberOfDays', numberOfDays);
    setValue('pickupOption', pickupOption);
  }, [numberOfDays, pickupOption, setValue]);

  const minimumRentalDate = getEarliestPickupDate(new Date(now));
  const minimumReturnDate = rentalDate >= minimumRentalDate ? getNextDateKey(rentalDate) : minimumRentalDate;
  const maximumReturnDate = useMemo(
    () => getMaximumReturnDate(rentalDate, vehicle?.unavailableDateRanges ?? []),
    [rentalDate, vehicle?.unavailableDateRanges],
  );
  const readyDeliveryQuote = deliveryQuote && vehicle && pickupOption === 'delivery' &&
    isReadyDeliveryQuote(deliveryQuote, now) &&
    quoteMatches(deliveryQuote, vehicle.id, `${rentalDate} ${deliveryTime}`, `${returnDate} ${deliveryTime}`, ownerDriverCoverage, pickupLocation)
    ? deliveryQuote
    : undefined;
  const breakdown = useMemo(() => {
    if (!vehicle) {
      return null;
    }

    return getPriceBreakdown(
      vehicle,
      numberOfDays,
      driverOption,
      pickupOption,
      ownerDriverCoverage,
      pickupLocation,
      readyDeliveryQuote,
    );
  }, [readyDeliveryQuote, driverOption, numberOfDays, ownerDriverCoverage, pickupLocation, pickupOption, vehicle]);

  const showBookingReview = canReviewBooking(
    { ...watch(), pickupOption, numberOfDays, canSelfDrive: selfDriveAvailability.canSelfDrive },
    vehicle?.unavailableDateRanges ?? [],
    Boolean(readyDeliveryQuote),
  );

  if (revisionId && revisionError) {
    return <ErrorState title="Booking unavailable" subtitle={revisionError} actionLabel="View My Bookings" onAction={() => router.replace('/(tabs)/bookings' as Href)} />;
  }
  if (isLoading || (revisionId && !revision)) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={themeColors.primary} size="large" />
      </View>
    );
  }

  if (!revisionId && !bookingAvailability.canBook) {
    const isBookingBlocked = bookingAvailability.reason === 'balance' || bookingAvailability.reason === 'active_booking';

    return (
      <ErrorState
        actionLabel={
          isBookingBlocked
            ? 'View My Bookings'
            : bookingAvailability.reason === 'profile'
              ? 'Complete Profile'
              : 'Back to Browse'
        }
        subtitle={bookingAvailability.message}
        title={isBookingBlocked ? 'Booking unavailable' : undefined}
        onAction={() =>
          router.replace(
            isBookingBlocked
              ? ('/(tabs)/bookings' as Href)
              : bookingAvailability.reason === 'profile'
                ? '/onboarding/basic-info'
                : '/onboarding/age-restriction',
          )
        }
      />
    );
  }

  if (!vehicle || !breakdown) {
    return (
      <ErrorState
        actionLabel={error ? 'Try Again' : 'Back to Browse'}
        subtitle={error ?? 'The selected vehicle could not be loaded for booking.'}
        onAction={() => (error ? void reload() : router.replace('/'))}
      />
    );
  }

  const handleRentalDateChange = (nextRentalDate: string) => {
    setValue('rentalDate', nextRentalDate, { shouldDirty: true });
    clearErrors(['rentalDate', 'returnDate']);

    if (
      returnDate &&
      (Date.parse(returnDate) <= Date.parse(nextRentalDate) ||
        overlapsUnavailableDates(nextRentalDate, returnDate, vehicle?.unavailableDateRanges ?? []))
    ) {
      setValue('returnDate', '', { shouldDirty: true });
    }

    if (deliveryTime && !isFuturePickupTime(nextRentalDate, deliveryTime)) {
      setValue('deliveryTime', '', { shouldDirty: true });
      clearErrors('deliveryTime');
    }
  };

  const handleReturnDateChange = (nextReturnDate: string) => {
    setValue('returnDate', nextReturnDate, { shouldDirty: true });
    clearErrors('returnDate');
  };

  const handlePickupLocationChange = (nextPickupLocation: string) => {
    setValue('pickupLocation', nextPickupLocation, { shouldDirty: true });
    clearErrors('pickupLocation');
  };

  const handleDeliveryTimeChange = (value: string) => {
    setValue('deliveryTime', value, { shouldDirty: true });
    clearErrors('deliveryTime');
  };

  const handleGaragePickupChange = () => {
    setIsGaragePickup(true);
    setValue('notes', '');
    setValue('pickupLocation', JAMJADE_GARAGE, { shouldDirty: true });
    clearErrors('pickupLocation');
  };

  const handleCustomPickupChange = () => {
    setIsGaragePickup(false);
    setValue('notes', '');
    setValue('pickupLocation', '', { shouldDirty: true });
    clearErrors('pickupLocation');
  };

  const handleDriverOptionChange = (nextDriverOption: BookingFormData['driverOption']) => {
    setValue('driverOption', nextDriverOption, { shouldDirty: true });
    setValue('notes', '');
    setValue('pickupOption', 'shop');
    setValue('pickupLocation', '');
    setIsGaragePickup(true);
    clearErrors(['deliveryTime', 'driverOption', 'pickupLocation']);
  };

  const checkSchedule = async () => {
    if (scheduleRequest.current) return null;
    scheduleRequest.current = true;
    setCheckingAvailability(true);
    try {
      const current = await refreshVehicle();
      if (!current) {
        toast.showToast('Could not check vehicle availability. Try again.');
        return null;
      }
      if (!current.canReserve || (current.hasOpenCustomerBooking && !revisionId)) {
        toast.showToast('This vehicle is unavailable for booking.');
        return null;
      }
      return current;
    } finally {
      scheduleRequest.current = false;
      setCheckingAvailability(false);
    }
  };

  const openCalendar = async () => Boolean(await checkSchedule());

  const onSubmit = (values: BookingValidationInput, current: Vehicle) => {
    if (
      overlapsUnavailableDates(values.rentalDate, values.returnDate, current.unavailableDateRanges)
    ) {
      setError('returnDate', {
        message: 'Choose a range without unavailable dates.',
        type: 'validate',
      });
      toast.showToast('Selected dates are not available.');
      return;
    }

    const pickupTime = values.deliveryTime ? ` ${values.deliveryTime}` : '';
    const verifiedQuote = values.pickupOption === 'delivery' && isReadyDeliveryQuote(deliveryQuote)
      && quoteMatches(deliveryQuote, current.id, `${values.rentalDate}${pickupTime}`, `${values.returnDate}${pickupTime}`, values.ownerDriverCoverage, values.pickupLocation)
      ? deliveryQuote : undefined;
    if (values.pickupOption === 'delivery' && !verifiedQuote) {
      setError('pickupLocation', { message: 'Choose a complete, valid delivery quote before continuing.' });
      toast.showToast('Delivery needs a complete, valid quote before checkout.');
      return;
    }

    const reviewedPrice = getPriceBreakdown(current, values.numberOfDays, values.driverOption, values.pickupOption,
      values.ownerDriverCoverage, values.pickupLocation, verifiedQuote);
    const booking: BookingFormData = {
      deliveryQuoteId: verifiedQuote?.id,
      deliveryQuoteExpiresAt: verifiedQuote?.expiresAt ?? undefined,
      priceBreakdown: reviewedPrice,
      vehicleId: current.id,
      rentalDate: values.rentalDate,
      returnDate: values.returnDate,
      rentalStartAt: `${values.rentalDate}${pickupTime}`,
      rentalEndAt: `${values.returnDate}${pickupTime}`,
      numberOfDays: values.numberOfDays,
      pickupOption: values.pickupOption,
      pickupLocation: values.pickupOption === 'shop' ? JAMJADE_GARAGE : values.pickupLocation.trim(),
      notes: values.pickupOption === 'delivery' ? values.notes?.trim() || undefined : undefined,
      deliveryTime: values.deliveryTime,
      returnLocation: values.pickupOption === 'shop' ? JAMJADE_GARAGE : values.pickupLocation.trim(),
      driverOption: values.driverOption,
      ownerDriverCoverage: values.driverOption === 'owners_driver' ? values.ownerDriverCoverage : undefined,
      totalAmount: reviewedPrice.totalAmount,
      downPaymentAmount: reviewedPrice.downPaymentAmount,
      remainingBalance: reviewedPrice.remainingBalance,
    };
    const flowId = startBookingFlow(booking, revisionId);

    router.push(
      `/browse/checkout?flow=${encodeURIComponent(flowId)}&vehicleId=${encodeURIComponent(current.id)}` as Href,
    );
  };

  const reviewBooking = async () => {
    const current = await checkSchedule();
    if (!current) return;
    await handleSubmit((values) => onSubmit(values, current), () => {
      toast.showToast('Check the highlighted booking details.');
    })();
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1">
        <View
          className="flex-1">
          <KeyboardFormScrollView
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <View className="px-screen pb-6 pt-2">
              <View className="flex-row items-center gap-3">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.back()}
                  className="h-12 w-12 items-center justify-center rounded-field bg-surface">
                  <ArrowLeft size={21} color={themeColors.foreground} strokeWidth={2} />
                </Pressable>
                <View className="min-w-0 flex-1">
                  <Text className="font-sans text-title font-semibold text-foreground">Booking Details</Text>
                </View>
              </View>

              <View className="mt-section">
                <BookingStepper step={1} />
              </View>

              <View className="mt-section">
                <SelectedVehicleSummary vehicle={vehicle} />
              </View>

              <Section title="Rental Schedule">
                <View className="gap-4 rounded-card border border-border bg-surface p-4">
                  <DateWithLabel
                    beforeOpen={openCalendar}
                    disabled={checkingAvailability}
                    disabledDateRanges={vehicle.unavailableDateRanges}
                    error={errors.rentalDate?.message}
                    label="Rental date"
                    minimumDate={minimumRentalDate}
                    value={rentalDate}
                    onChange={handleRentalDateChange}
                    placeholder="Select rental date"
                  />
                  <DateWithLabel
                    beforeOpen={openCalendar}
                    disabled={checkingAvailability}
                    disabledDateRanges={vehicle.unavailableDateRanges}
                    error={errors.returnDate?.message}
                    helperText={rentalDate ? 'Confirmed booking dates are unavailable.' : undefined}
                    label="Return date"
                    maximumDate={maximumReturnDate}
                    minimumDate={minimumReturnDate}
                    value={returnDate}
                    onChange={handleReturnDateChange}
                    placeholder="Select return date"
                  />
                  <TimePickerWithLabel
                    required
                    error={errors.deliveryTime?.message}
                    helperText="Pickup time is tentative. Return is due at this time on the return date."
                    label="Pickup time"
                    placeholder="Select pickup time"
                    value={deliveryTime}
                    onChange={handleDeliveryTimeChange}
                    pickupDate={rentalDate}
                  />
                  <View className="rounded-card bg-muted p-4">
                    <Text className="font-sans text-[12px] font-normal text-secondary-foreground">
                      Number of day(s)
                    </Text>
                    <Text className="font-sans mt-1 text-[22px] font-semibold text-foreground">
                      {numberOfDays} day{numberOfDays > 1 ? 's' : ''}
                    </Text>
                  </View>
                </View>
              </Section>

              <Section title="Driver Option">
                <View className="gap-2">
                  <SelectableCard
                    icon={browseIcons.Car}
                    title="Self-drive"
                    description="Drive the vehicle yourself."
                    infoText={selfDriveAvailability.message}
                    isSelected={driverOption === 'self_drive'}
                    disabled={Boolean(revisionId) || !selfDriveAvailability.canSelfDrive}
                    onPress={() => handleDriverOptionChange('self_drive')}
                  />
                  <SelectableCard
                    icon={browseIcons.UserRound}
                    title="Owner's Driver"
                    disabled={Boolean(revisionId)}
                    description="Request Jamjade driver support."
                    isSelected={driverOption === 'owners_driver'}
                    onPress={() => handleDriverOptionChange('owners_driver')}
                  />
                </View>
                {errors.driverOption ? (
                  <View className="mt-3 rounded-card border border-[#FFCACA] bg-[#FFF5F5] p-4">
                    <Text className="font-sans text-[13px] font-medium leading-5 text-destructive">
                      {errors.driverOption.message}
                    </Text>
                  </View>
                ) : null}
              </Section>

              <Section title={driverOption === 'self_drive' ? 'Pickup Details' : 'Delivery & Trip Details'}>
                {driverOption === 'self_drive' ? (
                  <GarageLocationLink />
                ) : null}

                {driverOption === 'owners_driver' ? (
                  <View>
                    <View className="gap-2">
                      <SelectableCard
                        icon={browseIcons.Car}
                        title="Jamjade Garage"
                        disabled={Boolean(revisionId)}
                        description="Free"
                        isSelected={isGaragePickup}
                        onPress={handleGaragePickupChange}
                      />
                      <SelectableCard
                        icon={browseIcons.MapPin}
                        title="Custom location"
                        disabled={Boolean(revisionId)}
                        description="Choose your delivery and end trip address."
                        isSelected={!isGaragePickup}
                        onPress={handleCustomPickupChange}
                      />
                    </View>

                    {isGaragePickup ? (
                      <View className="mt-section border-t border-border pt-5">
                        <GarageLocationLink />
                      </View>
                    ) : (
                      <View className="mt-section border-t border-border pt-5">
                        <DeliveryRouteForm
                          key={vehicle.id}
                          vehicleId={vehicle.id} start={`${rentalDate} ${deliveryTime}`} end={`${returnDate} ${deliveryTime}`} coverage={ownerDriverCoverage}
                          address={pickupLocation} onAddress={handlePickupLocationChange} onQuote={setDeliveryQuote}
                          note={notes}
                          noteError={errors.notes?.message}
                          onToast={toast.showToast}
                          onValidateSchedule={async () => {
                            const valid = await trigger(['rentalDate', 'returnDate', 'deliveryTime']);
                            if (!valid) toast.showToast('Complete the rental dates and pickup time.');
                            return valid;
                          }}
                          onNote={(value) => {
                            setValue('notes', value, { shouldDirty: true });
                            clearErrors('notes');
                          }}
                        />
                        {errors.pickupLocation && <Text accessibilityRole="alert" className="font-sans text-caption text-destructive">{errors.pickupLocation.message}</Text>}
                      </View>
                    )}
                  </View>
                ) : null}

              </Section>

              {driverOption === 'owners_driver' && (
                <Section title="Trip Coverage">
                  <View className="gap-2">
                    <SelectableCard
                      icon={browseIcons.MapPin}
                      title="Within Metro Manila"
                      disabled={Boolean(revisionId)}
                      description={`${formatPeso(OWNER_DRIVER_METRO_MANILA_DAILY_RATE)} fixed per day.`}
                      isSelected={ownerDriverCoverage === 'metro_manila'}
                      onPress={() => {
                        setValue('ownerDriverCoverage', 'metro_manila', {
                          shouldDirty: true,
                        });
                      }}
                    />
                    <SelectableCard
                      icon={browseIcons.Navigation}
                      title="Outside Manila"
                      disabled={Boolean(revisionId)}
                      description={`${formatPeso(OWNER_DRIVER_OUTSIDE_MANILA_DAILY_RATE)} fixed per day.`}
                      isSelected={ownerDriverCoverage === 'outside_manila'}
                      onPress={() => {
                        setValue('ownerDriverCoverage', 'outside_manila', {
                          shouldDirty: true,
                        });
                      }}
                    />
                  </View>
                </Section>
              )}

              {showBookingReview ? (
                <>
                  <Section title="Price Breakdown">
                    <PriceBreakdownCard breakdown={breakdown} />
                  </Section>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: checkingAvailability, busy: checkingAvailability }}
                    disabled={checkingAvailability}
                    onPress={() => void reviewBooking()}
                    className="mt-section min-h-control items-center justify-center rounded-field bg-primary disabled:opacity-50">
                    <Text className="font-sans text-[16px] font-semibold text-surface">{checkingAvailability ? 'Checking dates…' : 'Review Booking'}</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          </KeyboardFormScrollView>
        </View>
        <FormToast
          message={toast.message}
          onDismiss={toast.clearToast}
          title={toast.title}
          variant={toast.variant}
        />
      </View>
    </SafeAreaView>
  );
}
