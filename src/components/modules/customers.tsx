"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { DataTable, Tabs, type Column } from "@/components/ui/data-table";
import { DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Field, Form, Input, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, Details, PageHeader, Panel, Progress, Stats } from "@/components/ui/primitives";
import { Select, toOptions, type Option } from "@/components/ui/select";
import { createCustomer, updateCustomer } from "@/lib/actions";
import { fmtDate, fmtDay, inRange } from "@/lib/dates";
import { compactRupees, kg, num, rupees, tonnes } from "@/lib/format";
import type { Customer } from "@/lib/types";
import { NewOrder } from "./orders";

type Row = {
  id: string; name: string; city: string; country: string; industry: string; owner: string;
  openOrders: number; yearKg: number; lastOrder: string; outstanding: number; overdue: number;
};

export function CustomersView({ rows, showMoney }: { rows: Row[]; showMoney: boolean }) {
  const { can } = useApp();
  const [country, setCountry] = useState("All");
  const [industry, setIndustry] = useState("All");
  const [adding, setAdding] = useState(false);
  const filtered = rows.filter((r) => (country === "All" || r.country === country) && (industry === "All" || r.industry === industry));

  const columns: Column<Row>[] = [
    { header: "Customer", cell: (r) => r.name, value: (r) => r.name },
    { header: "Location", cell: (r) => `${r.city}, ${r.country}`, value: (r) => r.city },
    { header: "Industry", cell: (r) => r.industry, value: (r) => r.industry },
    { header: "Open orders", cell: (r) => num(r.openOrders), value: (r) => r.openOrders, align: "right" },
    { header: "Ordered, 12 months", cell: (r) => tonnes(r.yearKg), value: (r) => r.yearKg, align: "right" },
    { header: "Last order", cell: (r) => (r.lastOrder ? fmtDay(r.lastOrder) : "—"), value: (r) => r.lastOrder },
    ...(showMoney ? [
      { header: "Outstanding", cell: (r: Row) => (r.outstanding ? compactRupees(r.outstanding) : "—"), value: (r: Row) => r.outstanding, align: "right" as const },
      { header: "Overdue", cell: (r: Row) => (r.overdue ? <b className="text-bad">{compactRupees(r.overdue)}</b> : "—"), value: (r: Row) => r.overdue, align: "right" as const },
    ] : []),
    { header: "Account owner", cell: (r) => r.owner, value: (r) => r.owner },
  ];

  return (
    <>
      <PageHeader
        title="Customers"
        description={`${num(rows.length)} accounts across ${new Set(rows.map((r) => r.country)).size} countries.`}
        actions={can("customers.write") && <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={15} /> Add customer</button>}
      />
      <DataTable
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        href={(r) => `/customers/${r.id}`}
        search={(r) => `${r.name} ${r.city} ${r.industry} ${r.owner}`}
        exportName="rajhans-customers"
        initialSort={{ column: 3, desc: true }}
        filters={
          <>
            <Select label="Country" prefix="Country" className="!w-auto" value={country} onChange={setCountry} options={toOptions(["All", ...[...new Set(rows.map((r) => r.country))].sort()])} />
            <Select label="Industry" prefix="Industry" className="!w-auto" value={industry} onChange={setIndustry} options={toOptions(["All", ...[...new Set(rows.map((r) => r.industry))].sort()])} />
          </>
        }
      />
      <Modal open={adding} onClose={() => setAdding(false)} title="Add customer" wide>
        <CustomerForm onClose={() => setAdding(false)} />
      </Modal>
    </>
  );
}

