"use client";

import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BookingRecord } from "@/services/booking";
import { bookingRentalProgress, currentBookingRentalStage, type BookingRentalStage } from "../booking-rental-progress";

export function BookingRentalProgress({ booking, onView }: {
  booking: BookingRecord;
  onView: (stage: BookingRentalStage) => void;
}) {
  const steps = bookingRentalProgress(booking);
  const current = currentBookingRentalStage(booking, steps);
  const viewport = useRef<HTMLDivElement>(null);
  const currentButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const container = viewport.current;
    const button = currentButton.current;
    if (!container || !button) return;
    const offset = button.getBoundingClientRect().left - container.getBoundingClientRect().left;
    container.scrollLeft += offset - (container.clientWidth - button.clientWidth) / 2;
  }, [current]);

  return <div ref={viewport} className="overflow-x-auto overscroll-x-contain py-2">
    <ol aria-label="Rental progress" className="flex w-full" style={{ minWidth: steps.length * 76 }}>
      {steps.map((step, index) => {
        const isCurrent = step.stage === current;
        const previousDone = index > 0 && steps[index - 1].done && step.done;
        const nextDone = index < steps.length - 1 && step.done && steps[index + 1].done;
        return <li key={step.stage} className="relative flex min-w-0 flex-1 flex-col items-center gap-2 px-1 text-center">
          {index > 0 ? <span aria-hidden="true" className={cn("absolute left-0 right-[calc(50%_+_1.375rem)] top-[calc(1.375rem_-_1px)] h-0.5", previousDone ? "bg-primary" : "bg-border")} /> : null}
          {index < steps.length - 1 ? <span aria-hidden="true" className={cn("absolute left-[calc(50%_+_1.375rem)] right-0 top-[calc(1.375rem_-_1px)] h-0.5", nextDone ? "bg-primary" : "bg-border")} /> : null}
          <Button
            ref={isCurrent ? currentButton : undefined}
            type="button" variant={step.done ? "default" : "outline"} size="icon"
            aria-label={`View ${step.label}, ${step.done ? "complete" : "pending"}`}
            aria-current={isCurrent ? "step" : undefined}
            onClick={() => onView(step.stage)}
            className={cn("relative z-10 size-11 shrink-0 rounded-full border-2 border-border bg-surface text-sm font-semibold text-muted-foreground shadow-none hover:border-primary hover:bg-muted hover:text-primary",
              step.done && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
              isCurrent && "ring-4 ring-primary/15 ring-offset-2 ring-offset-surface")}
          >
            {step.done ? <Check className="size-4" aria-hidden="true" /> : <span aria-hidden="true">{index + 1}</span>}
          </Button>
          <span className={cn("text-xs leading-4 text-muted-foreground", (step.done || isCurrent) && "font-medium text-foreground")}>{step.label}</span>
        </li>;
      })}
    </ol>
  </div>;
}
