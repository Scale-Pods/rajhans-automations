"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { RankBars, TimeChart } from "@/components/ui/charts";
import { DataTable } from "@/components/ui/data-table";
import { DatePicker, DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Field, Form, Input, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, Details, Empty, PageHeader, Panel, Stats } from "@/components/ui/primitives";
import { Select, toOptions, type Option } from "@/components/ui/select";
import { useParam } from "@/components/ui/use-param";
import { createInvoice, logFollowUp, recordPayment, validateWithErp } from "@/lib/actions";
import { addDays, fmtDate, fmtDay, inRange } from "@/lib/dates";
import { compactRupees, rupees } from "@/lib/format";
import type { Invoice } from "@/lib/types";
import { bucketise } from "./series";

type Kind = Invoice["kind"];
type Row = {
  id: string; party: string; partyId: string; invoiceDate: string; due: string; terms: number; amount: number;
  balance: number; status: string; erp: string; lastFollowUp: string;
};
type Kpis = { total: number; dueToday: number; dueWeek: number; overdue: number; overdueParties: number };

const COPY = {
  receivable: { title: "Customer collections", sub: "Money receivable: outstanding invoices, due dates and reminders.", total: "Total outstanding", party: "Customer", base: "/collections", add: "Record invoice", paid: "Collected" },
  payable: { title: "Supplier payments", sub: "Money payable: obligations tracked before they fall due.", total: "Total payables", party: "Supplier", base: "/payables", add: "Record supplier bill", paid: "Paid out" },
};

export function LedgerView({ kind, rows, kpis, ageing, parties, payments }: {
  kind: Kind; rows: Row[]; kpis: Kpis; ageing: { label: string; value: number }[]; parties: Option[]; payments: { on: string; amount: number }[];
}) {
  const { today, can } = useApp();
  const copy = COPY[kind];
  const [status, setStatus] = useParam("status", "Outstanding");
  const [party, setParty] = useState("All");
  const [due, setDue] = useState(() => dateFilter("All dates", today));
  const [period, setPeriod] = useState(() => dateFilter("Last 12 months", today));
  const [adding, setAdding] = useState(false);

  const filtered = rows.filter((r) =>
    (status === "All" || (status === "Outstanding" ? r.balance > 0 : status === "Due This Week" ? r.balance > 0 && r.due >= today && r.due <= addDays(today, 6) : r.status === status)) &&
    (party === "All" || r.partyId === party) &&
    inRange(r.due, due.range));

  const paid = payments.filter((p) => inRange(p.on, period.range));
  const series = bucketise(paid, period.range, today, (p) => p.on, (p) => p.amount);
  const alerts = rows.filter((r) => r.balance > 0 && r.due === today);

  return (
    <>
      <PageHeader title={copy.title} description={copy.sub} actions={can("finance.write") && <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={15} /> {copy.add}</button>} />
      <div className="mb-4">
        <Stats columns={4} items={[
          { label: copy.total, value: rupees(kpis.total) },
          { label: "Due today", value: rupees(kpis.dueToday), tone: "warn" },
          { label: "Due this week", value: rupees(kpis.dueWeek), note: "Including today" },
          { label: "Overdue", value: rupees(kpis.overdue), tone: "bad", note: kpis.overdueParties ? `${kpis.overdueParties} ${copy.party.toLowerCase()}s` : undefined },
        ]} />
      </div>

      {alerts.length > 0 && (
        <p className="panel mb-4 !border-l-[3px] !border-l-[#c8851a] px-4 py-2.5 text-[13px]">
          {kind === "receivable"
            ? <><b className="text-ink">{alerts[0].party}</b> has an invoice of {rupees(alerts[0].balance)} due today. A payment follow-up is recommended.</>
            : <><b className="text-ink">{alerts[0].party}</b> is to be paid {rupees(alerts[0].balance)} today.</>}
          {" "}<Link className="link" href={`${copy.base}/${alerts[0].id}`}>Open {alerts[0].id}</Link>
          {alerts.length > 1 && <span className="text-muted"> · {alerts.length - 1} more due today</span>}
        </p>
      )}

      <div className="mb-4 grid items-start gap-4 lg:grid-cols-3">
        <Panel title="Ageing of open balance"><RankBars items={ageing} format={compactRupees} color="#2a6fbb" /></Panel>
        <Panel title={copy.paid} className="lg:col-span-2" actions={<DateRangeFilter label="Period" value={period} onChange={setPeriod} today={today} presets={["Last 30 days", "Last month", "Last 90 days", "Last 12 months"]} />}>
          <TimeChart height={190} labels={series.labels} series={[{ name: copy.paid, values: series.values }]} format={compactRupees} summary={`${copy.paid} over the selected period`} />
        </Panel>
      </div>

      <DataTable
        rows={filtered}
        rowKey={(r) => r.id}
        href={(r) => `${copy.base}/${r.id}`}
        search={(r) => `${r.id} ${r.party}`}
        exportName={kind === "receivable" ? "rajhans-receivables" : "rajhans-payables"}
        initialSort={{ column: 3 }}
        columns={[
          { header: "Invoice", cell: (r) => r.id, value: (r) => r.id },
          { header: copy.party, cell: (r) => r.party, value: (r) => r.party },
          { header: "Invoice date", cell: (r) => fmtDay(r.invoiceDate), value: (r) => r.invoiceDate },
          { header: "Due date", cell: (r) => fmtDay(r.due), value: (r) => r.due },
          { header: "Terms", cell: (r) => `${r.terms} days`, value: (r) => r.terms },
          { header: "Amount", cell: (r) => rupees(r.amount), value: (r) => r.amount, align: "right" },
          { header: "Balance", cell: (r) => rupees(r.balance), value: (r) => r.balance, align: "right" },
          { header: "Status", cell: (r) => <span className="inline-flex flex-wrap gap-1"><Badge>{r.status}</Badge>{r.erp === "Pending" && <Badge tone="neutral">ERP unchecked</Badge>}</span>, value: (r) => r.status },
        ]}
        filters={
          <>
            <Select label="Status" prefix="Status" className="!w-auto" value={status} onChange={setStatus} options={toOptions(["Outstanding", "Overdue", "Due Today", "Due This Week", "Upcoming", "Paid", "All"])} />
            <Select label={copy.party} prefix={copy.party} className="!w-56" value={party} onChange={setParty} options={[{ value: "All", label: "All" }, ...parties]} />
            <DateRangeFilter label="Due" value={due} onChange={setDue} today={today} />
          </>
        }
      />

      <Modal open={adding} onClose={() => setAdding(false)} title={copy.add}>
        <NewInvoice kind={kind} parties={parties} onClose={() => setAdding(false)} />
      </Modal>
    </>
  );
}

