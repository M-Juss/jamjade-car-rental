"use client";

import { forwardRef, useId, useState } from "react";
import { CalendarDays, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SelectWithLabel } from "./SelectWithLabel";
import { startOfMonth } from "date-fns";
import { cn } from "@/lib/utils";
import { pickerDate, pickerDateInBounds, pickerDateKey, pickerToday, pickerValueLabel, pickerValueParts } from "@/lib/date-picker";

export type DatePickerProps = {
  id?: string;
  name?: string;
  value: string;
  onValueChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  required?: boolean;
  min?: string;
  max?: string;
  includeTime?: boolean;
  showSeconds?: boolean;
  invalid?: boolean;
  clearable?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
};

const clockOptions = (count: number) => Array.from({ length: count }, (_, i) => ({ value: String(i).padStart(2, "0"), label: String(i).padStart(2, "0") }));
const hours = clockOptions(24);
const minutes = clockOptions(60);

export const DatePicker = forwardRef<HTMLButtonElement, DatePickerProps>(function DatePicker({
  id, name, value, onValueChange, onBlur, disabled = false, required = false, min, max,
  includeTime = false, showSeconds = false, invalid = false, clearable = true, placeholder,
  className, "aria-label": ariaLabel = "Choose date", "aria-describedby": describedBy,
}, ref) {
  const timeId = useId();
  const valueId = `${timeId}-value`;
  const initialMonth = () => {
    const date = pickerDate(value.split("T")[0]) ?? pickerToday();
    const first = pickerDate(min?.slice(0, 10));
    const last = pickerDate(max?.slice(0, 10));
    return startOfMonth(first && date < first ? first : last && date > last ? last : date);
  };
  const [month, setMonth] = useState<Date>(initialMonth);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => pickerValueParts(value));
  const label = pickerValueLabel(value, includeTime, showSeconds);
  const today = pickerDateKey(pickerToday());
  const close = () => { setOpen(false); onBlur?.(); };
  const commit = (next: string) => { onValueChange(next); close(); };
  const select = (date: Date) => {
    const next = pickerDateKey(date);
    setMonth(startOfMonth(date));
    if (includeTime) setDraft(current => ({ ...current, date: next }));
    else commit(next);
  };
  return <Popover open={open} onOpenChange={next => {
    if (next) { setDraft(pickerValueParts(value)); setMonth(initialMonth()); }
    else onBlur?.();
    setOpen(next);
  }}>
    <PopoverTrigger asChild>
      <Button ref={ref} id={id} name={name} type="button" variant="outline" disabled={disabled}
        onBlur={onBlur}
        aria-label={ariaLabel} aria-describedby={[valueId, describedBy].filter(Boolean).join(" ")} aria-invalid={invalid} aria-required={required}
        className={cn("h-11 w-full min-w-0 justify-between rounded-lg border-input bg-surface px-3 text-left text-base font-normal text-foreground shadow-none hover:bg-surface focus-visible:ring-1 focus-visible:ring-primary sm:text-sm", !label && "text-subtle-foreground", invalid && "border-destructive focus-visible:ring-destructive/30", className)}>
        <span id={valueId} className="min-w-0 flex-1 truncate">{label || placeholder || (includeTime ? "Select date and time" : "Select date")}</span>
        <CalendarDays className="shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" sideOffset={8} className="w-[22rem] rounded-2xl border border-border bg-surface p-3 shadow-dialog ring-0">
      <Calendar month={month} onMonthChange={setMonth} selected={pickerDate((includeTime ? draft.date : value).slice(0, 10))} onSelect={select} min={pickerDate(min?.slice(0, 10))} max={pickerDate(max?.slice(0, 10))} label={ariaLabel} />
      {includeTime && <div className="mt-3 space-y-2 border-t border-border pt-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground"><Clock3 className="size-3.5 text-muted-foreground" aria-hidden="true" />Time</p>
        <div className={cn("grid gap-2", showSeconds ? "grid-cols-3" : "grid-cols-2")}>
          <SelectWithLabel id={`${timeId}-hour`} label="Hour" value={draft.hour} onValueChange={hour => setDraft(current => ({ ...current, hour }))} options={hours} triggerClassName="bg-background" />
          <SelectWithLabel id={`${timeId}-minute`} label="Minute" value={draft.minute} onValueChange={minute => setDraft(current => ({ ...current, minute }))} options={minutes} triggerClassName="bg-background" />
          {showSeconds && <SelectWithLabel id={`${timeId}-second`} label="Second" value={draft.second} onValueChange={second => setDraft(current => ({ ...current, second }))} options={minutes} triggerClassName="bg-background" />}
        </div>
      </div>}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
        {clearable && <Button type="button" variant="ghost" size="sm" disabled={!value} onClick={() => commit("")}>Clear</Button>}
        <Button type="button" variant="outline" size="sm" disabled={!pickerDateInBounds(today, min, max)} onClick={() => select(pickerToday())}>Today</Button>
        {includeTime && <Button type="button" size="sm" disabled={!pickerDateInBounds(draft.date, min, max)} onClick={() => commit(`${draft.date}T${draft.hour}:${draft.minute}${showSeconds ? `:${draft.second}` : ""}`)}>Apply</Button>}
      </div>
    </PopoverContent>
  </Popover>;
});

type DatePickerWithLabelProps = DatePickerProps & {
  id: string;
  label: string;
  error?: string;
  wrapperClassName?: string;
};

export const DatePickerWithLabel = forwardRef<HTMLButtonElement, DatePickerWithLabelProps>(function DatePickerWithLabel({ id, label, error, required, wrapperClassName, ...props }, ref) {
  const errorId = `${id}-error`;
  return <div className={cn("grid w-full min-w-0 grid-cols-1 gap-1.5", wrapperClassName)}>
    <Label htmlFor={id} className="text-xs font-medium text-subtle-foreground">{label}{required && <span className="ml-0.5 text-destructive">*</span>}</Label>
    <DatePicker {...props} ref={ref} id={id} required={required} invalid={Boolean(error)} aria-label={label} aria-describedby={error ? errorId : undefined} />
    {error && <p id={errorId} className="text-xs font-medium leading-tight text-destructive">{error}</p>}
  </div>;
});
