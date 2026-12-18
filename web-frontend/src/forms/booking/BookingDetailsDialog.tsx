"use client";

import { ReceiveCashPaymentDialog } from "./ReceiveCashPaymentDialog";

import { useEffect, useState, type ReactNode } from "react";
import { Car, ClipboardCheck, Radio, ReceiptText } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BookingDialogFooter } from "@/modules/management/bookings/components/BookingDialogFooter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  FormDialogContent,
  FormDialogHeader,
} from "@/components/common/forms/FormDialogLayout";
import { VehicleConditionSnapshot } from "@/modules/management/vehicles/inspection";
import { getBooking, type BookingRecord } from "@/services/booking";
import {
  CancellationRefundForm,
  RecordCancellationRefundForm,
} from "./CancellationRefundForm";
import { ResolveMissedStartForm } from "./ResolveMissedStartForm";
import { ReturnFollowUpForm } from "./ReturnFollowUpForm";
import { LateReturnSummary } from "@/modules/management/bookings/components/LateReturnSummary";
import { BookingPaymentBreakdown } from "@/modules/management/bookings/components/BookingPaymentBreakdown";
import { useManagementSession } from "@/modules/management/shell/context/ManagementSessionProvider";
import {
  ReturnChargeCards,
  type ReturnChargeActions,
} from "@/modules/management/bookings/components/ReturnChargeCards";
import { formatPhilippinePeso } from "@/lib/formatters/currency";
import {
  bookingCalibrationProgress,
  nextBookingAction,
  TELEMATICS_DEVICE_STEPS,
} from "@/modules/management/bookings/booking-next-action";
import {
  bookingWorkflowPhase,
  bookingWorkflowTitles,
} from "@/modules/management/bookings/booking-workflow";

import { BookingRentalProgress } from "@/modules/management/bookings/components/BookingRentalProgress";
import type { BookingRentalStage as Stage } from "@/modules/management/bookings/booking-rental-progress";

