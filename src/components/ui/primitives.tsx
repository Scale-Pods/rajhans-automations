import Link from "next/link";
import type { ReactNode } from "react";

export type Tone = "good" | "warn" | "bad" | "info" | "neutral";

const TONES: Record<Tone, string> = {
  good: "bg-brand-soft text-brand-strong",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  info: "bg-info-soft text-info",
  neutral: "bg-canvas text-muted border border-line",
};

const STATUS: Record<string, Tone> = {
  Ready: "good", Dispatched: "neutral", Complete: "good", Passed: "good", Sufficient: "good", Paid: "good", Matched: "good",
  Approved: "good", Responded: "good", Received: "good", Won: "good", Completed: "good", Active: "good", Present: "good",
  "At Risk": "bad", Overdue: "bad", "Critical Shortfall": "bad", Rejected: "bad", Lost: "bad", Hold: "bad", "On Hold": "bad", High: "bad", Absent: "bad",
  "Due Today": "warn", "Procurement Required": "warn", "PO Pending Receipt": "warn", "Pending Approval": "warn", "Awaiting Reply": "warn",
  Partial: "warn", Pending: "warn", "Below Reorder": "warn", "On Notice": "warn", "On leave": "warn",
  "In Production": "info", "In Progress": "info", "In Transit": "info", "Draft Ready": "info", New: "info", Running: "info",
  "Due This Week": "info", Quoted: "info", Negotiation: "info", Qualified: "info", Probation: "info",
};

export function Badge({ children, tone }: { children: string; tone?: Tone }) {
  const t = tone ?? STATUS[children] ?? "neutral";
  return <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[11.5px] font-bold ${TONES[t]}`}>{children}</span>;
}

export function PageHeader({ title, description, actions, back }: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {back && <Link href={back.href} className="link text-[12.5px]">← {back.label}</Link>}
        <h1 className="text-[21px] font-extrabold leading-tight">{title}</h1>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, actions, children, className = "", flush }: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <header className="panel-head">
          <h2 className="panel-title">{title}</h2>
          {actions}
        </header>
      )}
      {/* flush panels hold tables, which scroll inside the panel on narrow screens */}
      <div className={flush ? "relative overflow-x-auto" : "p-4"}>{children}</div>
    </section>
  );
}

export type StatItem = { label: string; value: ReactNode; note?: ReactNode; href?: string; tone?: "bad" | "warn" | "good" };

/** A ruled strip of figures, like a ledger header. */
export function Stats({ items, columns = 4 }: { items: StatItem[]; columns?: 3 | 4 | 5 | 6 }) {
  const grid = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-3 2xl:grid-cols-6" }[columns];
  return (
    <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line ${grid}`}>
      {items.map((s) => {
        const body = (
          <>
            <div className="text-[12px] font-semibold text-muted">{s.label}</div>
            <div className={`mt-0.5 text-[24px] font-extrabold leading-tight tabular-nums ${s.tone === "bad" ? "text-bad" : s.tone === "warn" ? "text-warn" : s.tone === "good" ? "text-brand-strong" : "text-ink"}`}>{s.value}</div>
            {s.note && <div className="mt-0.5 text-[11.5px] text-muted">{s.note}</div>}
          </>
        );
        return s.href ? (
          <Link key={s.label} href={s.href} className="bg-white px-4 py-3 hover:bg-brand-soft/50">{body}</Link>
        ) : (
          <div key={s.label} className="bg-white px-4 py-3">{body}</div>
        );
      })}
      {/* keeps the ruled background from showing through an uneven last row */}
      {items.length % 2 === 1 && <div className="bg-white lg:hidden" />}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-10 text-center text-[13px] text-muted">{children}</div>;
}

export function Details({ items, columns = 2 }: { items: [string, ReactNode][]; columns?: 1 | 2 | 3 | 4 }) {
  const grid = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[columns];
  return (
    <dl className={`grid grid-cols-1 gap-x-6 gap-y-3 ${grid}`}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11.5px] font-semibold text-muted">{k}</dt>
          <dd className="mt-0.5 break-words font-semibold text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Progress({ value, tone = "good" }: { value: number; tone?: "good" | "warn" | "bad" }) {
  const colour = tone === "bad" ? "bg-bad" : tone === "warn" ? "bg-[#c8851a]" : "bg-brand";
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${colour}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-2 h-6 w-52" />
      <div className="skeleton mb-5 h-4 w-80 max-w-full" />
      <div className="skeleton mb-4 h-24 w-full" />
      <div className="skeleton h-96 w-full" />
    </div>
  );
}