function CustomerForm({ customer, onClose }: { customer?: Customer; onClose: () => void }) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [f, setF] = useState({
    name: customer?.name ?? "", contact: customer?.contact ?? "", email: customer?.email ?? "", phone: customer?.phone ?? "",
    city: customer?.city ?? "", country: customer?.country ?? "India", industry: customer?.industry ?? "", gstin: customer?.gstin ?? "",
    termsDays: String(customer?.termsDays ?? 14),
  });
  const set = (key: keyof typeof f) => (value: string) => setF((s) => ({ ...s, [key]: value }));
  return (
    <Form
      submit={customer ? "Save changes" : "Add customer"}
      pending={pending}
      error={error}
      onCancel={onClose}
      onSubmit={() => run(
        () => (customer ? updateCustomer({ ...f, id: customer.id }) : createCustomer(f)),
        (r) => { onClose(); if (!customer) router.push(`/customers/${r.id}`); },
      )}
    >
      <Field label="Company name"><Input label="Company name" value={f.name} onChange={set("name")} /></Field>
      <Field label="Contact person"><Input label="Contact person" value={f.contact} onChange={set("contact")} /></Field>
      <Field label="Email"><Input label="Email" type="email" value={f.email} onChange={set("email")} /></Field>
      <Field label="Phone"><Input label="Phone" type="tel" value={f.phone} onChange={set("phone")} /></Field>
      <Field label="City"><Input label="City" value={f.city} onChange={set("city")} /></Field>
      <Field label="Country"><Input label="Country" value={f.country} onChange={set("country")} /></Field>
      <Field label="Industry"><Input label="Industry" value={f.industry} onChange={set("industry")} /></Field>
      <Field label="GSTIN"><Input label="GSTIN" value={f.gstin} onChange={set("gstin")} maxLength={20} /></Field>
      <Field label="Payment terms"><Select label="Payment terms" value={f.termsDays} onChange={set("termsDays")} options={["0", "7", "13", "14", "30", "45", "60"].map((v) => ({ value: v, label: v === "0" ? "Advance" : `${v} days` }))} /></Field>
    </Form>
  );
}

type OrderRow = { id: string; alloy: string; product: string; qty: number; dispatched: number; value: number; booked: string; next: string; status: string };
type InvoiceRow = { id: string; invoiceDate: string; due: string; amount: number; balance: number; status: string };
type InquiryRow = { id: string; subject: string; received: string; status: string };

