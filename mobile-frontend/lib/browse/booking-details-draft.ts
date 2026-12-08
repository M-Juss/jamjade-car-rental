import type { BookingValidationInput } from '@/validation/booking/schemas';
import type { DeliveryQuote } from '@/services/api/delivery.service';

type DetailsDraft = {
  key: string;
  values: BookingValidationInput;
  deliveryQuote: DeliveryQuote | null;
};

let draft: DetailsDraft | null = null;

export function getBookingDetailsDraft(key: string | null) {
  return key && draft?.key === key ? { ...draft, values: { ...draft.values } } : null;
}

export function saveBookingDetailsDraft(key: string | null, values: BookingValidationInput, deliveryQuote: DeliveryQuote | null) {
  if (key) draft = { key, values: { ...values }, deliveryQuote };
}

export function clearBookingDetailsDraft() {
  draft = null;
}
