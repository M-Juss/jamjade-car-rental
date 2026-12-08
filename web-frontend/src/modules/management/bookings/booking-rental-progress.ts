import type { BookingRecord } from "@/services/booking";
import { bookingCalibrationProgress, setupStepsPassed, TELEMATICS_DEVICE_STEPS } from "./booking-next-action";

export type BookingRentalStage =
  | "confirmed" | "outgoing" | "handover" | "device-setup" | "calibration"
  | "active-rental" | "vehicle-received" | "incoming" | "charges" | "returned" | "completed";

export type BookingRentalStep = {
  stage: BookingRentalStage;
  label: string;
  done: boolean;
};

export function bookingRentalProgress(booking: BookingRecord): BookingRentalStep[] {
  const calibration = booking.telematicsHandover ? bookingCalibrationProgress(booking) : null;
  return [
    { stage: "confirmed", label: "Confirmed", done: ["confirmed", "ongoing", "returned", "completed"].includes(booking.statusKey) },
    { stage: "outgoing", label: "Outgoing Inspection", done: Boolean(booking.readiness?.outgoingFinalized) },
    ...(calibration ? [
      { stage: "handover" as const, label: "Telematics Handover", done: ["in_progress", "ready_for_release", "released"].includes(booking.telematicsSetupStatus ?? "") },
      { stage: "device-setup" as const, label: "Device Setup", done: setupStepsPassed(booking, TELEMATICS_DEVICE_STEPS) },
      { stage: "calibration" as const, label: "Calibration", done: calibration.passed === calibration.total },
    ] : []),
    { stage: "active-rental", label: "Active Rental", done: ["ongoing", "returned", "completed"].includes(booking.statusKey) },
    { stage: "vehicle-received", label: "Vehicle Received", done: Boolean(booking.lateReturn?.vehicleReceivedAt) },
    { stage: "incoming", label: "Incoming Inspection", done: Boolean(booking.readiness?.incomingFinalized) },
    { stage: "charges", label: "Return Charge Review", done: Boolean(booking.readiness?.returnChargesFinalized) },
    { stage: "returned", label: "Returned", done: ["returned", "completed"].includes(booking.statusKey) },
    { stage: "completed", label: "Completed", done: booking.statusKey === "completed" },
  ];
}

export function currentBookingRentalStage(booking: BookingRecord, steps = bookingRentalProgress(booking)): BookingRentalStage | null {
  if (booking.statusKey === "completed") return "completed";
  if (booking.statusKey === "returned") return "returned";
  if (booking.statusKey === "ongoing") return booking.lateReturn?.vehicleReceivedAt ? "vehicle-received" : "active-rental";
  if (booking.statusKey === "confirmed") return steps.findLast(step => step.done)?.stage ?? "confirmed";
  return null;
}
