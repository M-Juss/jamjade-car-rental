import { toBookingTimestamp } from '@/lib/browse/booking-time';
import { getLocalDateKey } from '@/lib/browse/pickup-time';
import { z } from 'zod';
import { bookingReviewedPricingSchema } from './schemas';

export const cashBookingPaymentSchema = z.object({
  vehicleId: z.string().min(1), rentalStartAt: z.string().min(1), rentalEndAt: z.string().min(1),
  pickupLocationType: z.enum(['shop', 'delivery']), pickupLocation: z.string().min(1).max(255),
  returnLocation: z.string().min(1).max(255), driverOption: z.enum(['self_drive', 'owners_driver']),
  ownerDriverCoverage: z.enum(['metro_manila', 'outside_manila']).optional(),
  deliveryQuoteId: z.string().uuid().optional(), notes: z.string().max(2000).nullable().optional(),
  paymentOption: z.enum(['down_payment', 'full_payment']), reviewedPricing: bookingReviewedPricingSchema,
  customerSignature: z.string().min(1), termsVersion: z.string().min(1).max(40), lateReturnPolicyVersion: z.string().length(64),
}).superRefine((data, context) => {
  if (data.driverOption === 'self_drive' && data.pickupLocationType !== 'shop') context.addIssue({ code: 'custom', path: ['pickupLocationType'], message: 'Self-drive bookings require shop pickup.' });
  if (data.driverOption === 'owners_driver' && !data.ownerDriverCoverage) context.addIssue({ code: 'custom', path: ['ownerDriverCoverage'], message: 'Choose the Driver coverage.' });
  if (data.pickupLocationType === 'delivery' && !data.deliveryQuoteId) context.addIssue({ code: 'custom', path: ['deliveryQuoteId'], message: 'Confirm the delivery location.' });
  if (data.pickupLocationType === 'shop' && data.deliveryQuoteId) context.addIssue({ code: 'custom', path: ['deliveryQuoteId'], message: 'Shop pickup does not use a delivery quote.' });
  const start = Date.parse(toBookingTimestamp(data.rentalStartAt)), end = Date.parse(toBookingTimestamp(data.rentalEndAt));
  if (!Number.isFinite(start)) context.addIssue({ code: 'custom', path: ['rentalStartAt'], message: 'Choose a valid rental date.' });
  if (Number.isFinite(start)) {
    const date = getLocalDateKey(new Date(start)), today = getLocalDateKey();
    if (date < today) context.addIssue({ code: 'custom', path: ['rentalStartAt'], message: 'Rental date cannot be in the past.' });
    if (data.paymentOption === 'down_payment' && Date.parse(date) - Date.parse(today) < 2 * 86400000) context.addIssue({ code: 'custom', path: ['paymentOption'], message: 'Down payment requires at least two days before the rental date.' });
  }
  if (!Number.isFinite(end) || end <= start) context.addIssue({ code: 'custom', path: ['rentalEndAt'], message: 'Return must be after pickup.' });
});
