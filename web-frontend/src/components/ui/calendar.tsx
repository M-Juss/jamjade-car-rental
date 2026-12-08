"use client";

import { addMonths, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker, type Matcher } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { SelectControl } from "@/components/common/forms/SelectControl";
import { PICKER_TIME_ZONE, pickerToday } from "@/lib/date-picker";

const months = Array.from({ length: 12 }, (_, value) => ({
  value: String(value), label: new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, value, 1))),
}));

export function Calendar({ selected, onSelect, month, onMonthChange, min, max, label = "Choose date" }: {
  selected?: Date;
  onSelect: (date: Date) => void;
  month: Date;
  onMonthChange: (date: Date) => void;
  min?: Date;
  max?: Date;
  label?: string;
}) {
  const today = pickerToday();
  const firstMonth = min ? startOfMonth(min) : undefined;
  const lastMonth = max ? startOfMonth(max) : undefined;
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  const firstYear = min?.getFullYear() ?? Math.min(today.getFullYear() - 100, month.getFullYear());
  const lastYear = max?.getFullYear() ?? Math.max(today.getFullYear() + 20, month.getFullYear());
  const years = Array.from({ length: Math.max(0, lastYear - firstYear + 1) }, (_, i) => ({ value: String(firstYear + i), label: String(firstYear + i) }));
  const disabled: Matcher[] = [...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])];
  const changeMonth = (date: Date) => onMonthChange(firstMonth && date < firstMonth ? firstMonth : lastMonth && date > lastMonth ? lastMonth : date);

  return <div className="w-full space-y-2">
    <div className="flex items-center gap-1">
      <Button type="button" variant="outline" size="icon" className="size-9 shrink-0 rounded-lg" aria-label="Previous month" disabled={Boolean(firstMonth && previous < firstMonth)} onClick={() => changeMonth(previous)}><ChevronLeft /></Button>
      <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
        <SelectControl height="compact" ariaLabel="Calendar month" value={String(month.getMonth())} onValueChange={value => changeMonth(addMonths(month, Number(value) - month.getMonth()))} options={months.map(item => ({ ...item, disabled: Boolean(firstMonth && addMonths(month, Number(item.value) - month.getMonth()) < firstMonth || lastMonth && addMonths(month, Number(item.value) - month.getMonth()) > lastMonth) }))} triggerClassName="w-auto min-w-0 flex-1 border-transparent bg-background px-2 font-semibold" />
        <SelectControl height="compact" ariaLabel="Calendar year" value={String(month.getFullYear())} onValueChange={value => changeMonth(addMonths(month, (Number(value) - month.getFullYear()) * 12))} options={years} triggerClassName="w-20 shrink-0 border-transparent bg-background px-2 font-semibold" />
      </div>
      <Button type="button" variant="outline" size="icon" className="size-9 shrink-0 rounded-lg" aria-label="Next month" disabled={Boolean(lastMonth && next > lastMonth)} onClick={() => changeMonth(next)}><ChevronRight /></Button>
    </div>
    <DayPicker
      mode="single" required selected={selected} onSelect={onSelect}
      month={month} onMonthChange={changeMonth} timeZone={PICKER_TIME_ZONE}
      today={today} startMonth={firstMonth} endMonth={lastMonth} disabled={disabled}
      hideNavigation showOutsideDays fixedWeeks autoFocus aria-label={label}
      classNames={{
        root: "w-full", months: "w-full", month: "w-full", month_caption: "sr-only",
        month_grid: "w-full table-fixed border-collapse", weekdays: "border-b border-border",
        weekday: "pb-2 text-center text-xs font-medium text-muted-foreground",
        week: "w-full", day: "p-0.5 text-center align-middle",
        day_button: "flex aspect-square min-h-9 w-full items-center justify-center rounded-lg text-sm font-medium text-foreground transition-colors hover:bg-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-not-allowed",
        selected: "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary/90",
        today: "[&>button]:ring-1 [&>button]:ring-inset [&>button]:ring-primary/50",
        outside: "opacity-40", disabled: "opacity-30", hidden: "invisible",
      }}
    />
  </div>;
}
