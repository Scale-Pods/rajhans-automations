"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { RankBars, TimeChart } from "@/components/ui/charts";
import { DataTable } from "@/components/ui/data-table";
import { dateFilter, DateRangeFilter } from "@/components/ui/date-picker";
import { Badge, Empty, PageHeader, Panel, Stats, type StatItem } from "@/components/ui/primitives";
import { fmtDay, fmtLong, inRange } from "@/lib/dates";
import type { Alert, Recommendation } from "@/lib/domain";
import { compactRupees, kg, num, rupees, tonnes } from "@/lib/format";
import { bucketise } from "./series";

type Delivery = { key: string; orderId: string; customer: string; alloy: string; product: string; qty: number; ready: number; date: string; state: string };
type Due = { id: string; party: string; due: string; amount: number };
type Money = { kpis: { total: number; dueToday: number; dueWeek: number; overdue: number; overdueParties: number }; rows: Due[] };

type Props = {
  roleSummary: string;
  alerts: Alert[];
  alertCount: number;
  orderKpis: { open: number; dueToday: number; dueWeek: number; inProduction: number; overdue: number } | null;
  dispatch: { readyToday: number; readyTomorrow: number; readyLater: number; pending: number; atRisk: number; overdue: number } | null;
  attention: Delivery[] | null;
  upcoming: Delivery[] | null;
  recent: { id: string; customer: string; alloy: string; product: string; qty: number; booked: string; due: string; status: string }[] | null;
  requirements: {
    materials: { alloy: string; stock: number; required: number; shortfall: number; status: string }[];
    recommendations: Recommendation[];
    jobsToApprove: number;
    output: { date: string; kg: number }[];
  } | null;
  procurement: { shortfalls: number; shortfallKg: number; inTransit: number; toApprove: number } | null;
  collections: Money | null;
  payables: Money | null;
  sales: {
    awaiting: number; needsReply: number; approvals: number; followUpsDue: number; openPipeline: number;
    queue: { id: string; company: string; subject: string; status: string; received: string }[];
  } | null;
  people: { headcount: number; present: number; absent: number; onLeave: number; pendingLeave: number; byDepartment: { name: string; present: number; total: number }[] } | null;
};

const DOT = { bad: "bg-bad", warn: "bg-[#c8851a]", info: "bg-info" };

function Question({ n, title, href, children }: { n: number; title: string; href: string; children: React.ReactNode }) {
  return (
    <section className="panel flex flex-col">
      <header className="panel-head">
        <h2 className="panel-title"><span className="mr-2 inline-block rounded bg-ink px-1.5 text-[11px] leading-5 text-white">{n}</span>{title}</h2>
        <Link href={href} className="link text-[12.5px]">Open</Link>
      </header>
      <div className="flex-1">{children}</div>
    </section>
  );
}

