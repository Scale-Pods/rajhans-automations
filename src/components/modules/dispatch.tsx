"use client";

import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { DataTable, Tabs, type Column } from "@/components/ui/data-table";
import { DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Modal } from "@/components/ui/modal";
import { Badge, PageHeader, Stats } from "@/components/ui/primitives";
import { Select, toOptions } from "@/components/ui/select";
import { addDays, fmtDay, inRange } from "@/lib/dates";
import { kg, num } from "@/lib/format";
import { DispatchForm } from "./orders";

type Row = {
  key: string; orderId: string; customer: string; alloy: string; product: string; qty: number; ready: number; date: string;
  qc: string; state: string; note: string; vehicle: string; lrNo: string;
};
type Buckets = { readyToday: number; readyTomorrow: number; readyLater: number; pending: number; atRisk: number; overdue: number };

export function DispatchView({ buckets, pending, shipped }: { buckets: Buckets; pending: Row[]; shipped: Row[] }) {
  const { today, can, canSee } = useApp();
  const [tab, setTab] = useState<"pending" | "shipped">("pending");
  const [state, setState] = useState("All");
  const [window, setWindow] = useState(() => dateFilter("Next 3 days", today));
  const [history, setHistory] = useState(() => dateFilter("Last 30 days", today));
  const [dispatching, setDispatching] = useState<Row | null>(null);

  // Overdue work stays visible in any forward-looking window that starts today.
  const rows = pending
    .filter((r) => inRange(r.date, window.range) || (r.date < today && window.range?.from === today))
    .filter((r) => state === "All" || r.state === state);

  const common: Column<Row>[] = [
    { header: "Order", cell: (r) => r.orderId, value: (r) => r.orderId },
    { header: "Customer", cell: (r) => r.customer, value: (r) => r.customer },
    { header: "Alloy / product", cell: (r) => `${r.alloy} ${r.product}`, value: (r) => `${r.alloy} ${r.product}` },
    { header: "Scheduled", cell: (r) => kg(r.qty), value: (r) => r.qty, align: "right" },
  ];

  const columns: Column<Row>[] = [
    ...common,
    { header: "Ready", cell: (r) => kg(r.ready), value: (r) => r.ready, align: "right" },
    { header: "Dispatch date", cell: (r) => <span className="whitespace-nowrap">{r.date === today ? "Today" : r.date === addDays(today, 1) ? "Tomorrow" : fmtDay(r.date)}</span>, value: (r) => r.date },
    { header: "Quality", cell: (r) => <Badge>{r.qc}</Badge>, value: (r) => r.qc },
    { header: "Status", cell: (r) => <><Badge>{r.state}</Badge>{r.note && <span className="block text-[11.5px] text-bad">{r.note}</span>}</>, value: (r) => r.state },
    ...(can("dispatch.update")
      ? [{ header: "Action", cell: (r: Row) => (r.state === "Ready" || (r.state === "Overdue" && r.qc === "Passed" && r.ready === r.qty)
          ? <button type="button" className="btn btn-sm btn-primary" onClick={() => setDispatching(r)}>Dispatch</button> : "—"), value: (r: Row) => r.state }]
      : []),
  ];

  const sent: Column<Row>[] = [
    ...common,
    { header: "Dispatched on", cell: (r) => fmtDay(r.date), value: (r) => r.date },
    { header: "Vehicle", cell: (r) => r.vehicle, value: (r) => r.vehicle },
    { header: "LR / docket", cell: (r) => r.lrNo, value: (r) => r.lrNo },
  ];

  const shippedRows = shipped.filter((r) => inRange(r.date, history.range));

  return (
    <>
      <PageHeader title="Dispatch readiness" description="Everything that can move in the next 2–3 days, based on production and quality records." />
      <div className="mb-4">
        <Stats columns={5} items={[
          { label: "Ready today", value: num(buckets.readyToday), tone: "good" },
          { label: "Ready tomorrow", value: num(buckets.readyTomorrow) },
          { label: "Ready in 2–3 days", value: num(buckets.readyLater) },
          { label: "Pending dispatch", value: num(buckets.pending), tone: "warn" },
          { label: "At risk", value: num(buckets.atRisk), tone: "bad", note: buckets.overdue ? `plus ${buckets.overdue} overdue` : undefined },
        ]} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "pending", label: "To dispatch" }, { id: "shipped", label: "Dispatched" }]} />
      {tab === "pending" ? (
        <DataTable
          key="pending"
          rows={rows}
          columns={columns}
          rowKey={(r) => r.key}
          href={canSee("orders") ? (r) => `/orders/${r.orderId}` : undefined}
          search={(r) => `${r.orderId} ${r.customer} ${r.alloy}`}
          exportName="rajhans-dispatch-plan"
          initialSort={{ column: 5 }}
          pageSize={20}
          filters={
            <>
              <Select label="Status" prefix="Status" className="!w-auto" value={state} onChange={setState} options={toOptions(["All", "Ready", "Partial", "In Production", "Planned", "At Risk", "Overdue"])} />
              <DateRangeFilter label="Due" value={window} onChange={setWindow} today={today} presets={["Today", "Next 3 days", "Next 7 days", "Next 30 days", "All dates"]} />
            </>
          }
        />
      ) : (
        <DataTable
          key="shipped"
          rows={shippedRows}
          columns={sent}
          rowKey={(r) => r.key}
          href={canSee("orders") ? (r) => `/orders/${r.orderId}` : undefined}
          search={(r) => `${r.orderId} ${r.customer} ${r.vehicle} ${r.lrNo}`}
          exportName="rajhans-dispatched"
          initialSort={{ column: 4, desc: true }}
          filters={<DateRangeFilter label="Dispatched" value={history} onChange={setHistory} today={today} presets={["Today", "Last 7 days", "Last 30 days", "This month", "Last month", "Last 90 days"]} />}
        />
      )}
      <Modal open={!!dispatching} onClose={() => setDispatching(null)} title="Mark as dispatched">
        {dispatching && <DispatchForm orderId={dispatching.orderId} trancheId={dispatching.key} qty={dispatching.qty} onClose={() => setDispatching(null)} />}
      </Modal>
    </>
  );
}