function NewInvoice({ kind, parties, onClose }: { kind: Kind; parties: Option[]; onClose: () => void }) {
  const { today } = useApp();
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [partyId, setParty] = useState("");
  const [invoiceDate, setDate] = useState(today);
  const [termsDays, setTerms] = useState("14");
  const [amount, setAmount] = useState("");
  return (
    <Form submit="Save" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => createInvoice({ kind, partyId, invoiceDate, termsDays, amount }), (r) => { onClose(); router.push(`${COPY[kind].base}/${r.id}`); })}>
      <Field label={COPY[kind].party} span><Select label={COPY[kind].party} value={partyId} onChange={setParty} options={parties} /></Field>
      <Field label="Invoice date"><DatePicker label="Invoice date" today={today} max={today} value={invoiceDate} onChange={setDate} /></Field>
      <Field label="Payment terms"><Select label="Payment terms" value={termsDays} onChange={setTerms} options={["7", "13", "14", "30", "45"].map((v) => ({ value: v, label: `${v} days` }))} /></Field>
      <Field label="Amount (₹)"><Input label="Amount" type="number" value={amount} onChange={setAmount} /></Field>
      <Field label="Due date" hint="Calculated from invoice date and terms"><div className="input flex items-center bg-canvas">{fmtDate(addDays(invoiceDate, Number(termsDays)))}</div></Field>
    </Form>
  );
}