function Rows({ rows, empty }: { rows: { key: string; href: string; title: string; sub: string; right: React.ReactNode }[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.key}>
          <Link href={r.href} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-brand-soft/40">
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-bold text-ink">{r.title}</span>
              <span className="block truncate text-[12px] text-muted">{r.sub}</span>
            </span>
            <span className="shrink-0 text-right">{r.right}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Dashboard(p: Props) {
  const { user, today, canSee } = useApp();
  const [period, setPeriod] = useState(() => dateFilter("All dates", today));
  const [outputPeriod, setOutputPeriod] = useState(() => dateFilter("Last 30 days", today));

  const stats: StatItem[] = [];
  if (p.orderKpis) {
    const k = p.orderKpis;
    stats.push(
      { label: "Open orders", value: num(k.open), href: "/orders" },
      { label: "Due today", value: num(k.dueToday), href: "/orders?due=Today" },
      { label: "Due this week", value: num(k.dueWeek), href: "/orders?due=Next+7+days" },
      { label: "In production", value: num(k.inProduction), href: "/orders?status=In+Production" },
    );
  }
  if (p.dispatch) stats.push({ label: "Dispatch ready today", value: num(p.dispatch.readyToday), href: "/dispatch", tone: "good" });
  if (p.orderKpis) stats.push({ label: "Overdue orders", value: num(p.orderKpis.overdue), href: "/orders?status=Overdue", tone: "bad" });
  if (p.collections) stats.push({ label: "Customer outstanding", value: compactRupees(p.collections.kpis.total), note: `${compactRupees(p.collections.kpis.overdue)} overdue`, href: "/collections" });
  if (p.payables) stats.push({ label: "Supplier payables", value: compactRupees(p.payables.kpis.total), note: `${compactRupees(p.payables.kpis.overdue)} overdue`, href: "/payables" });

  if (user.role === "dispatch" && p.dispatch) {
    stats.push(
      { label: "Ready tomorrow", value: num(p.dispatch.readyTomorrow), href: "/dispatch" },
      { label: "Ready in 2–3 days", value: num(p.dispatch.readyLater), href: "/dispatch" },
    );
  }
  if (user.role === "procurement" && p.procurement) {
    stats.push(
      { label: "Alloys short", value: num(p.procurement.shortfalls), tone: "bad", href: "/materials" },
      { label: "Shortfall quantity", value: kg(p.procurement.shortfallKg), href: "/materials" },
      { label: "Purchase orders inbound", value: num(p.procurement.inTransit), href: "/materials?tab=orders" },
      { label: "Awaiting approval", value: num(p.procurement.toApprove), tone: "warn", href: "/materials?tab=orders" },
    );
  }
  if (user.role === "sales" && p.sales) {
    stats.push(
      { label: "Inquiries to answer", value: num(p.sales.needsReply), tone: "warn", href: "/inquiries" },
      { label: "Open pipeline", value: compactRupees(p.sales.openPipeline), note: "Monthly value", href: "/leads" },
    );
  }
  if (p.people && user.role === "hr") {
    stats.push(
      { label: "Headcount", value: num(p.people.headcount), href: "/hr?tab=employees" },
      { label: "Present today", value: num(p.people.present), tone: "good", href: "/hr?tab=attendance" },
      { label: "Absent / on leave", value: `${p.people.absent} / ${p.people.onLeave}`, href: "/hr?tab=attendance" },
      { label: "Leave to decide", value: num(p.people.pendingLeave), tone: "warn", href: "/hr?tab=leave" },
    );
  }

  const columns = stats.length === 6 ? 6 : stats.length % 4 === 0 ? 4 : stats.length === 5 || stats.length === 10 ? 5 : stats.length % 3 === 0 ? 3 : 4;
  const recent = p.recent?.filter((o) => inRange(o.booked, period.range));
  const output = p.requirements?.output.filter((o) => inRange(o.date, outputPeriod.range)) ?? [];
  const series = bucketise(output, outputPeriod.range, today, (o) => o.date, (o) => o.kg);

  return (
    <>
      <PageHeader title="Control tower" description={`${fmtLong(today)} · ${p.roleSummary}`} />
      {stats.length > 0 && <div className="mb-4"><Stats items={stats} columns={columns} /></div>}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        {p.attention && (
          <Question n={1} title="Which orders need attention today?" href="/orders?status=At+Risk">
            <Rows
              empty="No deliveries are at risk or overdue."
              rows={p.attention.slice(0, 6).map((d) => ({ key: d.key, href: `/orders/${d.orderId}`, title: `${d.orderId} · ${d.customer}`, sub: `${d.alloy} ${d.product} · ${kg(d.qty)} · due ${fmtDay(d.date)}`, right: <Badge>{d.state}</Badge> }))}
            />
          </Question>
        )}
        {p.requirements && (
          <Question n={2} title="What production must happen?" href="/production">
            <ul className="divide-y divide-line">
              {p.requirements.recommendations.map((r) => (
                <li key={r.title}>
                  <Link href={r.href} className="flex gap-2.5 px-4 py-2.5 hover:bg-brand-soft/40">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[r.tone]}`} />
                    <span><span className="block text-[13px] font-bold text-ink">{r.title}</span><span className="block text-[12px] text-muted">{r.detail}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
            {p.requirements.jobsToApprove > 0 && <p className="border-t border-line px-4 py-2 text-[12px] text-muted">{p.requirements.jobsToApprove} proposed job cards are waiting for approval.</p>}
          </Question>
        )}
        {p.upcoming && (
          <Question n={3} title="What can dispatch in the next 2–3 days?" href="/dispatch">
            <Rows
              empty="Nothing is scheduled in the next three days."
              rows={p.upcoming.filter((d) => d.state === "Ready").slice(0, 6).map((d) => ({ key: d.key, href: `/orders/${d.orderId}`, title: `${d.orderId} · ${d.customer}`, sub: `${d.alloy} ${d.product} · ${fmtDay(d.date)}`, right: <span className="text-[13px] font-bold text-brand-strong">{kg(d.ready)}</span> }))}
            />
          </Question>
        )}
        {(p.collections || p.payables) && (
          <Question n={4} title="Which payments move this week?" href={p.collections ? "/collections" : "/payables"}>
            {p.collections && (
              <>
                <p className="border-b border-line bg-canvas px-4 py-1.5 text-[12px] font-bold text-ink">To collect · {rupees(p.collections.kpis.dueWeek)} due, {rupees(p.collections.kpis.overdue)} overdue</p>
                <Rows empty="Nothing to collect this week." rows={p.collections.rows.filter((r) => r.due >= today).slice(0, 3).map((r) => ({ key: r.id, href: `/collections/${r.id}`, title: r.party, sub: `${r.id} · ${r.due === today ? "due today" : `due ${fmtDay(r.due)}`}`, right: <span className="text-[13px] font-bold text-ink">{rupees(r.amount)}</span> }))} />
              </>
            )}
            {p.payables && (
              <>
                <p className="border-y border-line bg-canvas px-4 py-1.5 text-[12px] font-bold text-ink">To pay · {rupees(p.payables.kpis.dueWeek)} due, {rupees(p.payables.kpis.overdue)} overdue</p>
                <Rows empty="Nothing to pay this week." rows={p.payables.rows.filter((r) => r.due >= today).slice(0, 3).map((r) => ({ key: r.id, href: `/payables/${r.id}`, title: r.party, sub: `${r.id} · ${r.due === today ? "due today" : `due ${fmtDay(r.due)}`}`, right: <span className="text-[13px] font-bold text-ink">{rupees(r.amount)}</span> }))} />
              </>
            )}
          </Question>
        )}

        {p.sales && (
          <Panel title="Sales inbox needing action" flush actions={<Link href="/inquiries" className="link text-[12.5px]">Open inbox</Link>}>
            <p className="border-b border-line bg-canvas px-4 py-1.5 text-[12px] text-muted">{p.sales.awaiting} awaiting customer reply · {p.sales.followUpsDue} follow-ups due · {p.sales.approvals} quotations to approve</p>
            <Rows empty="The inbox is clear." rows={p.sales.queue.slice(0, 6).map((i) => ({ key: i.id, href: `/inquiries/${i.id}`, title: i.company, sub: `${i.subject} · ${fmtDay(i.received)}`, right: <Badge>{i.status}</Badge> }))} />
          </Panel>
        )}
        {p.requirements && (
          <Panel title="Material position" flush actions={canSee("materials") ? <Link href="/materials" className="link text-[12.5px]">All materials</Link> : undefined}>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Alloy</th><th className="num">Available</th><th className="num">Required</th><th className="num">Shortfall</th><th>Status</th></tr></thead>
                <tbody>
                  {p.requirements.materials.map((m) => (
                    <tr key={m.alloy}>
                      <td>{canSee("materials") ? <Link className="link" href={`/materials/${m.alloy}`}>{m.alloy}</Link> : <b className="text-ink">{m.alloy}</b>}</td>
                      <td className="num">{num(m.stock)}</td><td className="num">{num(m.required)}</td><td className="num">{m.shortfall ? num(m.shortfall) : "—"}</td>
                      <td><Badge>{m.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
        {p.requirements && p.requirements.output.length > 0 && (
          <Panel title="Extrusion output" actions={<DateRangeFilter label="Period" value={outputPeriod} onChange={setOutputPeriod} today={today} presets={["Last 7 days", "Last 30 days", "Last month", "Last 90 days"]} />}>
            <TimeChart labels={series.labels} series={[{ name: "Output", values: series.values }]} format={tonnes} summary="Extrusion output over the selected period" />
          </Panel>
        )}
        {p.people && (
          <Panel title="Attendance by department today" actions={<Link href="/hr?tab=attendance" className="link text-[12.5px]">Attendance</Link>}>
            <RankBars items={p.people.byDepartment.map((d) => ({ label: d.name, value: Math.round((d.present / d.total) * 100), note: `${d.present} of ${d.total}` }))} format={(v) => `${v}%`} />
          </Panel>
        )}
        {p.alerts.length > 0 && (
          <Panel title="Alerts" flush actions={<Link href="/alerts" className="link text-[12.5px]">All {p.alertCount}</Link>}>
            <ul className="divide-y divide-line">
              {p.alerts.map((a) => (
                <li key={a.id}>
                  <Link href={a.href} className="flex gap-2.5 px-4 py-2.5 hover:bg-brand-soft/40">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[a.tone]}`} />
                    <span><span className="block text-[13px] font-bold text-ink">{a.title}</span><span className="block text-[12px] text-muted">{a.detail}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      {recent && (
        <div className="mt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold">Recent order activity</h2>
            <DateRangeFilter label="Booked" value={period} onChange={setPeriod} today={today} presets={["All dates", "Today", "Last 7 days", "Last 30 days", "This month", "Last month"]} />
          </div>
          <DataTable
            rows={recent}
            rowKey={(r) => r.id}
            href={canSee("orders") ? (r) => `/orders/${r.id}` : undefined}
            pageSize={8}
            columns={[
              { header: "Order", cell: (r) => r.id, value: (r) => r.id },
              { header: "Customer", cell: (r) => r.customer, value: (r) => r.customer },
              { header: "Alloy / product", cell: (r) => `${r.alloy} ${r.product}`, value: (r) => r.alloy },
              { header: "Quantity", cell: (r) => kg(r.qty), value: (r) => r.qty, align: "right" },
              { header: "Booked", cell: (r) => fmtDay(r.booked), value: (r) => r.booked },
              { header: "Next delivery", cell: (r) => fmtDay(r.due), value: (r) => r.due },
              { header: "Status", cell: (r) => <Badge>{r.status}</Badge>, value: (r) => r.status },
            ]}
          />
        </div>
      )}
    </>
  );
}