export function CustomerDetail({ customer, allCustomers, orders, invoices, inquiries }: {
  customer: Customer; allCustomers: Option[]; orders: OrderRow[] | null; invoices: InvoiceRow[] | null; inquiries: InquiryRow[] | null;
}) {
  const { today, can, prices } = useApp();
  const tabs = [
    ...(orders ? [{ id: "orders", label: "Orders", count: orders.length }] : []),
    ...(invoices ? [{ id: "invoices", label: "Invoices", count: invoices.length }] : []),
    ...(inquiries ? [{ id: "inquiries", label: "Inquiries", count: inquiries.length }] : []),
  ];
  const [tab, setTab] = useState(tabs[0]?.id ?? "orders");
  const [period, setPeriod] = useState(() => dateFilter("All dates", today));
  const [editing, setEditing] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const open = orders?.filter((o) => o.status !== "Dispatched") ?? [];
  const filter = <DateRangeFilter label="Date" value={period} onChange={setPeriod} today={today} presets={["All dates", "Last 30 days", "Last 90 days", "Last 12 months", "This month"]} />;

  return (
    <>
      <PageHeader
        back={{ href: "/customers", label: "Customers" }}
        title={customer.name}
        description={`${customer.industry} · ${customer.city}, ${customer.country} · customer since ${fmtDate(customer.since)}`}
        actions={
          <>
            {can("customers.write") && <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={14} /> Edit</button>}
            {can("orders.create") && <button type="button" className="btn btn-primary" onClick={() => setOrdering(true)}><Plus size={15} /> New order</button>}
          </>
        }
      />
      <div className="mb-4">
        <Stats columns={4} items={[
          ...(orders ? [
            { label: "Open orders", value: num(open.length) },
            { label: "Pending quantity", value: tonnes(open.reduce((s, o) => s + o.qty - o.dispatched, 0)) },
          ] : []),
          ...(invoices ? [
            { label: "Outstanding", value: compactRupees(invoices.reduce((s, i) => s + i.balance, 0)) },
            { label: "Overdue", value: compactRupees(invoices.filter((i) => i.status === "Overdue").reduce((s, i) => s + i.balance, 0)), tone: "bad" as const },
          ] : []),
        ]} />
      </div>
      <Panel title="Account" className="mb-4">
        <Details columns={4} items={[
          ["Contact", customer.contact], ["Email", customer.email], ["Phone", customer.phone], ["GSTIN", customer.gstin || "—"],
          ["Payment terms", customer.termsDays ? `${customer.termsDays} days` : "Advance"], ["Account owner", customer.owner],
        ]} />
      </Panel>

      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      {tab === "orders" && orders && (
        <DataTable
          key="orders"
          rows={orders.filter((o) => inRange(o.booked, period.range))}
          rowKey={(o) => o.id}
          href={(o) => `/orders/${o.id}`}
          search={(o) => `${o.id} ${o.alloy} ${o.product}`}
          filters={filter}
          initialSort={{ column: 4, desc: true }}
          columns={[
            { header: "Order", cell: (o) => o.id, value: (o) => o.id },
            { header: "Alloy / product", cell: (o) => `${o.alloy} ${o.product}`, value: (o) => o.alloy },
            { header: "Quantity", cell: (o) => kg(o.qty), value: (o) => o.qty, align: "right" },
            { header: "Fulfilled", cell: (o) => <span className="block min-w-24"><Progress value={(o.dispatched / o.qty) * 100} /></span>, value: (o) => o.dispatched / o.qty },
            { header: "Booked", cell: (o) => fmtDay(o.booked), value: (o) => o.booked },
            { header: "Next delivery", cell: (o) => (o.next ? fmtDay(o.next) : "—"), value: (o) => o.next },
            ...(prices ? [{ header: "Value", cell: (o: OrderRow) => compactRupees(o.value), value: (o: OrderRow) => o.value, align: "right" as const }] : []),
            { header: "Status", cell: (o) => <Badge>{o.status}</Badge>, value: (o) => o.status },
          ]}
        />
      )}
      {tab === "invoices" && invoices && (
        <DataTable
          key="invoices"
          rows={invoices.filter((i) => inRange(i.invoiceDate, period.range))}
          rowKey={(i) => i.id}
          href={(i) => `/collections/${i.id}`}
          search={(i) => i.id}
          filters={filter}
          initialSort={{ column: 2, desc: true }}
          columns={[
            { header: "Invoice", cell: (i) => i.id, value: (i) => i.id },
            { header: "Invoiced", cell: (i) => fmtDay(i.invoiceDate), value: (i) => i.invoiceDate },
            { header: "Due", cell: (i) => fmtDay(i.due), value: (i) => i.due },
            { header: "Amount", cell: (i) => rupees(i.amount), value: (i) => i.amount, align: "right" },
            { header: "Balance", cell: (i) => rupees(i.balance), value: (i) => i.balance, align: "right" },
            { header: "Status", cell: (i) => <Badge>{i.status}</Badge>, value: (i) => i.status },
          ]}
        />
      )}
      {tab === "inquiries" && inquiries && (
        <DataTable
          key="inquiries"
          rows={inquiries.filter((i) => inRange(i.received, period.range))}
          rowKey={(i) => i.id}
          href={(i) => `/inquiries/${i.id}`}
          filters={filter}
          empty="No inquiries from this customer in this period."
          columns={[
            { header: "Inquiry", cell: (i) => i.id, value: (i) => i.id },
            { header: "Subject", cell: (i) => i.subject, value: (i) => i.subject },
            { header: "Received", cell: (i) => fmtDay(i.received), value: (i) => i.received },
            { header: "Status", cell: (i) => <Badge>{i.status}</Badge>, value: (i) => i.status },
          ]}
        />
      )}

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit customer" wide>
        <CustomerForm customer={customer} onClose={() => setEditing(false)} />
      </Modal>
      <Modal open={ordering} onClose={() => setOrdering(false)} title="New customer order" wide>
        <NewOrder customers={allCustomers} customerId={customer.id} onClose={() => setOrdering(false)} />
      </Modal>
    </>
  );
}
