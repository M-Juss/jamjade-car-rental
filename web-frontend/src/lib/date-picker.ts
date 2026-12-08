import { TZDate } from "react-day-picker";

export const PICKER_TIME_ZONE = "Asia/Manila";

export function pickerDate(value?: string): TZDate | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return undefined;
  const [, year, month, day] = match.map(Number);
  const date = new TZDate(year, month - 1, day, 12, PICKER_TIME_ZONE);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

export function pickerDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PICKER_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find(item => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function pickerToday() {
  return pickerDate(pickerDateKey(new Date()))!;
}

export function pickerValueParts(value: string) {
  const [date = "", time = ""] = value.split("T");
  const [hour = "00", minute = "00", second = "00"] = (time || "00:00:00").split(":");
  return { date, hour, minute, second };
}

export function pickerValueLabel(value: string, includeTime: boolean, showSeconds: boolean) {
  if (!value) return "";
  const date = includeTime ? new Date(`${value}+08:00`) : pickerDate(value);
  if (!date || !Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: PICKER_TIME_ZONE, month: "short", day: "numeric", year: "numeric",
    ...(includeTime ? { hour: "numeric", minute: "2-digit", hour12: true, ...(showSeconds ? { second: "2-digit" } : {}) } : {}),
  }).format(date);
}

export function pickerDateInBounds(value: string, min?: string, max?: string) {
  return Boolean(pickerDate(value)) && (!min || value >= min.slice(0, 10)) && (!max || value <= max.slice(0, 10));
}
