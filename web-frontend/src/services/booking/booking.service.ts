import { managementApiPath } from "@/services/management/portal";
import { noShowSchema } from "@/validations/booking/decision";
import { drivingAnalysisQuerySchema } from "@/validations/driving-analysis/schemas";
import { refreshManagementCounts } from "@/services/management/navigation.service";
import { TABLE_PAGE_SIZE } from "@/lib/table-pagination";
import { apiDelete, apiGet, apiPost, apiPut } from "@/services/http";
import type { BookingRecord, DriverCandidate } from "./types";
import type { RentalDrivingEvents, RentalDrivingGrade, DrivingGradeRemark } from "@/services/fleet/fleet.service";
import type { ReportPeriod } from "@/services/report/types";
import type { VehicleConditionFormValues } from "@/validations/vehicle/schemas";
import { toConditionRequest } from "@/services/vehicle/vehicle.service";

export type BookingGroup = "booking" | "history";

export async function getBookings(filters: {
  group: BookingGroup;
  page: number;
  search: string;
  status: string;
  paymentStatus: string;
  attention?: string;
}) {
  const params = new URLSearchParams({ group: filters.group, page: String(filters.page), per_page: String(TABLE_PAGE_SIZE) });
  if (filters.search) params.set("search", filters.search);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.paymentStatus !== "all") params.set("payment_status", filters.paymentStatus);

  if (filters.attention && filters.attention !== "all") params.set("attention", filters.attention);

  const response = await apiGet<BookingRecord[]>(managementApiPath(`/bookings?${params.toString()}`));
  return {
    attentionCounts: (response.meta?.attention_counts ?? {}) as Record<string, number>,
    bookings: response.data,
    page: Number(response.meta?.current_page ?? filters.page),
    lastPage: Number(response.meta?.last_page ?? 1),
    total: Number(response.meta?.total ?? response.data.length),
    statusCounts: (response.meta?.status_counts ?? {}) as Record<string, number>,
  };
}

export async function cancelBooking(booking: BookingRecord, reason: string, refund?: { mode: 'full' | 'custom'; amount: string }) {
  const response = await apiPost<BookingRecord>(
    managementApiPath(`/bookings/${booking.backendId}/cancel`),
    { reason, ...(refund ? { refund_mode: refund.mode, ...(refund.mode === 'custom' ? { refund_amount: refund.amount } : {}) } : {}) },
  );

  refreshManagementCounts();
  return response.data;
}

export async function rejectBooking(booking: BookingRecord, reason: string) {
  const response = await apiPost<BookingRecord>(managementApiPath(`/bookings/${booking.backendId}/reject`), { reason });
  refreshManagementCounts();
  return response.data;
}

export async function getBooking(booking: BookingRecord | number) {
  const id = typeof booking === "number" ? booking : booking.backendId;
  return (await apiGet<BookingRecord>(managementApiPath(`/bookings/${id}`))).data;
}

export type DrivingAnalysisSummary = {
  completed_rentals: number; operators_monitored: number;
  remarks: DrivingGradeRemark | null;
  average_score: number | null; harsh_events: number; incomplete_grades: number;
};
export type DrivingOperator = {
  id: number; name: string | null; completed_rentals: number; monitored_rentals: number;
  operator_type: "customer" | "driver";
  remarks: DrivingGradeRemark | null;
  average_score: number | null; latest_score: number | null; harsh_events: number;
  incomplete_grades: number; latest_sync_incomplete: boolean;
};
export type DrivingVehicleOption = { value: string; label: string };
export type RecordedOperator = { id: number | null; name: string | null };

export type DrivingAnalysisFilters = { page: number; search: string; operatorId?: string | null; vehicleId?: string | null; operatorType?: DrivingOperator["operator_type"] | null; period?: ReportPeriod; date?: string; gradedOnly?: boolean; remarks?: DrivingGradeRemark | null };
function drivingAnalysisParams(filters: DrivingAnalysisFilters) {
  const values = drivingAnalysisQuerySchema.parse({ page: filters.page, search: filters.search,
    per_page: TABLE_PAGE_SIZE, operator_id: filters.operatorId, vehicle_id: filters.vehicleId, operator_type: filters.operatorType,
    period: filters.period, date: filters.date, remarks: filters.remarks, graded_only: filters.gradedOnly === undefined ? undefined : Number(filters.gradedOnly) });
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  return params;
}

export async function getDrivingOperators(filters: DrivingAnalysisFilters) {
  const response = await apiGet<DrivingOperator[]>(managementApiPath(`/driving-analysis/operators?${drivingAnalysisParams(filters)}`));
  return { operators: response.data, vehicleOptions: (response.meta?.vehicle_options ?? []) as DrivingVehicleOption[], summary: response.meta?.summary as DrivingAnalysisSummary,
    total: Number(response.meta?.total ?? 0), lastPage: Number(response.meta?.last_page ?? 1) };
}

export async function getDrivingAnalysisBookings(filters: DrivingAnalysisFilters) {
  const params = drivingAnalysisParams(filters);
  const response = await apiGet<import("./types").DrivingAnalysisBooking[]>(managementApiPath(`/driving-analysis?${params}`));
  return {
    bookings: response.data,
    grades: (response.meta?.driving_grades ?? {}) as Record<string, RentalDrivingGrade>,
    vehicleOptions: (response.meta?.vehicle_options ?? []) as DrivingVehicleOption[],
    recordedOperators: (response.meta?.recorded_operators ?? {}) as Record<string, RecordedOperator>,
    operatorFilter: (response.meta?.operator_filter ?? null) as RecordedOperator | null,
    summary: response.meta?.summary as DrivingAnalysisSummary,
    total: Number(response.meta?.total ?? 0),
    lastPage: Number(response.meta?.last_page ?? 1),
  };
}

