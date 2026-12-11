"use client";

import { FileUp, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { DataTable, type Column } from "@/components/ui/data-table";
import { DatePicker, DateRangeFilter, dateFilter, type DateFilter } from "@/components/ui/date-picker";
import { Field, Form, Input, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, Details, Empty, PageHeader, Panel, Progress } from "@/components/ui/primitives";
import { Select, toOptions, type Option } from "@/components/ui/select";
import { useParam } from "@/components/ui/use-param";
import { createOrder, markDispatched, rescheduleTranche, updateProduction } from "@/lib/actions";
import { ALLOY_CODES, PRODUCTS } from "@/lib/catalog";
import { addDays, fmtDate, fmtDay, inRange, PRESETS, type Preset } from "@/lib/dates";
import { balance, invoiceStatus, trancheState } from "@/lib/domain";
import { compactRupees, kg, num, rupees } from "@/lib/format";
import type { AuditEvent, Invoice, Order, ProductionJob, Tranche } from "@/lib/types";

type Row = {
  id: string; customer: string; alloy: string; product: string; qty: number; value: number; dispatched: number;
  deliveries: number; nextDate: string; openDates: string[]; status: string; priority: string;
};

const STATUSES = ["Open", "Overdue", "At Risk", "Ready", "In Production", "Planned", "Dispatched", "All"];

export function OrdersView({ rows, customers }: { rows: Row[]; customers: Option[] }) {
  const { today, can, prices } = useApp();
  const [status, setStatus] = useParam("status", "Open");
  const [due] = useParam("due", "All dates");
  const [alloy, setAlloy] = useState("All");
  const [chosen, setChosen] = useState<DateFilter | null>(null);
  const [creating, setCreating] = useState(false);
  const range = chosen ?? dateFilter((PRESETS as readonly string[]).includes(due) ? (due as Preset) : "All dates", today);

  const filtered = rows.filter((r) =>
    (status === "All" || (status === "Open" ? r.status !== "Dispatched" : r.status === status)) &&
    (alloy === "All" || r.alloy === alloy) &&
    (!range.range || r.openDates.some((d) => inRange(d, range.range))));

  const columns: Column<Row>[] = [
    { header: "Order", cell: (r) => r.id, value: (r) => r.id },
    { header: "Customer", cell: (r) => r.customer, value: (r) => r.customer },
    { header: "Alloy / product", cell: (r) => <>{r.alloy} <span className="text-muted">{r.product}</span></>, value: (r) => `${r.alloy} ${r.product}` },
    { header: "Quantity", cell: (r) => kg(r.qty), value: (r) => r.qty, align: "right" },
    ...(prices ? [{ header: "Value", cell: (r: Row) => compactRupees(r.value), value: (r: Row) => r.value, align: "right" as const }] : []),
    {
      header: "Fulfilment",
      cell: (r) => (
        <span className="block min-w-28">
          <Progress value={(r.dispatched / r.qty) * 100} />
          <span className="mt-0.5 block text-[11px] text-muted">{num(r.dispatched)} of {num(r.qty)} kg · {r.deliveries} {r.deliveries === 1 ? "delivery" : "deliveries"}</span>
        </span>
      ),
      value: (r) => Math.round((r.dispatched / r.qty) * 100),
    },
    { header: "Next delivery", cell: (r) => (r.status === "Dispatched" ? "—" : fmtDay(r.nextDate)), value: (r) => r.nextDate },
    { header: "Status", cell: (r) => <span className="inline-flex gap-1"><Badge>{r.status}</Badge>{r.priority === "High" && <Badge>High</Badge>}</span>, value: (r) => r.status },
  ];

  return (
    <>
      <PageHeader
        title="Orders & delivery"
        description="Every customer commitment, tracked against its delivery schedule."
        actions={can("orders.create") && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={15} /> New order</button>}
      />
      <DataTable
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        href={(r) => `/orders/${r.id}`}
        search={(r) => `${r.id} ${r.customer} ${r.alloy} ${r.product}`}
        exportName="rajhans-orders"
        initialSort={{ column: prices ? 6 : 5 }}
        filters={
          <>
            <Select label="Status" prefix="Status" className="!w-auto" value={status} onChange={setStatus} options={toOptions(STATUSES)} />
            <Select label="Alloy" prefix="Alloy" className="!w-auto" value={alloy} onChange={setAlloy} options={toOptions(["All", ...ALLOY_CODES])} />
            <DateRangeFilter label="Delivery" value={range} onChange={setChosen} today={today} />
          </>
        }
      />
      <Modal open={creating} onClose={() => setCreating(false)} title="New customer order" wide>
        <NewOrder customers={customers} onClose={() => setCreating(false)} />
      </Modal>
    </>
  );
}

export function NewOrder({ customers, onClose, customerId = "" }: { customers: Option[]; onClose: () => void; customerId?: string }) {
  const { today } = useApp();
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [f, setF] = useState({ customerId, poRef: "", alloy: "", product: "", size: "", ratePerKg: "", priority: "Normal", notes: "" });
  const [tranches, setTranches] = useState([{ key: 1, qty: "", date: addDays(today, 14) }]);
  const set = (key: keyof typeof f) => (value: string) => setF((s) => ({ ...s, [key]: value }));
  const total = tranches.reduce((s, t) => s + (Number(t.qty) || 0), 0);
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState("");

  async function readDocument(file: File) {
    setReading(true);
    setReadNote("");
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/extract", { method: "POST", body });
      const found = await response.json();
      if (!response.ok) return setReadNote(found.error);
      const name = String(found.customerName).trim().toLowerCase();
      const match = customers.find((c) => c.label.toLowerCase() === name);
      setF((s) => ({
        ...s,
        customerId: match?.value ?? s.customerId,
        poRef: found.poRef || s.poRef,
        alloy: ALLOY_CODES.includes(found.alloy) ? found.alloy : s.alloy,
        product: (PRODUCTS as readonly string[]).includes(found.product) ? found.product : s.product,
        size: found.size || s.size,
        ratePerKg: found.ratePerKg > 0 ? String(found.ratePerKg) : s.ratePerKg,
        notes: String(found.notes || s.notes).slice(0, 500),
      }));
      const deliveries = (found.deliveries as { qty: number; date: string }[]).slice(0, 12);
      if (deliveries.length) {
        setTranches(deliveries.map((d, i) => ({ key: i + 1, qty: d.qty > 0 ? String(d.qty) : "", date: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : addDays(today, 14) })));
      }
      setReadNote(`Form filled from ${file.name}. Check every field before saving.${!match && name ? ` Customer "${found.customerName}" is not on file, so choose or add them.` : ""}`);
    } catch {
      setReadNote("That document could not be read. Check the connection and try again.");
    } finally {
      setReading(false);
    }
  }

  return (
    <Form
      submit="Save order"
      pending={pending}
      error={error}
      onCancel={onClose}
      onSubmit={() => run(
        () => createOrder({ ...f, tranches: tranches.map((t) => ({ qty: Number(t.qty), date: t.date })) }),
        (r) => {
          onClose();
          router.push(`/orders/${r.id}`);
        },
      )}
    >
      <div className="rounded-md border border-dashed border-line-strong bg-canvas px-3 py-2.5 sm:col-span-2">
        <label className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span><b className="text-ink">Have the customer&apos;s PO?</b> Upload it and the form fills itself.</span>
          <span className={`btn btn-sm cursor-pointer focus-within:outline-2 focus-within:outline-brand ${reading ? "pointer-events-none opacity-60" : ""}`}>
            <FileUp size={14} aria-hidden /> {reading ? "Reading…" : "Upload PDF or image"}
            <input
              type="file"
              className="sr-only"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              disabled={reading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void readDocument(file);
              }}
            />
          </span>
        </label>
        {readNote && <p role="status" className="mt-1.5 text-[12.5px] text-muted">{readNote}</p>}
      </div>
      <Field label="Customer"><Select label="Customer" value={f.customerId} onChange={set("customerId")} options={customers} placeholder="Choose customer" /></Field>
      <Field label="Customer PO reference"><Input label="Customer PO reference" value={f.poRef} onChange={set("poRef")} /></Field>
      <Field label="Alloy"><Select label="Alloy" value={f.alloy} onChange={set("alloy")} options={toOptions(ALLOY_CODES)} /></Field>
      <Field label="Product form"><Select label="Product form" value={f.product} onChange={set("product")} options={toOptions(PRODUCTS)} /></Field>
      <Field label="Size" hint="1.5 mm to 125 mm, or a drawing number"><Input label="Size" value={f.size} onChange={set("size")} placeholder="22 mm A/F" /></Field>
      <Field label="Rate per kg (₹)"><Input label="Rate per kg" type="number" value={f.ratePerKg} onChange={set("ratePerKg")} /></Field>
      <Field label="Priority"><Select label="Priority" value={f.priority} onChange={set("priority")} options={toOptions(["Normal", "High"])} /></Field>
      <Field label="Notes"><Input label="Notes" value={f.notes} onChange={set("notes")} maxLength={500} /></Field>

      <fieldset className="sm:col-span-2">
        <legend className="label">Delivery schedule · {kg(total)} in total</legend>
        <div className="space-y-2">
          {tranches.map((t, i) => (
            <div key={t.key} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <Input label={`Delivery ${i + 1} quantity in kg`} type="number" placeholder="Quantity (kg)" value={t.qty} onChange={(qty) => setTranches((list) => list.map((x) => (x.key === t.key ? { ...x, qty } : x)))} />
              <DatePicker label={`Delivery ${i + 1} date`} today={today} min={today} value={t.date} onChange={(date) => setTranches((list) => list.map((x) => (x.key === t.key ? { ...x, date } : x)))} />
              <button type="button" className="btn !w-10 !px-0" aria-label={`Remove delivery ${i + 1}`} disabled={tranches.length === 1} onClick={() => setTranches((list) => list.filter((x) => x.key !== t.key))}><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-sm mt-2" disabled={tranches.length >= 12} onClick={() => setTranches((list) => [...list, { key: Math.max(...list.map((x) => x.key)) + 1, qty: "", date: addDays(list.at(-1)!.date, 7) }])}>
          <Plus size={14} /> Add delivery date
        </button>
      </fieldset>
    </Form>
  );
}

// ------------------------------------------------------------------ detail

type Detail = {
  order: Order;
  customer: { id: string; name: string; contact: string; city: string };
  material: { stock: number; required: number; shortfall: number; incoming: number; eta?: string; status: string } | null;
  jobs: ProductionJob[];
  invoices: Invoice[];
  activity: AuditEvent[];
};

type Dialog = { kind: "schedule" | "production" | "dispatch"; tranche: Tranche } | null;

export function OrderDetail({ order, customer, material, jobs, invoices, activity }: Detail) {
  const { today, can, canSee, prices } = useApp();
  const [dialog, setDialog] = useState<Dialog>(null);
  const done = order.tranches.filter((t) => t.dispatch === "Dispatched").reduce((s, t) => s + t.qty, 0);
  const ready = order.tranches.filter((t) => t.dispatch === "Ready").reduce((s, t) => s + t.qty, 0);
  const close = () => setDialog(null);

  return (
    <>
      <PageHeader
        back={{ href: "/orders", label: "Orders" }}
        title={`${order.id} · ${customer.name}`}
        description={`${order.alloy} ${order.product}, ${order.size} · booked ${fmtDate(order.orderDate)}`}
        actions={order.priority === "High" && <Badge>High</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Order" className="lg:col-span-2">
          <Details columns={3} items={[
            ["Customer", canSee("customers") ? <Link key="c" className="link" href={`/customers/${customer.id}`}>{customer.name}</Link> : customer.name],
            ["Contact", `${customer.contact}, ${customer.city}`],
            ["Customer PO", order.poRef],
            ["Order quantity", kg(order.qty)],
            ...(prices ? ([["Rate", `${rupees(order.ratePerKg)} / kg`], ["Order value", rupees(order.qty * order.ratePerKg)]] as [string, React.ReactNode][]) : []),
          ]} />
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-[12px] text-muted">
              <span>{kg(done)} dispatched · {kg(ready)} ready</span>
              <span>{kg(order.qty - done)} pending</span>
            </div>
            <Progress value={(done / order.qty) * 100} />
          </div>
          {order.notes && <p className="mt-3 rounded bg-canvas px-3 py-2 text-[13px]">{order.notes}</p>}
        </Panel>

        <Panel title={`Material: ${order.alloy}`} actions={canSee("materials") && <Link className="link text-[12.5px]" href={`/materials/${order.alloy}`}>Details</Link>}>
          {material ? (
            <>
              <Details items={[
                ["Available stock", kg(material.stock)], ["Required soon", kg(material.required)],
                ["Shortfall", material.shortfall ? kg(material.shortfall) : "None"],
                ["Inbound", material.incoming ? `${kg(material.incoming)}${material.eta ? `, ${fmtDay(material.eta)}` : ""}` : "None"],
              ]} />
              <div className="mt-3"><Badge>{material.status}</Badge></div>
            </>
          ) : <Empty>No stock record for this alloy.</Empty>}
        </Panel>
      </div>

      <Panel title="Delivery schedule" flush className="mt-4">
        <div className="relative overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr><th>Delivery</th><th>Due</th><th className="num">Scheduled</th><th className="num">Ready</th><th>Production</th><th>Quality</th><th>Dispatch</th><th>State</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {order.tranches.map((t, i) => {
                const state = trancheState(t, today);
                const sent = t.dispatch === "Dispatched";
                return (
                  <tr key={t.id}>
                    <td className="font-bold text-ink">{i + 1} of {order.tranches.length}</td>
                    <td className="whitespace-nowrap">{fmtDay(t.date)}</td>
                    <td className="num">{kg(t.qty)}</td>
                    <td className="num">{kg(t.readyQty)}</td>
                    <td><Badge>{t.production}</Badge></td>
                    <td><Badge>{t.qc}</Badge></td>
                    <td className="whitespace-nowrap text-[12px]">
                      {sent ? <>{fmtDay(t.dispatchedOn!)} · {t.vehicle}<br /><span className="text-muted">{t.lrNo}</span></> : t.dispatch}
                    </td>
                    <td><Badge>{state}</Badge>{t.riskNote && !sent && <div className="mt-0.5 max-w-52 text-[11.5px] text-bad">{t.riskNote}</div>}</td>
                    <td>
                      <div className="flex min-w-32 flex-wrap justify-end gap-1">
                      {!sent && can("orders.edit") && <button type="button" className="btn btn-sm" onClick={() => setDialog({ kind: "schedule", tranche: t })}>Reschedule</button>}
                      {!sent && can("production.update") && <button type="button" className="btn btn-sm" onClick={() => setDialog({ kind: "production", tranche: t })}>Update status</button>}
                      {t.dispatch === "Ready" && can("dispatch.update") && <button type="button" className="btn btn-sm btn-primary" onClick={() => setDialog({ kind: "dispatch", tranche: t })}>Mark dispatched</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
        <Panel title="Job cards" flush>
          {jobs.length ? (
            <ul className="divide-y divide-line">
              {jobs.map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span><b className="text-ink">{j.id}</b> · {j.line}<span className="block text-[12px] text-muted">{kg(j.qty)} · {fmtDay(j.start)} to {fmtDay(j.end)}</span></span>
                  <Badge>{j.status}</Badge>
                </li>
              ))}
            </ul>
          ) : <Empty>No job cards yet.</Empty>}
        </Panel>
        {canSee("collections") && (
          <Panel title="Invoices" flush>
            {invoices.length ? (
              <ul className="divide-y divide-line">
                {invoices.map((i) => (
                  <li key={i.id}>
                    <Link href={`/collections/${i.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-canvas">
                      <span><b className="text-ink">{i.id}</b><span className="block text-[12px] text-muted">Due {fmtDay(i.dueDate)} · {rupees(balance(i))} open</span></span>
                      <Badge>{invoiceStatus(i, today)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <Empty>No invoice raised for this order.</Empty>}
          </Panel>
        )}
        <Panel title="Activity" flush>
          {activity.length ? (
            <ul className="divide-y divide-line">
              {activity.slice(0, 10).map((a) => (
                <li key={a.id} className="px-4 py-2.5"><b className="text-ink">{a.action}</b><span className="block text-[12px] text-muted">{a.user} · {fmtDay(a.at.slice(0, 10))}{a.detail ? ` · ${a.detail}` : ""}</span></li>
              ))}
            </ul>
          ) : <Empty>No changes recorded yet.</Empty>}
        </Panel>
      </div>

      <Modal open={dialog?.kind === "schedule"} onClose={close} title="Reschedule delivery">
        {dialog && <Reschedule orderId={order.id} tranche={dialog.tranche} onClose={close} />}
      </Modal>
      <Modal open={dialog?.kind === "production"} onClose={close} title="Update production and quality">
        {dialog && <ProductionStatus orderId={order.id} tranche={dialog.tranche} onClose={close} />}
      </Modal>
      <Modal open={dialog?.kind === "dispatch"} onClose={close} title="Mark as dispatched">
        {dialog && <DispatchForm orderId={order.id} trancheId={dialog.tranche.id} qty={dialog.tranche.qty} onClose={close} />}
      </Modal>
    </>
  );
}

function Reschedule({ orderId, tranche, onClose }: { orderId: string; tranche: Tranche; onClose: () => void }) {
  const { today } = useApp();
  const { run, pending, error } = useAction();
  const [date, setDate] = useState(tranche.date < today ? today : tranche.date);
  const [qty, setQty] = useState(String(tranche.qty));
  return (
    <Form submit="Save schedule" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => rescheduleTranche({ orderId, trancheId: tranche.id, date, qty }), onClose)}>
      <Field label="Delivery date"><DatePicker label="Delivery date" today={today} min={today} value={date} onChange={setDate} /></Field>
      <Field label="Quantity (kg)"><Input label="Quantity in kg" type="number" value={qty} onChange={setQty} /></Field>
    </Form>
  );
}

function ProductionStatus({ orderId, tranche, onClose }: { orderId: string; tranche: Tranche; onClose: () => void }) {
  const { run, pending, error } = useAction();
  const [f, setF] = useState({ production: tranche.production as string, readyQty: String(tranche.readyQty), qc: tranche.qc as string, riskNote: tranche.riskNote ?? "" });
  const set = (key: keyof typeof f) => (value: string) => setF((s) => ({ ...s, [key]: value }));
  return (
    <Form submit="Save status" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => updateProduction({ orderId, trancheId: tranche.id, ...f }), onClose)}>
      <Field label="Production"><Select label="Production status" value={f.production} onChange={set("production")} options={toOptions(["Planned", "In Progress", "Complete"])} /></Field>
      <Field label="Quality"><Select label="Quality status" value={f.qc} onChange={set("qc")} options={toOptions(["Pending", "Passed", "Hold"])} /></Field>
      <Field label={`Ready quantity (kg, of ${num(tranche.qty)})`}><Input label="Ready quantity in kg" type="number" value={f.readyQty} onChange={set("readyQty")} /></Field>
      <Field label="Risk note" hint="Flags the delivery as at risk"><Input label="Risk note" value={f.riskNote} onChange={set("riskNote")} maxLength={200} /></Field>
      <p className="text-[12px] text-muted sm:col-span-2">A delivery becomes ready for dispatch only when production is complete, quality has passed and the full quantity is ready.</p>
    </Form>
  );
}

export function DispatchForm({ orderId, trancheId, qty, onClose }: { orderId: string; trancheId: string; qty: number; onClose: () => void }) {
  const { today } = useApp();
  const { run, pending, error } = useAction();
  const [dispatchedOn, setDate] = useState(today);
  const [vehicle, setVehicle] = useState("");
  const [lrNo, setLr] = useState("");
  return (
    <Form submit="Confirm dispatch" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => markDispatched({ orderId, trancheId, dispatchedOn, vehicle, lrNo }), onClose)}>
      <p className="text-[13px] sm:col-span-2"><b>{orderId}</b> · {kg(qty)}</p>
      <Field label="Dispatch date"><DatePicker label="Dispatch date" today={today} max={today} value={dispatchedOn} onChange={setDate} /></Field>
      <Field label="Vehicle number"><Input label="Vehicle number" value={vehicle} onChange={setVehicle} placeholder="GJ-10-TX-4821" maxLength={20} /></Field>
      <Field label="LR / docket number" span><Input label="LR or docket number" value={lrNo} onChange={setLr} maxLength={30} /></Field>
    </Form>
  );
}
