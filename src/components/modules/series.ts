import { addDays, addMonths, diffDays, fmtDay, monthLabel, monthStart, type Range } from "@/lib/dates";

/** Group dated rows into day, week or month buckets to suit the length of the period. */
export function bucketise<T>(
  rows: T[], range: Range | null, today: string, date: (r: T) => string, ...measures: ((r: T) => number)[]
): { labels: string[]; values: number[]; all: number[][] } {
  const from = range?.from ?? rows.reduce((min, r) => (date(r) < min ? date(r) : min), today);
  const to = range?.to ?? today;
  const days = diffDays(to, from) + 1;
  const unit = days <= 31 ? "day" : days <= 100 ? "week" : "month";
  const keys: string[] = [];
  const labels: string[] = [];
  if (unit === "month") {
    for (let m = monthStart(from); m <= to; m = addMonths(m, 1)) {
      keys.push(m.slice(0, 7));
      labels.push(monthLabel(m.slice(0, 7)));
    }
  } else {
    const step = unit === "week" ? 7 : 1;
    for (let d = from; d <= to; d = addDays(d, step)) {
      keys.push(d);
      labels.push(fmtDay(d));
    }
  }
  const all = measures.map(() => keys.map(() => 0));
  for (const row of rows) {
    const d = date(row);
    if (d < from || d > to) continue;
    const index = unit === "month" ? keys.indexOf(d.slice(0, 7)) : Math.floor(diffDays(d, from) / (unit === "week" ? 7 : 1));
    if (index >= 0 && index < keys.length) measures.forEach((m, k) => (all[k][index] += m(row)));
  }
  return { labels, values: all[0] ?? [], all };
}
