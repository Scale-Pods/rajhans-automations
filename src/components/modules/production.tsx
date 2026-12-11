"use client";

import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { useAssistant } from "@/components/shell/assistant";
import { TimeChart } from "@/components/ui/charts";
import { DataTable, Tabs, type Column } from "@/components/ui/data-table";
import { DatePicker, DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Field, Form, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, Empty, PageHeader, Panel, Progress } from "@/components/ui/primitives";
import { Select, toOptions } from "@/components/ui/select";
import { scheduleJob, setJobStatus } from "@/lib/actions";
import { EXTRUSION_LINES, LINE_CAPACITY, LINES } from "@/lib/catalog";
import { addDays, fmtDay, inRange } from "@/lib/dates";
import type { Recommendation } from "@/lib/domain";
import { kg, num, tonnes } from "@/lib/format";
import type { ProductionJob, ProductionLog } from "@/lib/types";
import { bucketise } from "./series";

type Requirement = { key: string; orderId: string; customer: string; alloy: string; product: string; qty: number; date: string; state: string; scheduled: boolean; priority: string };
type Props = {
  canOpenOrders: boolean;
  horizon: number;
  requirements: Requirement[];
  materials: { alloy: string; stock: number; required: number; shortfall: number; status: string }[];
  recommendations: Recommendation[];
  jobs: ProductionJob[];
  logs: ProductionLog[];
};

const DOT = { bad: "bg-bad", warn: "bg-[#c8851a]", info: "bg-info" };
const NEXT: Record<string, { to: "Approved" | "Running" | "Completed"; label: string }> = {
  Proposed: { to: "Approved", label: "Approve" },
  Approved: { to: "Running", label: "Start" },
  Running: { to: "Completed", label: "Complete" },
  "On Hold": { to: "Approved", label: "Resume" },
};

