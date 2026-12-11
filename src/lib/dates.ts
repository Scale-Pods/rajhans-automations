// All dates are plain "YYYY-MM-DD" strings. The business day is India Standard Time.

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function toUTC(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function fromUTC(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((toUTC(a).getTime() - toUTC(b).getTime()) / 86_400_000);
}

export function isISODate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUTC(toUTC(s)) === s;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function fmtDay(iso: string): string {
  const d = toUTC(iso);
  return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]}`;
}

export function fmtDate(iso: string): string {
  return `${fmtDay(iso)} ${toUTC(iso).getUTCFullYear()}`;
}

export function fmtLong(iso: string): string {
  return `${WEEKDAYS[toUTC(iso).getUTCDay()]}, ${fmtDate(iso)}`;
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
}

export function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function addMonths(iso: string, n: number): string {
  const d = toUTC(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return fromUTC(d);
}

export type Range = { from: string; to: string };

export const PRESETS = [
  "All dates",
  "Today",
  "Next 3 days",
  "Next 7 days",
  "Next 30 days",
  "Last 7 days",
  "Last 30 days",
  "This month",
  "Last month",
  "Last 90 days",
  "Last 12 months",
] as const;
export type Preset = (typeof PRESETS)[number];

export function presetRange(preset: Preset, today: string): Range | null {
  switch (preset) {
    case "All dates":
      return null;
    case "Today":
      return { from: today, to: today };
    case "Next 3 days":
      return { from: today, to: addDays(today, 3) };
    case "Next 7 days":
      return { from: today, to: addDays(today, 6) };
    case "Next 30 days":
      return { from: today, to: addDays(today, 29) };
    case "Last 7 days":
      return { from: addDays(today, -6), to: today };
    case "Last 30 days":
      return { from: addDays(today, -29), to: today };
    case "This month":
      return { from: monthStart(today), to: addDays(addMonths(today, 1), -1) };
    case "Last month":
      return { from: addMonths(today, -1), to: addDays(monthStart(today), -1) };
    case "Last 90 days":
      return { from: addDays(today, -89), to: today };
    case "Last 12 months":
      return { from: addDays(today, -364), to: today };
  }
}

export function inRange(date: string, range: Range | null): boolean {
  return !range || (date >= range.from && date <= range.to);
}
