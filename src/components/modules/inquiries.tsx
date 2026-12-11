"use client";

import { Mail, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { DataTable } from "@/components/ui/data-table";
import { DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Field, Form, Input, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, Details, PageHeader, Panel, Stats } from "@/components/ui/primitives";
import { Select, toOptions } from "@/components/ui/select";
import { useParam } from "@/components/ui/use-param";
import { captureInquiry, closeInquiry, convertToLead, decideQuote, generateDraft, recordCustomerReply, saveDraft, sendFollowUp, sendReply } from "@/lib/actions";
import { addDays, fmtDate, fmtDay, inRange } from "@/lib/dates";
import { kg, num } from "@/lib/format";
import type { Inquiry } from "@/lib/types";

type Row = {
  id: string; company: string; subject: string; received: string; category: string; lastResponse: string;
  status: string; urgency: string; owner: string; followUp: string; escalated: boolean;
};

const STATUSES = ["Open", "New", "Draft Ready", "Pending Approval", "Awaiting Reply", "Responded", "Closed", "Escalated", "All"];

export function InboxView({ rows, followUpDays }: { rows: Row[]; followUpDays: number[] }) {
  const { today, can } = useApp();
  const [status, setStatus] = useParam("status", "Open");
  const [category, setCategory] = useState("All");
  const [received, setReceived] = useState(() => dateFilter("All dates", today));
  const [capturing, setCapturing] = useState(false);

  const filtered = rows.filter((r) =>
    (status === "All" || (status === "Open" ? r.status !== "Closed" && r.status !== "Responded" : status === "Escalated" ? r.escalated : r.status === status)) &&
    (category === "All" || r.category === category) &&
    inRange(r.received, received.range));

  return (
    <>
      <PageHeader
        title="Sales inbox"
        description={`Inquiries are captured, categorised and followed up on day ${followUpDays.join(", ")} until the customer replies.`}
        actions={can("inquiries.write") && <button type="button" className="btn btn-primary" onClick={() => setCapturing(true)}><Plus size={15} /> Capture email</button>}
      />
      <div className="mb-4">
        <Stats columns={5} items={[
          { label: "New", value: num(rows.filter((r) => r.status === "New").length), tone: "warn" },
          { label: "Drafts ready", value: num(rows.filter((r) => r.status === "Draft Ready").length) },
          { label: "Pending approval", value: num(rows.filter((r) => r.status === "Pending Approval").length) },
          { label: "Awaiting reply", value: num(rows.filter((r) => r.status === "Awaiting Reply").length) },
          { label: "Escalated", value: num(rows.filter((r) => r.escalated).length), tone: "bad" },
        ]} />
      </div>
      <DataTable
        rows={filtered}
        rowKey={(r) => r.id}
        href={(r) => `/inquiries/${r.id}`}
        search={(r) => `${r.id} ${r.company} ${r.subject} ${r.owner}`}
        exportName="rajhans-inquiries"
        initialSort={{ column: 3, desc: true }}
        columns={[
          { header: "Customer", cell: (r) => r.company, value: (r) => r.company },
          { header: "Inquiry", cell: (r) => <>{r.subject}<span className="block text-[11.5px] text-muted">{r.id} · {r.owner}</span></>, value: (r) => r.subject },
          { header: "Category", cell: (r) => r.category, value: (r) => r.category },
          { header: "Received", cell: (r) => fmtDay(r.received), value: (r) => r.received },
          { header: "Last response", cell: (r) => (r.lastResponse ? fmtDay(r.lastResponse) : "—"), value: (r) => r.lastResponse },
          { header: "Next follow-up", cell: (r) => (r.followUp ? <span className={r.followUp <= today ? "font-bold text-warn" : ""}>{fmtDay(r.followUp)}</span> : "—"), value: (r) => r.followUp },
          { header: "Urgency", cell: (r) => <Badge>{r.urgency}</Badge>, value: (r) => ({ High: 0, Medium: 1, Low: 2 })[r.urgency as "High"] },
          { header: "Status", cell: (r) => <span className="inline-flex flex-wrap gap-1"><Badge>{r.status}</Badge>{r.escalated && <Badge tone="bad">Escalated</Badge>}</span>, value: (r) => r.status },
        ]}
        filters={
          <>
            <Select label="Status" prefix="Status" className="!w-auto" value={status} onChange={setStatus} options={toOptions(STATUSES)} />
            <Select label="Category" prefix="Category" className="!w-auto" value={category} onChange={setCategory} options={toOptions(["All", "New Inquiry", "Follow-Up", "Quotation", "Existing Customer"])} />
            <DateRangeFilter label="Received" value={received} onChange={setReceived} today={today} presets={["All dates", "Today", "Last 7 days", "Last 30 days", "This month", "Last 90 days"]} />
          </>
        }
      />
      <Modal open={capturing} onClose={() => setCapturing(false)} title="Capture an incoming email" wide>
        <Capture onClose={() => setCapturing(false)} />
      </Modal>
    </>
  );
}

function Capture({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [f, setF] = useState({ from: "", contact: "", email: "", subject: "", body: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((s) => ({ ...s, [key]: value }));
  return (
    <Form submit="Capture" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => captureInquiry(f), (r) => { onClose(); router.push(`/inquiries/${r.id}`); })}>
      <Field label="Company"><Input label="Company" value={f.from} onChange={set("from")} /></Field>
      <Field label="Contact name"><Input label="Contact name" value={f.contact} onChange={set("contact")} /></Field>
      <Field label="Email"><Input label="Email" type="email" value={f.email} onChange={set("email")} /></Field>
      <Field label="Subject"><Input label="Subject" value={f.subject} onChange={set("subject")} /></Field>
      <Field label="Email text" span hint="Alloy, product, quantity and urgency are read from the text. Live mailbox capture connects during integration.">
        <textarea className="input" rows={6} maxLength={4000} aria-label="Email text" value={f.body} onChange={(e) => set("body")(e.target.value)} />
      </Field>
    </Form>
  );
}

export function InquiryDetail({ inquiry, nextFollowUp, escalated }: {
  inquiry: Inquiry;
  nextFollowUp: { day: number; date: string; overdue: boolean } | null;
  escalated: boolean;
}) {
  const { can, canSee } = useApp();
  const router = useRouter();
  const action = useAction();
  const [draft, setDraft] = useState(inquiry.draft);
  const [rate, setRate] = useState(inquiry.quoteRate ? String(inquiry.quoteRate) : "");
  const [synced, setSynced] = useState(inquiry);
  const [replying, setReplying] = useState(false);
  // Pick up a newly generated or cleared draft after the server saves it.
  if (synced.draft !== inquiry.draft || synced.quoteRate !== inquiry.quoteRate) {
    setSynced(inquiry);
    setDraft(inquiry.draft);
    setRate(inquiry.quoteRate ? String(inquiry.quoteRate) : "");
  }
  const writable = can("inquiries.write") && inquiry.status !== "Closed";
  const dirty = draft !== inquiry.draft || rate !== (inquiry.quoteRate ? String(inquiry.quoteRate) : "");
  const id = inquiry.id;

  return (
    <>
      <PageHeader
        back={{ href: "/inquiries", label: "Sales inbox" }}
        title={`${inquiry.customerName} · ${inquiry.subject}`}
        description={`${inquiry.id} · received ${fmtDate(inquiry.receivedOn)} · handled by ${inquiry.owner}`}
        actions={
          <>
            <Badge>{inquiry.status}</Badge>
            {escalated && <Badge tone="bad">Escalated</Badge>}
            {can("leads.write") && !inquiry.leadId && <button type="button" className="btn" disabled={action.pending} onClick={() => action.run(() => convertToLead({ id }), (r) => router.push(`/leads/${r.id}`))}>Convert to lead</button>}
            {writable && <button type="button" className="btn" disabled={action.pending} onClick={() => action.run(() => closeInquiry({ id }))}>Close</button>}
          </>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Panel title="Conversation" flush>
            <ol className="divide-y divide-line">
              {inquiry.thread.map((m, i) => (
                <li key={i} className={`px-4 py-3 ${m.direction === "out" ? "bg-brand-soft/40" : ""}`}>
                  <div className="mb-1 flex items-center gap-2 text-[12px] text-muted">
                    <Mail size={13} aria-hidden /> <b className="text-ink">{m.by}</b> {m.direction === "out" ? "replied" : "wrote"} · {fmtDay(m.at)}
                  </div>
                  <p className="whitespace-pre-wrap break-words text-[13.5px]">{m.text}</p>
                </li>
              ))}
            </ol>
          </Panel>

          {inquiry.status !== "Closed" && (can("inquiries.write") || inquiry.draft) && (
            <Panel
              title="Reply"
              actions={writable && <button type="button" className="btn btn-sm" disabled={action.pending} onClick={() => action.run(() => generateDraft({ id }))}><Sparkles size={14} /> Draft with AI</button>}
            >
              <textarea className="input" rows={9} aria-label="Reply draft" maxLength={5000} readOnly={!writable} placeholder="Write a reply, or use Draft with AI." value={draft} onChange={(e) => setDraft(e.target.value)} />
              {writable && (
                <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                  <div className="w-44">
                    <span className="label">Quoted rate (₹/kg, optional)</span>
                    <Input label="Quoted rate per kg" type="number" value={rate} onChange={setRate} />
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className="btn" disabled={action.pending || !dirty || !draft.trim()} onClick={() => action.run(() => saveDraft({ id, draft, quoteRate: rate || 0 }))}>Save draft</button>
                    <button type="button" className="btn btn-primary" disabled={action.pending || dirty || !inquiry.draft || inquiry.status === "Pending Approval"} onClick={() => action.run(() => sendReply({ id }))}>
                      {Boolean(inquiry.quoteRate) && !inquiry.approvedBy ? "Send for approval" : "Mark as sent"}
                    </button>
                  </div>
                </div>
              )}
              <p className="mt-3 text-[12px] text-muted">
                {inquiry.approvedBy ? `Pricing approved by ${inquiry.approvedBy}.` : "A person reviews every reply. Anything with pricing needs Management approval before it can be sent."}
                {dirty && writable ? " Save your changes before sending." : ""}
              </p>
              {inquiry.status === "Pending Approval" && can("quote.approve") && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded bg-warn-soft px-3 py-2.5">
                  <span className="mr-auto text-[13px] font-bold text-warn">This quotation is waiting for your approval.</span>
                  <button type="button" className="btn btn-sm btn-primary" disabled={action.pending} onClick={() => action.run(() => decideQuote({ id, approve: true }))}>Approve</button>
                  <button type="button" className="btn btn-sm" disabled={action.pending} onClick={() => action.run(() => decideQuote({ id, approve: false }))}>Return to sales</button>
                </div>
              )}
            </Panel>
          )}
        </div>

        <div className="space-y-4">
          <Panel title="Categorisation">
            <Details items={[
              ["Customer", inquiry.customerId && canSee("customers") ? <Link key="c" className="link" href={`/customers/${inquiry.customerId}`}>{inquiry.customerName}</Link> : inquiry.customerName],
              ["Email", inquiry.email], ["Category", inquiry.category], ["Urgency", <Badge key="u">{inquiry.urgency}</Badge>],
              ["Alloy", inquiry.alloy], ["Product", inquiry.product], ["Quantity", inquiry.qtyKg ? kg(inquiry.qtyKg) : "Not stated"],
              ["Lead", inquiry.leadId ? (canSee("leads") ? <Link key="l" className="link" href={`/leads/${inquiry.leadId}`}>{inquiry.leadId}</Link> : inquiry.leadId) : "Not tracked"],
            ]} />
          </Panel>
          <Panel title="Follow-up sequence">
            {inquiry.followUp ? (
              <>
                <ol className="space-y-1.5">
                  {inquiry.followUp.steps.map((s) => (
                    <li key={s.day} className="flex items-center justify-between gap-3 text-[13px]">
                      <span>Day {s.day} · {fmtDay(addDays(inquiry.followUp!.startedOn, s.day))}</span>
                      <Badge tone={s.sentOn ? "good" : "neutral"}>{s.sentOn ? "Sent" : inquiry.followUp!.active ? "Scheduled" : "Cancelled"}</Badge>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-[12px] text-muted">
                  {inquiry.followUp.active ? (nextFollowUp?.overdue ? "A follow-up is due now." : "Stops automatically when the customer replies.") : `Stopped: ${inquiry.followUp.stoppedReason ?? "sequence finished"}.`}
                </p>
              </>
            ) : <p className="text-[13px] text-muted">Starts when the first reply is sent.</p>}
            {writable && (
              <div className="mt-3 flex flex-wrap gap-2">
                {inquiry.followUp?.active && <button type="button" className="btn btn-sm" disabled={action.pending} onClick={() => action.run(() => sendFollowUp({ id }))}>Send follow-up now</button>}
                <button type="button" className="btn btn-sm" onClick={() => setReplying(true)}>Log customer reply</button>
              </div>
            )}
          </Panel>
        </div>
      </div>
      <Modal open={replying} onClose={() => setReplying(false)} title="Log customer reply">
        <CustomerReply id={id} onClose={() => setReplying(false)} />
      </Modal>
    </>
  );
}

function CustomerReply({ id, onClose }: { id: string; onClose: () => void }) {
  const { run, pending, error } = useAction();
  const [message, setMessage] = useState("");
  return (
    <Form submit="Save reply" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => recordCustomerReply({ id, message }), onClose)}>
      <Field label="What the customer wrote" span>
        <textarea className="input" rows={5} maxLength={4000} aria-label="Customer's reply" value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
    </Form>
  );
}
