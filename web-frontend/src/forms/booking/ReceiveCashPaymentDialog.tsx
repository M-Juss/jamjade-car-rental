"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Banknote } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormDialogContent, FormDialogHeader } from "@/components/common/forms/FormDialogLayout";
import { InputWithLabel } from "@/components/common/forms/InputWithLabel";
import { TextAreaWithLabel } from "@/components/common/forms/TextAreaWithLabel";
import { BookingDialogFooter } from "@/modules/management/bookings/components/BookingDialogFooter";
import { receiveCashPayment, type CashPayment } from "@/services/booking";
import { ApiError } from "@/services/http";
import { appToast } from "@/lib/toast";
import { formatPhilippinePeso } from "@/lib/formatters/currency";
import { receiveCashPaymentSchema, type ReceiveCashPaymentValues } from "@/validations/booking/cash-payment";

export function ReceiveCashPaymentDialog({ payment, onClose, onSaved }: {
  payment: CashPayment; onClose: () => void; onSaved: () => void;
}) {
  const form = useForm<ReceiveCashPaymentValues>({ resolver: zodResolver(receiveCashPaymentSchema), defaultValues: { amount: "", notes: "" } });
  const busy = form.formState.isSubmitting;
  const close = () => { if (!busy) onClose(); };
  const save = async (values: ReceiveCashPaymentValues) => {
    if (Math.round(Number(values.amount) * 100) !== Math.round(payment.amount * 100)) {
      form.setError("amount", { message: "Enter the exact cash payment amount." });
      return;
    }
    try {
      await receiveCashPayment(payment.id, values);
      appToast.success("Cash payment received.");
      onSaved();
    } catch (error) {
      const fields = error instanceof ApiError ? error.errors : undefined;
      for (const field of ["amount", "notes"] as const) if (fields?.[field]?.[0]) form.setError(field, { message: fields[field][0] });
      form.setError("root", { message: Object.values(fields ?? {}).flat()[0] ?? "Cash payment could not be recorded. Refresh and try again." });
    }
  };
  return <Dialog open onOpenChange={(open) => { if (!open) close(); }}><FormDialogContent>
    <FormDialogHeader title="Receive cash payment" icon={Banknote} onClose={close} closeDisabled={busy} closeLabel="Close cash payment" />
    <form noValidate className="flex min-h-0 flex-auto flex-col overflow-hidden" onSubmit={form.handleSubmit(save)}>
      <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain"><div className="space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1">
            <p className="break-words text-xs text-muted-foreground">{payment.payerName}</p>
            <p className="text-xs text-muted-foreground">{payment.payerType === "driver" ? "Driver charges" : payment.purpose === "down_payment" ? "50% down payment" : payment.purpose === "full_payment" ? "Full payment" : "Remaining balance"}</p>
          </div>
          <p className="ml-auto shrink-0 text-right text-lg font-semibold tabular-nums">{formatPhilippinePeso(payment.amount)}</p>
        </div>
        <InputWithLabel id="cash-amount" label="Amount received" inputMode="decimal" inputFormat="decimal" required disabled={busy} error={form.formState.errors.amount?.message} {...form.register("amount")} />
        <TextAreaWithLabel id="cash-notes" label="Notes" rows={3} disabled={busy} error={form.formState.errors.notes?.message} {...form.register("notes")} />
        {form.formState.errors.root?.message ? <p role="alert" className="text-xs text-destructive">{form.formState.errors.root.message}</p> : null}
      </div></div>
      <BookingDialogFooter><Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Confirm receipt"}</Button></BookingDialogFooter>
    </form>
  </FormDialogContent></Dialog>;
}