export function getBookingDrivingAnalysis(bookingId: number, signal?: AbortSignal) {
  return apiGet<RentalDrivingEvents>(managementApiPath(`/bookings/${bookingId}/driving-analysis`), { signal });
}

async function bookingAction(booking: BookingRecord, action: "start" | "complete" | "finalize-return") {
  const response = await apiPost<BookingRecord>(managementApiPath(`/bookings/${booking.backendId}/${action}`), {});
  refreshManagementCounts();
  return response.data;
}

export const startRental = (booking: BookingRecord) => bookingAction(booking, "start");
export const completeBooking = (booking: BookingRecord) => bookingAction(booking, "complete");
export const finalizeBookingReturn = (booking: BookingRecord) => bookingAction(booking, "finalize-return");

export async function startTelematicsHandover(booking: BookingRecord) {
  const response = await apiPost<BookingRecord>(
    managementApiPath(`/bookings/${booking.backendId}/telematics-setup/start`),
    {},
  );

  return response.data;
}

export async function finalizeBookingInspection(
  booking: BookingRecord,
  type: "outgoing" | "incoming",
  condition: VehicleConditionFormValues,
  operatorSignatureData: string,
) {
  const action = type === "outgoing" && booking.driverOption === "self_drive"
    ? "outgoing-inspection-handover" : `${type}-inspection`;
  await apiPost(managementApiPath(`/bookings/${booking.backendId}/${action}`), {
    condition: toConditionRequest(condition),
    operator_signature_data: operatorSignatureData,
  });
}

export type AdditionalChargePayload = {
  type: string;
  description: string;
  amount: string;
  responsibility?: "customer" | "driver" | null;
};

export async function addAdditionalCharges(booking: BookingRecord, charges: AdditionalChargePayload[]) {
  await apiPost(managementApiPath(`/bookings/${booking.backendId}/additional-charges`), {
    charges: charges.map((charge) => ({
      type: charge.type,
      description: charge.description,
      amount: Number(charge.amount),
      responsibility: booking.driverOption === "self_drive" ? "customer" : charge.responsibility,
    })),
  });
}

export async function updateAdditionalCharge(booking: BookingRecord, chargeId: string, charge: AdditionalChargePayload) {
  await apiPut(managementApiPath(`/bookings/${booking.backendId}/additional-charges/${chargeId}`), {
    charges: [{ ...charge, amount: Number(charge.amount), responsibility: booking.driverOption === "self_drive" ? "customer" : charge.responsibility }],
  });
}

export async function deleteAdditionalCharge(booking: BookingRecord, chargeId: string) {
  await apiDelete(managementApiPath(`/bookings/${booking.backendId}/additional-charges/${chargeId}`));
}

export async function getDrivers() {
  const response = await apiGet<{ drivers: DriverCandidate[] }>(
    managementApiPath("/bookings/drivers"),
  );

  return response.data.drivers;
}

export async function assignDriver(booking: BookingRecord, driverId: number) {
  const response = await apiPost<BookingRecord>(
    managementApiPath(`/bookings/${booking.backendId}/assign-driver`),
    { driver_id: driverId },
  );

  return response.data;
}

export async function receiveVehicle(booking: BookingRecord, receivedAt: string) {
  return (await apiPost<BookingRecord>(managementApiPath(`/bookings/${booking.backendId}/receive-vehicle`), { vehicle_received_at: receivedAt })).data;
}
export async function reviewLateCharge(booking: BookingRecord, data: { amount: number; adjustment_reason: string; responsibility: "customer" | "driver" }) {
  return (await apiPost<BookingRecord>(managementApiPath(`/bookings/${booking.backendId}/review-late-charge`), data)).data;
}
export async function saveReturnFollowUp(booking: BookingRecord, note: string, expectedReturnAt: string | null) {
  return (await apiPost<BookingRecord>(managementApiPath(`/bookings/${booking.backendId}/return-follow-up`), { note, expected_return_at: expectedReturnAt })).data;
}

export async function recordBookingNoShow(booking: BookingRecord, reason: string, confirmed: true) {
  const response = await apiPost<BookingRecord>(managementApiPath(`/bookings/${booking.backendId}/no-show`), noShowSchema.parse({ reason, confirmed }));
  refreshManagementCounts();
  return response.data;
}
export async function reviewCancellationRefund(booking: BookingRecord, values: { amount: string; reason: string }) {
  return (await apiPost<BookingRecord>(managementApiPath(`/bookings/${booking.backendId}/refund-review`), { amount: Number(values.amount), reason: values.reason })).data;
}
export async function recordCancellationRefund(booking: BookingRecord, confirmed: boolean) {
  return (await apiPost<BookingRecord>(managementApiPath(`/bookings/${booking.backendId}/record-refund`), { confirmed })).data;
}

export async function getAnalysisBooking(id: number) {
  return (await apiGet<import("./types").DrivingAnalysisBooking>(managementApiPath(`/driving-analysis/bookings/${id}`))).data;
}

export async function receiveCashPayment(paymentId: number, values: { amount: string; notes: string }) {
  const response = await apiPost(managementApiPath(`/cash/payments/${paymentId}/receive`), { amount: values.amount, notes: values.notes || null });
  refreshManagementCounts();
  return response.data;
}