function formatDate(value?: string | null, includeTime = true) {
  if (!value || Number.isNaN(new Date(value).getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(includeTime ? "en-PH" : "en-US", {
    dateStyle: "medium",
    ...(includeTime ? { timeStyle: "short" as const } : {}),
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

function Detail({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <div className="min-w-0 py-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 break-words text-sm font-semibold text-foreground">
        {value ?? "—"}
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-border pt-5">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export function BookingStageContent({
  stage,
  booking,
  chargeActions,
}: {
  stage: Stage;
  booking: BookingRecord;
  chargeActions?: ReturnChargeActions;
}) {
  const inspection =
    stage === "outgoing" || stage === "incoming"
      ? booking.inspections?.find(
          (item) => item.type === stage && item.status === "finalized",
        )
      : undefined;
  const handover = booking.telematicsHandover;
  const calibration =
    stage === "calibration" ? bookingCalibrationProgress(booking) : null;
  const checks =
    calibration?.steps ??
    handover?.steps.filter((step) =>
      TELEMATICS_DEVICE_STEPS.includes(step.type),
    ) ??
    [];

  return (
    <div className="space-y-3">
      {inspection ? <VehicleConditionSnapshot inspection={inspection} /> : null}
      {(stage === "outgoing" || stage === "incoming") && !inspection ? (
        <p className="text-sm text-muted-foreground">
          No finalized {stage} inspection.
        </p>
      ) : null}
      {stage === "confirmed" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Detail label="Booking" value={booking.bookingCode} />
          <Detail label="Status" value={booking.adminStatus} />
          <Detail label="Created" value={formatDate(booking.createdAt)} />
          <Detail label="Payment" value={booking.paymentStatus} />
        </div>
      ) : null}
      {stage === "active-rental" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Detail label="Rental status" value={booking.adminStatus} />
          <Detail
            label="Released"
            value={formatDate(handover?.setup?.releasedAt)}
          />
          <Detail
            label="Scheduled start"
            value={formatDate(booking.rentalStartAt)}
          />
          <Detail
            label="Scheduled return"
            value={formatDate(booking.rentalEndAt)}
          />
        </div>
      ) : null}
      {stage === "vehicle-received" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Detail
            label="Scheduled return"
            value={formatDate(booking.rentalEndAt)}
          />
          <Detail
            label="Vehicle received"
            value={formatDate(booking.lateReturn?.vehicleReceivedAt)}
          />
          {booking.lateReturn?.expectedReturnAt ? (
            <Detail
              label="Expected return"
              value={formatDate(booking.lateReturn.expectedReturnAt)}
            />
          ) : null}
        </div>
      ) : null}
      {stage === "returned" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Detail label="Returned" value={formatDate(booking.returnedAt)} />
          <Detail
            label="Return charges finalized"
            value={formatDate(booking.returnChargesFinalizedAt)}
          />
        </div>
      ) : null}
      {stage === "completed" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Detail label="Completed" value={formatDate(booking.completedAt)} />
          <Detail label="Payment" value={booking.paymentStatus} />
        </div>
      ) : null}
      {stage === "handover" ? (
        <>
          <Section title="Handover">
            <div className="grid gap-2 sm:grid-cols-2">
              <Detail
                label="Status"
                value={
                  booking.telematicsHandover?.setup?.status?.replaceAll(
                    "_",
                    " ",
                  ) ?? "Waiting for outgoing inspection"
                }
              />
              <Detail
                label="Started"
                value={formatDate(booking.telematicsHandover?.setup?.startedAt)}
              />
              <Detail
                label="Ready for release"
                value={formatDate(booking.telematicsHandover?.setup?.readyAt)}
              />
            </div>
          </Section>
        </>
      ) : null}
      {stage === "device-setup" || stage === "calibration" ? (
        <Section
          title={
            stage === "calibration"
              ? "Calibration checks"
              : "Device and location checks"
          }
        >
          {calibration?.next ? (
            <p className="text-xs leading-5 text-muted-foreground">
              {calibration.next.type === "stationary_calibration"
                ? "Keep the vehicle parked and the mounted phone still during Stationary."
                : "Supervise one gentle forward start and stop. The app ends capture when it has enough usable readings."}
            </p>
          ) : null}
          {handover ? (
            <div className="grid gap-2">
              {checks.map((step) => (
                <div
                  key={step.type}
                  className="rounded-xl bg-background px-3 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="font-semibold text-foreground">
                      {step.label}
                    </span>
                    <span className="capitalize text-muted-foreground">
                      {step.type === calibration?.next?.type &&
                      step.status === "pending"
                        ? "Up next"
                        : step.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  {step.failureReason ? (
                    <p className="mt-1 text-destructive">
                      {step.failureReason}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Setup progress is unavailable.
            </p>
          )}
        </Section>
      ) : null}
      {stage === "charges" ? (
        <ReturnChargeCards booking={booking} actions={chargeActions} />
      ) : null}
    </div>
  );
}

export function BookingStageDialog({
  stage,
  booking,
  onClose,
}: {
  stage: Stage;
  booking: BookingRecord;
  onClose: () => void;
}) {
  const titles: Record<Stage, string> = {
    confirmed: "Booking Confirmation",
    "active-rental": "Active Rental",
    "vehicle-received": "Vehicle Received",
    returned: "Returned",
    completed: "Completed",
    outgoing: "Outgoing Inspection",
    handover: "Telematics Handover",
    "device-setup": "Device Setup",
    calibration: "Calibration",
    incoming: "Incoming Inspection",
    charges: "Return Charges",
  };
  const icon = ["handover", "device-setup", "calibration"].includes(stage)
    ? Radio
    : stage === "charges"
      ? ReceiptText
      : ClipboardCheck;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent
        width={
          stage === "outgoing" || stage === "incoming" ? "wide" : "default"
        }
      >
        <FormDialogHeader
          title={titles[stage]}
          icon={icon}
          onClose={onClose}
          closeLabel={"Close " + titles[stage]}
        />
        <div className="min-h-0 min-w-0 flex-auto overflow-y-auto overscroll-contain">
          <div className="p-4 sm:p-6">
            <BookingStageContent stage={stage} booking={booking} />
          </div>
        </div>
        <BookingDialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Back to Booking
          </Button>
        </BookingDialogFooter>
      </FormDialogContent>
    </Dialog>
  );
}

export function BookingDetailsDialog({
  open,
  onOpenChange,
  booking,
  onContinue,
  isContinuing = false,
  initialTab = "overview",
  onPaymentReceived,
}: {
  initialTab?: "overview" | "payment";
  onPaymentReceived?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  booking: BookingRecord;
  onContinue: (booking: BookingRecord) => void;
  isContinuing?: boolean;
}) {
  const { user } = useManagementSession();
  const [details, setDetails] = useState<BookingRecord | null>(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [cashPayment, setCashPayment] = useState<
    NonNullable<BookingRecord["cashPayments"]>[number] | null
  >(null);
  const [refundAction, setRefundAction] = useState<"review" | "record" | null>(
    null,
  );
  const [resolveOpen, setResolveOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const bookingId = booking.backendId;

  useEffect(() => {
    if (!open) return;
    let ignore = false;
    void getBooking(bookingId)
      .then((record) => {
        if (!ignore) {
          setDetails(record);
          setError(false);
        }
      })
      .catch(() => {
        if (!ignore) setError(true);
      });
    return () => {
      ignore = true;
    };
  }, [bookingId, open, reload]);

  useEffect(() => {
    if (
      !open ||
      !(
        details?.statusKey === "ongoing" ||
        (details?.statusKey === "confirmed" &&
          ["in_progress", "ready_for_release"].includes(
            details.telematicsSetupStatus ?? "",
          ))
      )
    )
      return;
    let ignore = false;
    const interval = window.setInterval(() => {
      void getBooking(bookingId)
        .then((record) => {
          if (!ignore) setDetails(record);
        })
        .catch(() => undefined);
    }, 5000);
    return () => {
      ignore = true;
      window.clearInterval(interval);
    };
  }, [bookingId, details?.statusKey, details?.telematicsSetupStatus, open]);

  const close = () => {
    setCashPayment(null);
    setRefundAction(null);
    setResolveOpen(false);
    setFollowUpOpen(false);
    setStage(null);
    setDetails(null);
    setError(false);
    onOpenChange(false);
  };
  const currentDetails = details?.backendId === bookingId ? details : null;
  const nextAction = currentDetails ? nextBookingAction(currentDetails) : null;

  if (cashPayment && currentDetails) {
    return (
      <ReceiveCashPaymentDialog
        payment={cashPayment}
        onClose={() => setCashPayment(null)}
        onSaved={() => {
          setCashPayment(null);
          setReload((value) => value + 1);
          onPaymentReceived?.();
        }}
      />
    );
  }

  if (refundAction && currentDetails) {
    const RefundForm =
      refundAction === "review"
        ? CancellationRefundForm
        : RecordCancellationRefundForm;
    return (
      <Dialog
        open
        onOpenChange={(value) => {
          if (!value && !followUpBusy) setRefundAction(null);
        }}
      >
        <FormDialogContent>
          <FormDialogHeader
            title={
              refundAction === "review"
                ? "Review Cancellation Refund"
                : "Record External Refund"
            }
            icon={ReceiptText}
            onClose={() => {
              if (!followUpBusy) setRefundAction(null);
            }}
            closeLabel="Close refund"
          />
          <RefundForm
            booking={currentDetails}
            onCancel={() => setRefundAction(null)}
            onBusyChange={setFollowUpBusy}
            onSaved={(record) => {
              setDetails(record);
              setRefundAction(null);
            }}
          />
        </FormDialogContent>
      </Dialog>
    );
  }

  if (resolveOpen && currentDetails)
    return (
      <Dialog
        open
        onOpenChange={(value) => {
          if (!value && !followUpBusy) setResolveOpen(false);
        }}
      >
        <FormDialogContent
          role="alertdialog"
          aria-describedby="missed-start-confirmation"
        >
          <FormDialogHeader
            title="Resolve Missed Start"
            icon={ReceiptText}
            onClose={() => {
              if (!followUpBusy) setResolveOpen(false);
            }}
            closeLabel="Close resolution"
          />
          <ResolveMissedStartForm
            booking={currentDetails}
            onCancel={() => setResolveOpen(false)}
            onBusyChange={setFollowUpBusy}
            onSaved={(record) => {
              setDetails(record);
              setResolveOpen(false);
            }}
          />
        </FormDialogContent>
      </Dialog>
    );

  if (followUpOpen && currentDetails)
    return (
      <Dialog
        open
        onOpenChange={(value) => {
          if (!value && !followUpBusy) setFollowUpOpen(false);
        }}
      >
        <FormDialogContent>
          <FormDialogHeader
            title="Return Follow-up"
            icon={ReceiptText}
            onClose={() => {
              if (!followUpBusy) setFollowUpOpen(false);
            }}
            closeLabel="Close follow-up"
          />
          <ReturnFollowUpForm
            booking={currentDetails}
            onCancel={() => setFollowUpOpen(false)}
            onBusyChange={setFollowUpBusy}
            onSaved={(record) => {
              setDetails(record);
              setFollowUpOpen(false);
            }}
          />
        </FormDialogContent>
      </Dialog>
    );

  return (
    <>
      <Dialog
        open={open && stage === null}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        <FormDialogContent width="wide">
          <FormDialogHeader
            title="View Booking"
            icon={Car}
            onClose={close}
            closeLabel="Close booking details"
          />
          {!currentDetails && !error ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Loading booking details...
            </p>
          ) : null}
          {error ? (
            <div className="space-y-3 p-6 text-center">
              <p role="alert" className="text-sm text-destructive">
                Booking details could not be loaded.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError(false);
                  setReload((value) => value + 1);
                }}
              >
                Retry Loading
              </Button>
            </div>
          ) : null}
          {currentDetails ? (
            <Tabs
              defaultValue={initialTab}
              className="min-h-0 flex-auto gap-0 overflow-hidden"
            >
              <div className="shrink-0 space-y-3 border-b border-border p-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="font-semibold text-foreground">
                    {currentDetails.bookingCode}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                    <span>
                      Booking:{" "}
                      <span className="font-medium text-foreground">
                        {currentDetails.adminStatus}
                      </span>
                    </span>
                    <span>
                      Payment:{" "}
                      <span className="font-medium text-foreground">
                        {currentDetails.paymentStatus}
                      </span>
                    </span>
                  </div>
                </div>
                <TabsList aria-label="Booking details">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="rental">Rental</TabsTrigger>
                  <TabsTrigger value="payment">Payment</TabsTrigger>
                </TabsList>
              </div>
              <TabsContent
                value="overview"
                className="min-h-0 flex-auto overflow-y-auto overscroll-contain"
              >
                <div className="space-y-4 p-4 sm:p-6">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Detail
                      label="Customer"
                      value={currentDetails.customer?.name}
                    />
                    <Detail
                      label="Vehicle"
                      value={[
                        currentDetails.brand,
                        currentDetails.vehicleName,
                        currentDetails.model,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    />
                  </div>
                  {currentDetails.lateReturn ? (
                    <div className="border-t border-border pt-5">
                      <LateReturnSummary
                        booking={currentDetails}
                        showAttention={
                          ![
                            "awaiting_settlement",
                            "ready_to_complete",
                          ].includes(currentDetails.attention?.key ?? "")
                        }
                      />
                    </div>
                  ) : null}
                  {currentDetails.statusKey === "ongoing" &&
                  !currentDetails.lateReturn?.vehicleReceivedAt ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setFollowUpOpen(true)}
                    >
                      Record Return Follow-up
                    </Button>
                  ) : null}
                  {currentDetails.attention?.key === "not_started" ? (
                    <p className="rounded-xl border border-warning-border bg-warning-surface p-3 text-xs">
                      The scheduled period ended without release. Check the
                      customer and release records, then resolve the booking
                      with a reason.{" "}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={() => setResolveOpen(true)}
                      >
                        Resolve Missed Start
                      </Button>
                    </p>
                  ) : null}
                  <Section title="Rental progress">
                    <BookingRentalProgress
                      booking={currentDetails}
                      onView={setStage}
                    />
                    {["cancelled", "rejected", "no_show"].includes(
                      currentDetails.statusKey,
                    ) ? (
                      <p className="text-xs text-muted-foreground">
                        Booking {currentDetails.adminStatus.toLowerCase()}.
                      </p>
                    ) : null}
                  </Section>
                </div>
              </TabsContent>
              <TabsContent
                value="rental"
                className="min-h-0 flex-auto overflow-y-auto overscroll-contain"
              >
                <div className="space-y-4 p-4 sm:p-6">
                  <Section title="Booking">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Detail
                        label="Status"
                        value={currentDetails.adminStatus}
                      />
                      <Detail
                        label="Payment status"
                        value={currentDetails.paymentStatus}
                      />
                      <Detail
                        label="Booking type"
                        value={currentDetails.bookingType}
                      />
                      <Detail
                        label="Pickup type"
                        value={
                          currentDetails.pickupLocationType === "delivery"
                            ? "Delivery"
                            : "Shop pickup"
                        }
                      />
                      <Detail
                        label="Pickup location"
                        value={currentDetails.pickupLocation}
                      />
                      <Detail
                        label="Return location"
                        value={currentDetails.returnLocation}
                      />
                      <Detail
                        label="Rental start"
                        value={formatDate(currentDetails.rentalStartAt)}
                      />
                      <Detail
                        label="Rental end"
                        value={formatDate(currentDetails.rentalEndAt)}
                      />
                      <Detail
                        label="Duration"
                        value={currentDetails.durationDays + " day(s)"}
                      />
                      <Detail
                        label="Booking notes"
                        value={currentDetails.notes || "None"}
                      />
                    </div>
                    {currentDetails.deliveryLocation && (
                      <div className="mt-3 space-y-2">
                        <Button asChild variant="outline">
                          <a
                            target="_blank"
                            rel="noopener noreferrer"
                            href={`https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: currentDetails.deliveryLocation.point ? `${currentDetails.deliveryLocation.point.latitude},${currentDetails.deliveryLocation.point.longitude}` : currentDetails.deliveryLocation.address, ...(!currentDetails.deliveryLocation.point && currentDetails.deliveryLocation.placeId ? { query_place_id: currentDetails.deliveryLocation.placeId } : {}) })}`}
                          >
                            View Delivery Point
                          </a>
                        </Button>
                        {!currentDetails.deliveryLocation.point && (
                          <p className="text-xs text-muted-foreground">
                            The saved map point expired. Reconfirm it using the
                            customer address before delivery.
                          </p>
                        )}
                      </div>
                    )}
                  </Section>
                  <Section title="Customer and vehicle">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Detail
                        label="Customer"
                        value={currentDetails.customer?.name}
                      />
                      <Detail
                        label="Email"
                        value={currentDetails.customer?.email}
                      />
                      <Detail
                        label="Phone"
                        value={currentDetails.customer?.phoneNumber}
                      />
                      <Detail
                        label="Member since"
                        value={formatDate(
                          currentDetails.customer?.createdAt,
                          false,
                        )}
                      />
                      <Detail
                        label="Vehicle"
                        value={[
                          currentDetails.brand,
                          currentDetails.vehicleName,
                          currentDetails.model,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      />
                      <Detail
                        label="Transmission"
                        value={currentDetails.transmission}
                      />
                      <Detail label="Fuel" value={currentDetails.fuelType} />
                      <Detail label="Seats" value={currentDetails.seats} />
                      {currentDetails.driverOption === "owners_driver" ? (
                        <Detail
                          label="Assigned Driver"
                          value={
                            currentDetails.assignedDriver?.name ??
                            "Not assigned"
                          }
                        />
                      ) : null}
                      {currentDetails.assignedDriver?.email ? (
                        <Detail
                          label="Driver email"
                          value={currentDetails.assignedDriver.email}
                        />
                      ) : null}
                      {currentDetails.driverOption === "owners_driver" &&
                      currentDetails.assignedDriver ? (
                        <Detail
                          label="Driver phone"
                          value={currentDetails.assignedDriver.phoneNumber}
                        />
                      ) : null}
                    </div>
                  </Section>
                  {currentDetails.adminNotes ? (
                    <Section title="Staff notes">
                      <p className="whitespace-pre-wrap text-xs text-foreground">
                        {currentDetails.adminNotes}
                      </p>
                    </Section>
                  ) : null}
                </div>
              </TabsContent>
              <TabsContent
                value="payment"
                className="min-h-0 flex-auto overflow-y-auto overscroll-contain"
              >
                <div className="space-y-4 p-4 sm:p-6">
                  <BookingPaymentBreakdown booking={currentDetails} />
                  {currentDetails.cashPayments?.length ? (
                    <Section title="Cash payments">
                      <div className="space-y-3">
                        {currentDetails.cashPayments.map((payment) => (
                          <div
                            key={payment.id}
                            className="flex flex-col gap-3 rounded-xl border border-border p-3 sm:flex-row sm:items-start sm:justify-between"
                          >
                            <div className="min-w-0 sm:flex-1">
                              <p className="break-words text-sm font-semibold">
                                {payment.payerName} —{" "}
                                {formatPhilippinePeso(payment.amount)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {payment.purpose === "down_payment"
                                  ? "50% down payment"
                                  : payment.purpose === "driver_outstanding"
                                    ? "Driver charges"
                                    : payment.purpose === "full_payment"
                                      ? "Full payment"
                                      : "Remaining balance"}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-1 self-end text-right sm:self-start">
                              {payment.status === "completed" ? (
                                <p className="text-xs text-muted-foreground">
                                  Received
                                </p>
                              ) : payment.status === "abandoned" ? (
                                <p className="text-xs text-muted-foreground">
                                  Cancelled
                                </p>
                              ) : null}
                              {payment.receivedAt ? (
                                <p className="text-xs text-muted-foreground">
                                  {formatDate(payment.receivedAt)}
                                </p>
                              ) : null}
                              {payment.status === "pending" &&
                              (payment.purpose === "driver_outstanding" ||
                                [
                                  "pending",
                                  "confirmed",
                                  "ongoing",
                                  "returned",
                                ].includes(currentDetails.statusKey)) &&
                              user?.permissions?.includes("manage bookings") ? (
                                <Button
                                  type="button"
                                  onClick={() => setCashPayment(payment)}
                                >
                                  Receive cash payment
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    </Section>
                  ) : null}
                  {currentDetails.cancellation ? (
                    <Section
                      title={
                        currentDetails.cancellation.kind === "no_show"
                          ? "No-show"
                          : currentDetails.cancellation.kind ===
                              "customer_unpaid"
                            ? "Cancellation"
                            : "Cancellation and refund"
                      }
                    >
                      <div className="grid gap-2 sm:grid-cols-2">
                        {currentDetails.cancellation.kind !== "no_show" ? (
                          <Detail
                            label="Cancellation type"
                            value={
                              currentDetails.cancellation.kind ===
                              "customer_unpaid"
                                ? "Customer (unpaid)"
                                : currentDetails.cancellation.kind.replaceAll(
                                    "_",
                                    " ",
                                  )
                            }
                          />
                        ) : null}
                        <Detail
                          label="Reason"
                          value={currentDetails.cancellation.reason}
                        />
                        {currentDetails.cancellation.kind === "no_show" ? (
                          <Detail label="Refund" value="Not refundable" />
                        ) : currentDetails.cancellation.kind !==
                          "customer_unpaid" ? (
                          <>
                            <Detail
                              label="Refund status"
                              value={currentDetails.cancellation.refundStatus.replaceAll(
                                "_",
                                " ",
                              )}
                            />
                            <Detail
                              label="Approved refund"
                              value={
                                currentDetails.cancellation.refundAmount ===
                                null
                                  ? "Pending review"
                                  : formatPhilippinePeso(
                                      currentDetails.cancellation.refundAmount,
                                    )
                              }
                            />
                            <Detail
                              label="Decision reason"
                              value={currentDetails.cancellation.refundReason}
                            />
                            <Detail
                              label="Money returned"
                              value={formatDate(
                                currentDetails.cancellation.refundedAt,
                              )}
                            />
                          </>
                        ) : null}
                      </div>
                      {currentDetails.canReviewCancellationRefund &&
                      currentDetails.cancellation.refundStatus ===
                        "pending_review" ? (
                        <Button
                          type="button"
                          onClick={() => setRefundAction("review")}
                        >
                          Review Refund
                        </Button>
                      ) : null}
                      {currentDetails.canReviewCancellationRefund &&
                      currentDetails.cancellation.refundStatus ===
                        "approved" ? (
                        <Button
                          type="button"
                          onClick={() => setRefundAction("record")}
                        >
                          Record Money Returned
                        </Button>
                      ) : null}
                    </Section>
                  ) : null}
                </div>
              </TabsContent>
            </Tabs>
          ) : null}
          <BookingDialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Close
            </Button>
            {nextAction && currentDetails && !error ? (
              <Button
                type="button"
                disabled={isContinuing}
                onClick={() => onContinue(currentDetails)}
              >
                {isContinuing
                  ? "Loading..."
                  : bookingWorkflowTitles[bookingWorkflowPhase(nextAction)]}
              </Button>
            ) : null}
          </BookingDialogFooter>
        </FormDialogContent>
      </Dialog>
      {stage && currentDetails ? (
        <BookingStageDialog
          stage={stage}
          booking={currentDetails}
          onClose={() => setStage(null)}
        />
      ) : null}
    </>
  );
}