export function ProductionView({ canOpenOrders, horizon, requirements, materials, recommendations, jobs, logs }: Props) {
  const { today, can, canSee } = useApp();
  const assistant = useAssistant();
  const action = useAction();
  const [tab, setTab] = useState<"planning" | "jobs" | "output">("planning");
  const [due, setDue] = useState(() => dateFilter("Next 7 days", today));
  const [period, setPeriod] = useState(() => dateFilter("Last 30 days", today));
  const [line, setLine] = useState("All extrusion lines");
  const [jobLine, setJobLine] = useState("All");
  const [planning, setPlanning] = useState<Requirement | null>(null);

  const required = requirements.filter((r) => inRange(r.date, due.range) || (r.date < today && due.range?.from === today));

  const inPeriod = logs.filter((l) => inRange(l.date, period.range));
  const chosen = inPeriod.filter((l) => (line === "All extrusion lines" ? l.line.startsWith("EX") : line === "All casting lines" ? l.line.startsWith("CC") : l.line === line));
  const series = bucketise(chosen, period.range, today, (l) => l.date, (l) => l.outputKg);
  const perLine = LINES.map((id) => {
    const rows = inPeriod.filter((l) => l.line === id);
    const output = rows.reduce((s, l) => s + l.outputKg, 0);
    return {
      id, output,
      scrap: rows.reduce((s, l) => s + l.scrapKg, 0),
      down: rows.reduce((s, l) => s + l.downtimeHrs, 0),
      utilisation: rows.length ? (output / (LINE_CAPACITY[id] * rows.length)) * 100 : 0,
    };
  });

  const requirementColumns: Column<Requirement>[] = [
    { header: "Order", cell: (r) => r.orderId, value: (r) => r.orderId },
    { header: "Customer", cell: (r) => r.customer, value: (r) => r.customer },
    { header: "Alloy / product", cell: (r) => `${r.alloy} ${r.product}`, value: (r) => r.alloy },
    { header: "Quantity", cell: (r) => kg(r.qty), value: (r) => r.qty, align: "right" },
    { header: "Due", cell: (r) => fmtDay(r.date), value: (r) => r.date },
    { header: "State", cell: (r) => <span className="inline-flex gap-1"><Badge>{r.state}</Badge>{r.priority === "High" && <Badge>High</Badge>}</span>, value: (r) => r.state },
    {
      header: "Schedule",
      cell: (r) => r.scheduled ? <span className="text-[12px] text-muted">Job card raised</span>
        : can("production.update") ? <button type="button" className="btn btn-sm" onClick={() => setPlanning(r)}>Schedule</button> : <span className="text-[12px] text-muted">Not scheduled</span>,
      value: (r) => (r.scheduled ? 1 : 0),
    },
  ];

  const jobColumns: Column<ProductionJob>[] = [
    { header: "Job card", cell: (j) => j.id, value: (j) => j.id },
    { header: "Order", cell: (j) => (canOpenOrders ? <Link className="link" href={`/orders/${j.orderId}`}>{j.orderId}</Link> : j.orderId), value: (j) => j.orderId },
    { header: "Line", cell: (j) => j.line, value: (j) => j.line },
    { header: "Alloy", cell: (j) => j.alloy, value: (j) => j.alloy },
    { header: "Quantity", cell: (j) => kg(j.qty), value: (j) => j.qty, align: "right" },
    { header: "Window", cell: (j) => `${fmtDay(j.start)} – ${fmtDay(j.end)}`, value: (j) => j.start },
    { header: "Status", cell: (j) => <Badge>{j.status}</Badge>, value: (j) => j.status },
    ...(can("plan.approve")
      ? [{
          header: "Action",
          cell: (j: ProductionJob) => NEXT[j.status] ? (
            <span className="inline-flex gap-1">
              <button type="button" className="btn btn-sm btn-primary" disabled={action.pending} onClick={() => action.run(() => setJobStatus({ id: j.id, status: NEXT[j.status].to }))}>{NEXT[j.status].label}</button>
              {j.status !== "On Hold" && <button type="button" className="btn btn-sm" disabled={action.pending} onClick={() => action.run(() => setJobStatus({ id: j.id, status: "On Hold" }))}>Hold</button>}
            </span>
          ) : "—",
          value: (j: ProductionJob) => j.status,
        }]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Production planning"
        description="Delivery commitments matched against raw material and line capacity. Scheduling and approvals stay with the operations team."
        actions={<button type="button" className="btn" onClick={() => { assistant.setOpen(true); assistant.send("What should we prioritise in production over the next week, and which material actions are needed? Explain briefly."); }}><MessageSquare size={15} /> Ask for a plan</button>}
      />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: "planning", label: "Requirements" },
        { id: "jobs", label: "Job cards", count: jobs.filter((j) => j.status === "Proposed").length || undefined },
        { id: "output", label: "Line output" },
      ]} />

      {tab === "planning" && (
        <>
          <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
            <Panel title={`Material analysis · next ${horizon} days`} flush>
              {materials.length ? (
                <div className="overflow-x-auto">
                  <table className="tbl">
                    <thead><tr><th>Alloy</th><th className="num">Available</th><th className="num">Required</th><th className="num">Shortfall</th><th>Status</th></tr></thead>
                    <tbody>
                      {materials.map((m) => (
                        <tr key={m.alloy}>
                          <td>{canSee("materials") ? <Link className="link" href={`/materials/${m.alloy}`}>{m.alloy}</Link> : <b>{m.alloy}</b>}</td>
                          <td className="num">{num(m.stock)}</td><td className="num">{num(m.required)}</td><td className="num">{m.shortfall ? num(m.shortfall) : "—"}</td>
                          <td><Badge>{m.status}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <Empty>No material requirement in this window.</Empty>}
            </Panel>
            <Panel title="Recommendations" flush>
              <ul className="divide-y divide-line">
                {recommendations.map((r) => {
                  const body = <><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[r.tone]}`} /><span><span className="block font-bold text-ink">{r.title}</span><span className="block text-[12.5px] text-muted">{r.detail}</span></span></>;
                  const href = r.href.startsWith("/orders") ? (canOpenOrders ? r.href : null) : canSee("materials") ? r.href : null;
                  return <li key={r.title}>{href ? <Link href={href} className="flex gap-2.5 px-4 py-2.5 hover:bg-canvas">{body}</Link> : <div className="flex gap-2.5 px-4 py-2.5">{body}</div>}</li>;
                })}
              </ul>
              <p className="border-t border-line px-4 py-2 text-[12px] text-muted">Calculated from confirmed orders, stock and open purchase orders. Nothing is scheduled or bought automatically.</p>
            </Panel>
          </div>
          <DataTable
            rows={required}
            columns={requirementColumns}
            rowKey={(r) => r.key}
            href={canOpenOrders ? (r) => `/orders/${r.orderId}` : undefined}
            search={(r) => `${r.orderId} ${r.customer} ${r.alloy}`}
            exportName="rajhans-production-requirements"
            filters={<DateRangeFilter label="Delivery" value={due} onChange={setDue} today={today} presets={["Today", "Next 3 days", "Next 7 days", "All dates"]} />}
          />
          <p className="mt-2 text-[12px] text-muted">Open deliveries for the next 14 days that are not yet produced.</p>
        </>
      )}

      {tab === "jobs" && (
        <DataTable
          rows={jobs.filter((j) => jobLine === "All" || j.line === jobLine)}
          columns={jobColumns}
          rowKey={(j) => j.id}
          search={(j) => `${j.id} ${j.orderId} ${j.alloy} ${j.status}`}
          exportName="rajhans-job-cards"
          filters={<Select label="Line" prefix="Line" className="!w-auto" value={jobLine} onChange={setJobLine} options={toOptions(["All", ...EXTRUSION_LINES])} />}
        />
      )}

      {tab === "output" && (
        <>
          <Panel
            title="Output"
            actions={
              <div className="flex flex-wrap gap-2">
                <Select label="Line" className="!w-48" value={line} onChange={setLine} options={toOptions(["All extrusion lines", "All casting lines", ...LINES])} />
                <DateRangeFilter label="Period" value={period} onChange={setPeriod} today={today} presets={["Last 7 days", "Last 30 days", "Last month", "Last 90 days", "Last 12 months"]} />
              </div>
            }
          >
            <TimeChart labels={series.labels} series={[{ name: "Output", values: series.values }]} format={tonnes} summary={`Output for ${line}`} />
          </Panel>
          <Panel title="Lines in this period" flush className="mt-4">
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Line</th><th>Type</th><th className="num">Output</th><th className="num">Scrap</th><th className="num">Downtime</th><th>Capacity used</th></tr></thead>
                <tbody>
                  {perLine.map((l) => (
                    <tr key={l.id}>
                      <td className="font-bold text-ink">{l.id}</td>
                      <td>{l.id.startsWith("CC") ? "Continuous casting" : "Extrusion"}</td>
                      <td className="num">{tonnes(l.output)}</td>
                      <td className="num">{l.output ? `${((l.scrap / l.output) * 100).toFixed(1)}%` : "—"}</td>
                      <td className="num">{num(l.down)} h</td>
                      <td><span className="flex min-w-32 items-center gap-2"><Progress value={l.utilisation} /><span className="w-9 text-right text-[12px]">{Math.round(l.utilisation)}%</span></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}

      <Modal open={!!planning} onClose={() => setPlanning(null)} title="Propose a job card">
        {planning && <ScheduleForm requirement={planning} onClose={() => setPlanning(null)} />}
      </Modal>
    </>
  );
}

function ScheduleForm({ requirement, onClose }: { requirement: Requirement; onClose: () => void }) {
  const { today } = useApp();
  const { run, pending, error } = useAction();
  const [line, setLine] = useState("");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(requirement.date > today ? addDays(requirement.date, -1) : today);
  return (
    <Form submit="Propose job" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => scheduleJob({ orderId: requirement.orderId, trancheId: requirement.key, line, start, end }), onClose)}>
      <p className="text-[13px] sm:col-span-2"><b>{requirement.orderId}</b> · {kg(requirement.qty)} {requirement.alloy} {requirement.product} · due {fmtDay(requirement.date)}</p>
      <Field label="Line" span><Select label="Line" value={line} onChange={setLine} placeholder="Choose a line" options={LINES.map((l) => ({ value: l, label: l, hint: `${l.startsWith("CC") ? "Continuous casting" : "Extrusion"} · ${tonnes(LINE_CAPACITY[l])} per day` }))} /></Field>
      <Field label="Start"><DatePicker label="Start date" today={today} min={today} value={start} onChange={setStart} /></Field>
      <Field label="Finish"><DatePicker label="Finish date" today={today} min={start} value={end} onChange={setEnd} /></Field>
    </Form>
  );
}