export function InvoiceDetail({ invoice, party, partyHref, status, balance, orderHref }: {
  invoice: Invoice; party: string; partyHref: string | null; status: string; balance: number; orderHref: string | null;
}) {
  const { can } = useApp();
  const action = useAction();
  const copy = COPY[invoice.kind];
  const [dialog, setDialog] = useState<"payment" | "followup" | null>(null);
  const close = () => setDialog(null);
  const writable = can("finance.write");

  return (
    <>
      <PageHeader
        back={{ href: copy.base, label: copy.title }}
        title={`${invoice.id} · ${party}`}
        description={`${rupees(invoice.amount)} · due ${fmtDate(invoice.dueDate)}`}
        actions={
          <>
            <Badge>{status}</Badge>
            {writable && balance > 0 && <button type="button" className="btn" onClick={() => setDialog("followup")}>{invoice.kind === "receivable" ? "Log reminder" : "Add note"}</button>}
            {writable && balance > 0 && <button type="button" className="btn btn-primary" onClick={() => setDialog("payment")}>Record payment</button>}
          </>
        }
      />
      <Panel title="Invoice">
        <Details columns={4} items={[
          [copy.party, partyHref ? <Link key="p" className="link" href={partyHref}>{party}</Link> : party],
          ["Invoice date", fmtDate(invoice.invoiceDate)], ["Terms", `${invoice.termsDays} days`], ["Due date", fmtDate(invoice.dueDate)],
          ["Amount", rupees(invoice.amount)], ["Balance", rupees(balance)],
          ["Order", invoice.orderId ? (orderHref ? <Link key="o" className="link" href={orderHref}>{invoice.orderId}</Link> : invoice.orderId) : "—"],
          ["ERP record", <span key="e" className="inline-flex items-center gap-2"><Badge>{invoice.erp}</Badge>{writable && invoice.erp === "Pending" && <button type="button" className="link text-[12.5px]" disabled={action.pending} onClick={() => action.run(() => validateWithErp({ id: invoice.id }))}>Confirm match</button>}</span>],
        ]} />
      </Panel>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Payments" flush>
          {invoice.payments.length ? (
            <table className="tbl">
              <thead><tr><th>Date</th><th>Mode</th><th>Reference</th><th className="num">Amount</th></tr></thead>
              <tbody>{invoice.payments.map((p, i) => <tr key={i}><td className="whitespace-nowrap">{fmtDate(p.on)}</td><td>{p.mode}</td><td>{p.ref}</td><td className="num">{rupees(p.amount)}</td></tr>)}</tbody>
            </table>
          ) : <Empty>No payment recorded yet.</Empty>}
        </Panel>
        <Panel title="Follow-up history" flush>
          {invoice.followUps.length ? (
            <ol className="divide-y divide-line">
              {[...invoice.followUps].reverse().map((f, i) => (
                <li key={i} className="px-4 py-2.5"><p className="text-ink">{f.note}</p><p className="text-[11.5px] text-muted">{f.channel} · {f.by} · {fmtDay(f.on)}</p></li>
              ))}
            </ol>
          ) : <Empty>No follow-up logged.</Empty>}
        </Panel>
      </div>
      <Modal open={dialog === "payment"} onClose={close} title="Record payment">
        <PaymentForm invoice={invoice} balance={balance} onClose={close} />
      </Modal>
      <Modal open={dialog === "followup"} onClose={close} title="Log follow-up">
        <FollowUpForm invoice={invoice} party={party} balance={balance} onClose={close} />
      </Modal>
    </>
  );
}

function PaymentForm({ invoice, balance, onClose }: { invoice: Invoice; balance: number; onClose: () => void }) {
  const { today } = useApp();
  const { run, pending, error } = useAction();
  const [amount, setAmount] = useState(String(balance));
  const [on, setOn] = useState(today);
  const [mode, setMode] = useState("RTGS");
  const [ref, setRef] = useState("");
  return (
    <Form submit="Record payment" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => recordPayment({ id: invoice.id, amount, on, mode, ref }), onClose)}>
      <Field label={`Amount (₹, ${rupees(balance)} open)`}><Input label="Payment amount" type="number" value={amount} onChange={setAmount} /></Field>
      <Field label="Payment date"><DatePicker label="Payment date" today={today} min={invoice.invoiceDate} max={today} value={on} onChange={setOn} /></Field>
      <Field label="Mode"><Select label="Payment mode" value={mode} onChange={setMode} options={toOptions(["RTGS", "NEFT", "Cheque", "LC", "UPI"])} /></Field>
      <Field label="Reference"><Input label="Payment reference" value={ref} onChange={setRef} maxLength={40} /></Field>
    </Form>
  );
}

function FollowUpForm({ invoice, party, balance, onClose }: { invoice: Invoice; party: string; balance: number; onClose: () => void }) {
  const { run, pending, error } = useAction();
  const [channel, setChannel] = useState("Email");
  const [note, setNote] = useState(invoice.kind === "receivable" ? `Reminder to ${party}: ${rupees(balance)} against ${invoice.id}, due ${fmtDate(invoice.dueDate)}.` : "");
  return (
    <Form submit="Save to history" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => logFollowUp({ id: invoice.id, channel, note }), onClose)}>
      <Field label="Channel" span><Select label="Channel" value={channel} onChange={setChannel} options={toOptions(["Email", "Phone", "Visit", "WhatsApp"])} /></Field>
      <Field label="Note" span><textarea className="input" rows={4} maxLength={500} aria-label="Follow-up note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Form>
  );
}
