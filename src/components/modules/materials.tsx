"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { DataTable, Tabs, type Column } from "@/components/ui/data-table";
import { DatePicker, DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Field, Form, Input, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, Details, Empty, PageHeader, Panel, Stats } from "@/components/ui/primitives";
import { Select, toOptions } from "@/components/ui/select";
import { useParam } from "@/components/ui/use-param";
import { advancePurchaseOrder, createPurchaseOrder, decidePurchaseOrder } from "@/lib/actions";
import { ALLOY_CODES } from "@/lib/catalog";
import { addDays, fmtDate, fmtDay, inRange } from "@/lib/dates";
import type { MaterialRow } from "@/lib/domain";
import { compactRupees, kg, num, rupees } from "@/lib/format";
import type { PurchaseOrder, Supplier } from "@/lib/types";

export function MaterialsView({ costs, horizon, materials, pos, suppliers }: { costs: boolean; horizon: number; materials: MaterialRow[]; pos: PurchaseOrder[]; suppliers: Supplier[] }) {
  const { can } = useApp();
  const [tab, setTab] = useParam("tab", "stock");
  const [status, setStatus] = useState("All");
  const [raising, setRaising] = useState<{ alloy: string; qty: string } | null>(null);
  const short = materials.filter((m) => m.shortfall > 0);

  const columns: Column<MaterialRow>[] = [
    { header: "Alloy / grade", cell: (m) => m.id, value: (m) => m.id },
    { header: "Family", cell: (m) => <span className="text-muted">{m.name}</span>, value: (m) => m.name },
    { header: "Available", cell: (m) => kg(m.stockKg), value: (m) => m.stockKg, align: "right" },
    { header: "Allocated", cell: (m) => kg(m.allocatedKg), value: (m) => m.allocatedKg, align: "right" },
    { header: "Upcoming need", cell: (m) => kg(m.required), value: (m) => m.required, align: "right" },
    { header: "Shortfall", cell: (m) => (m.shortfall ? <b className="text-bad">{kg(m.shortfall)}</b> : "—"), value: (m) => m.shortfall, align: "right" },
    { header: "Inbound", cell: (m) => (m.incoming ? kg(m.incoming) : "—"), value: (m) => m.incoming, align: "right" },
    { header: "Status", cell: (m) => <Badge>{m.status}</Badge>, value: (m) => m.status },
  ];

  return (
    <>
      <PageHeader
        title="Material & procurement"
        description={`What is available, and what is needed for deliveries in the next ${horizon} days.`}
        actions={can("po.create") && <button type="button" className="btn btn-primary" onClick={() => setRaising({ alloy: "", qty: "" })}><Plus size={15} /> Raise purchase order</button>}
      />
      <div className="mb-4">
        <Stats columns={4} items={[
          { label: "Raw material on hand", value: `${num(materials.reduce((s, m) => s + m.stockKg, 0) / 1000)} t` },
          { label: "Alloys short", value: num(short.length), tone: short.length ? "bad" : "good" },
          { label: "Shortfall quantity", value: kg(short.reduce((s, m) => s + m.shortfall, 0)) },
          { label: "Awaiting approval", value: num(pos.filter((p) => p.status === "Pending Approval").length), tone: "warn" },
        ]} />
      </div>

      {short.length > 0 && tab === "stock" && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {short.map((m) => (
            <div key={m.id} className={`panel border-l-[3px] px-4 py-3 ${m.status === "Critical Shortfall" ? "!border-l-bad" : "!border-l-[#c8851a]"}`}>
              <div className="font-bold text-ink">{m.id}: {kg(m.shortfall)} short</div>
              <div className="text-[12.5px] text-muted">
                Needed for {m.orders[0].orderId} due {fmtDay(m.orders[0].date)}.
                {m.incoming > 0 && ` ${kg(m.incoming)} expected ${m.nextEta ? fmtDay(m.nextEta) : "soon"}.`}
              </div>
              <div className="mt-2 flex gap-3 text-[12.5px]">
                <Link className="link" href={`/materials/${m.id}`}>View demand</Link>
                {can("po.create") && <button type="button" className="link" onClick={() => setRaising({ alloy: m.id, qty: String(Math.max(0, m.shortfall - m.incoming) || m.shortfall) })}>Raise PO</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      <Tabs value={tab} onChange={setTab} tabs={[{ id: "stock", label: "Stock position" }, { id: "orders", label: "Purchase orders" }, { id: "suppliers", label: "Suppliers" }]} />

      {tab === "stock" && (
        <DataTable
          key="stock"
          rows={materials.filter((m) => status === "All" || m.status === status)}
          columns={columns}
          rowKey={(m) => m.id}
          href={(m) => `/materials/${m.id}`}
          search={(m) => `${m.id} ${m.name} ${m.family}`}
          exportName="rajhans-material-position"
          initialSort={{ column: 5, desc: true }}
          filters={<Select label="Status" prefix="Status" className="!w-auto" value={status} onChange={setStatus} options={toOptions(["All", "Sufficient", "Procurement Required", "Critical Shortfall", "PO Pending Receipt"])} />}
        />
      )}
      {tab === "orders" && <PurchaseOrders costs={costs} pos={pos} suppliers={suppliers} />}
      {tab === "suppliers" && (
        <DataTable
          key="suppliers"
          rows={suppliers}
          rowKey={(s) => s.id}
          href={(s) => `/materials/suppliers/${s.id}`}
          search={(s) => `${s.name} ${s.city} ${s.supplies}`}
          exportName="rajhans-suppliers"
          columns={[
            { header: "Supplier", cell: (s) => s.name, value: (s) => s.name },
            { header: "Supplies", cell: (s) => s.supplies, value: (s) => s.supplies },
            { header: "City", cell: (s) => s.city, value: (s) => s.city },
            { header: "Contact", cell: (s) => s.contact, value: (s) => s.contact },
            { header: "Terms", cell: (s) => `${s.termsDays} days`, value: (s) => s.termsDays, align: "right" },
            { header: "Lead time", cell: (s) => `${s.leadDays} days`, value: (s) => s.leadDays, align: "right" },
            { header: "On time", cell: (s) => `${s.onTimePct}%`, value: (s) => s.onTimePct, align: "right" },
          ]}
        />
      )}

      <Modal open={!!raising} onClose={() => setRaising(null)} title="Raise purchase order">
        {raising && <PurchaseOrderForm initial={raising} suppliers={suppliers} materials={materials} onClose={() => setRaising(null)} />}
      </Modal>
    </>
  );
}

function PurchaseOrders({ costs, pos, suppliers }: { costs: boolean; pos: PurchaseOrder[]; suppliers: Supplier[] }) {
  const { today, can } = useApp();
  const action = useAction();
  const [status, setStatus] = useState("All");
  const [raised, setRaised] = useState(() => dateFilter("All dates", today));
  const name = Object.fromEntries(suppliers.map((s) => [s.id, s.name]));
  const rows = pos.filter((p) => (status === "All" || p.status === status) && inRange(p.raisedOn, raised.range));
  const button = (label: string, run: () => ReturnType<typeof decidePurchaseOrder>, primary = false) => (
    <button type="button" className={`btn btn-sm ${primary ? "btn-primary" : ""}`} disabled={action.pending} onClick={() => action.run(run)}>{label}</button>
  );

  return (
    <DataTable
      rows={rows}
      rowKey={(p) => p.id}
      search={(p) => `${p.id} ${name[p.supplierId]} ${p.alloy}`}
      exportName="rajhans-purchase-orders"
      initialSort={{ column: costs ? 5 : 4, desc: true }}
      columns={[
        { header: "Purchase order", cell: (p) => <b className="text-ink">{p.id}</b>, value: (p) => p.id },
        { header: "Supplier", cell: (p) => <Link className="link" href={`/materials/suppliers/${p.supplierId}`}>{name[p.supplierId]}</Link>, value: (p) => name[p.supplierId] },
        { header: "Alloy", cell: (p) => p.alloy, value: (p) => p.alloy },
        { header: "Quantity", cell: (p) => kg(p.qty), value: (p) => p.qty, align: "right" },
        ...(costs ? [{ header: "Amount", cell: (p: PurchaseOrder) => compactRupees(p.qty * p.rate), value: (p: PurchaseOrder) => p.qty * p.rate, align: "right" as const }] : []),
        { header: "Raised", cell: (p) => fmtDay(p.raisedOn), value: (p) => p.raisedOn },
        { header: "Expected", cell: (p) => (p.receivedOn ? `Received ${fmtDay(p.receivedOn)}` : fmtDay(p.eta)), value: (p) => p.eta },
        { header: "Status", cell: (p) => <Badge>{p.status}</Badge>, value: (p) => p.status },
        {
          header: "Action",
          cell: (p) => (
            <span className="inline-flex flex-wrap gap-1">
              {p.status === "Pending Approval" && can("po.approve") && <>{button("Approve", () => decidePurchaseOrder({ id: p.id, approve: true }), true)}{button("Reject", () => decidePurchaseOrder({ id: p.id, approve: false }))}</>}
              {p.status === "Approved" && can("po.receive") && button("In transit", () => advancePurchaseOrder({ id: p.id, to: "In Transit" }))}
              {p.status === "In Transit" && can("po.receive") && button("Receive", () => advancePurchaseOrder({ id: p.id, to: "Received" }), true)}
            </span>
          ),
          value: (p) => p.status,
        },
      ]}
      filters={
        <>
          <Select label="Status" prefix="Status" className="!w-auto" value={status} onChange={setStatus} options={toOptions(["All", "Pending Approval", "Approved", "In Transit", "Received", "Rejected"])} />
          <DateRangeFilter label="Raised" value={raised} onChange={setRaised} today={today} presets={["All dates", "Last 7 days", "Last 30 days", "Last 90 days"]} />
        </>
      }
    />
  );
}

function PurchaseOrderForm({ initial, suppliers, materials, onClose }: { initial: { alloy: string; qty: string }; suppliers: Supplier[]; materials: MaterialRow[]; onClose: () => void }) {
  const { today } = useApp();
  const { run, pending, error } = useAction();
  const rateFor = (alloy: string) => String(materials.find((m) => m.id === alloy)?.ratePerKg ?? "");
  const [f, setF] = useState({ supplierId: "", alloy: initial.alloy, qty: initial.qty, rate: rateFor(initial.alloy), eta: addDays(today, 7) });
  const set = (key: keyof typeof f) => (value: string) => setF((s) => ({ ...s, [key]: value }));
  return (
    <Form submit="Send for approval" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => createPurchaseOrder(f), onClose)}>
      <Field label="Supplier" span><Select label="Supplier" value={f.supplierId} onChange={set("supplierId")} placeholder="Choose supplier" options={suppliers.map((s) => ({ value: s.id, label: s.name, hint: `${s.supplies} · ${s.leadDays} day lead` }))} /></Field>
      <Field label="Alloy"><Select label="Alloy" value={f.alloy} onChange={(alloy) => setF((s) => ({ ...s, alloy, rate: rateFor(alloy) }))} options={toOptions(ALLOY_CODES)} /></Field>
      <Field label="Quantity (kg)"><Input label="Quantity in kg" type="number" value={f.qty} onChange={set("qty")} /></Field>
      <Field label="Rate per kg (₹)"><Input label="Rate per kg" type="number" value={f.rate} onChange={set("rate")} /></Field>
      <Field label="Expected arrival"><DatePicker label="Expected arrival" today={today} min={today} value={f.eta} onChange={set("eta")} /></Field>
      <p className="text-[12px] text-muted sm:col-span-2">Order value {rupees((Number(f.qty) || 0) * (Number(f.rate) || 0))}. Management approves before it is placed.</p>
    </Form>
  );
}

export function AlloyDetail({ costs, material, customerOf, pos, suppliers, canOpenOrders }: {
  costs: boolean; material: MaterialRow; customerOf: Record<string, string>; pos: PurchaseOrder[]; suppliers: Supplier[]; canOpenOrders: boolean;
}) {
  const { can } = useApp();
  const [raising, setRaising] = useState(false);
  const name = Object.fromEntries(suppliers.map((s) => [s.id, s.name]));
  return (
    <>
      <PageHeader
        back={{ href: "/materials", label: "Material & procurement" }}
        title={material.id}
        description={`${material.name} · ${material.family}`}
        actions={<><Badge>{material.status}</Badge>{can("po.create") && <button type="button" className="btn btn-primary" onClick={() => setRaising(true)}><Plus size={15} /> Raise purchase order</button>}</>}
      />
      <Panel title="Position">
        <Details columns={4} items={[
          ["Available stock", kg(material.stockKg)], ["Allocated", kg(material.allocatedKg)], ["Upcoming requirement", kg(material.required)],
          ["Shortfall", material.shortfall ? kg(material.shortfall) : "None"], ["Inbound", material.incoming ? kg(material.incoming) : "None"],
          ["Reorder level", kg(material.reorderKg)], ...(costs ? [["Book rate", `${rupees(material.ratePerKg)} / kg`] as [string, string]] : []), ["Location", material.location],
        ]} />
      </Panel>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Deliveries needing this alloy" flush>
          {material.orders.length ? (
            <table className="tbl">
              <thead><tr><th>Order</th><th>Customer</th><th>Due</th><th className="num">Quantity</th></tr></thead>
              <tbody>
                {material.orders.map((o, i) => (
                  <tr key={`${o.orderId}-${i}`}>
                    <td>{canOpenOrders ? <Link className="link" href={`/orders/${o.orderId}`}>{o.orderId}</Link> : <b>{o.orderId}</b>}</td>
                    <td>{customerOf[o.orderId]}</td><td className="whitespace-nowrap">{fmtDay(o.date)}</td><td className="num">{kg(o.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty>No upcoming requirement.</Empty>}
        </Panel>
        <Panel title="Purchase history" flush>
          {pos.length ? (
            <table className="tbl">
              <thead><tr><th>Order</th><th>Supplier</th><th className="num">Quantity</th><th>Status</th></tr></thead>
              <tbody>
                {pos.slice(0, 10).map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap"><b className="text-ink">{p.id}</b><div className="text-[11.5px] text-muted">{fmtDate(p.raisedOn)}</div></td>
                    <td><Link className="link" href={`/materials/suppliers/${p.supplierId}`}>{name[p.supplierId]}</Link></td>
                    <td className="num">{num(p.qty)} kg</td><td><Badge>{p.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty>No purchase orders for this alloy.</Empty>}
        </Panel>
      </div>
      <Modal open={raising} onClose={() => setRaising(false)} title="Raise purchase order">
        <PurchaseOrderForm initial={{ alloy: material.id, qty: material.shortfall ? String(material.shortfall) : "" }} suppliers={suppliers} materials={[material]} onClose={() => setRaising(false)} />
      </Modal>
    </>
  );
}

export function SupplierDetail({ supplier, name, pos, payables }: {
  supplier: Supplier; name: string; pos: PurchaseOrder[]; payables: { id: string; due: string; amount: number }[] | null;
}) {
  return (
    <>
      <PageHeader back={{ href: "/materials?tab=suppliers", label: "Suppliers" }} title={name} description={supplier.supplies} />
      <Panel title="Supplier">
        <Details columns={4} items={[
          ["Contact", supplier.contact], ["Phone", supplier.phone], ["Email", supplier.email], ["City", supplier.city],
          ["Payment terms", `${supplier.termsDays} days`], ["Lead time", `${supplier.leadDays} days`], ["On-time supply", `${supplier.onTimePct}%`],
        ]} />
      </Panel>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Purchase orders" flush>
          {pos.length ? (
            <table className="tbl">
              <thead><tr><th>Order</th><th>Alloy</th><th className="num">Quantity</th><th>Status</th></tr></thead>
              <tbody>
                {pos.slice(0, 12).map((p) => (
                  <tr key={p.id}><td className="whitespace-nowrap"><b className="text-ink">{p.id}</b><div className="text-[11.5px] text-muted">{fmtDate(p.raisedOn)}</div></td><td>{p.alloy}</td><td className="num">{num(p.qty)} kg</td><td><Badge>{p.status}</Badge></td></tr>
                ))}
              </tbody>
            </table>
          ) : <Empty>No purchase orders yet.</Empty>}
        </Panel>
        {payables && (
          <Panel title="Open payables" flush>
            {payables.length ? (
              <ul className="divide-y divide-line">
                {payables.map((p) => (
                  <li key={p.id}><Link href={`/payables/${p.id}`} className="flex justify-between gap-3 px-4 py-2.5 hover:bg-canvas"><span><b className="text-ink">{p.id}</b><span className="block text-[12px] text-muted">Due {fmtDay(p.due)}</span></span><b className="text-ink">{rupees(p.amount)}</b></Link></li>
                ))}
              </ul>
            ) : <Empty>Nothing outstanding.</Empty>}
          </Panel>
        )}
      </div>
    </>
  );
}
