"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { DataTable, Tabs } from "@/components/ui/data-table";
import { DatePicker, DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Field, Form, Input, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, Details, PageHeader, Panel, Stats } from "@/components/ui/primitives";
import { Select, toOptions } from "@/components/ui/select";
import { addLeadNote, createLead, moveLead } from "@/lib/actions";
import { ALLOY_CODES, PRODUCTS } from "@/lib/catalog";
import { addDays, fmtDate, fmtDay, inRange } from "@/lib/dates";
import { compactRupees, kg, num, pct, rupees } from "@/lib/format";
import { LEAD_STAGES, type Lead } from "@/lib/types";

export function LeadsView({ leads }: { leads: Lead[] }) {
  const { today, can } = useApp();
  const [view, setView] = useState<"board" | "list">("board");
  const [owner, setOwner] = useState("All");
  const [source, setSource] = useState("All");
  const [created, setCreated] = useState(() => dateFilter("All dates", today));
  const [adding, setAdding] = useState(false);
  const owners = [...new Set(leads.map((l) => l.owner))].sort();

  const rows = leads.filter((l) => (owner === "All" || l.owner === owner) && (source === "All" || l.source === source) && inRange(l.createdOn, created.range));
  const open = rows.filter((l) => l.stage !== "Won" && l.stage !== "Lost");
  const won = rows.filter((l) => l.stage === "Won");
  const decided = won.length + rows.filter((l) => l.stage === "Lost").length;

  const filters = (
    <>
      <Select label="Owner" prefix="Owner" className="!w-auto" value={owner} onChange={setOwner} options={toOptions(["All", ...owners])} />
      <Select label="Source" prefix="Source" className="!w-auto" value={source} onChange={setSource} options={toOptions(["All", "Email", "Website", "Referral", "Trade Show", "Repeat Business"])} />
      <DateRangeFilter label="Created" value={created} onChange={setCreated} today={today} presets={["All dates", "Last 30 days", "Last 90 days", "This month", "Last month", "Last 12 months"]} />
    </>
  );

  return (
    <>
      <PageHeader
        title="Leads"
        description="Prospects and repeat opportunities, from first contact to order."
        actions={can("leads.write") && <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={15} /> New lead</button>}
      />
      <div className="mb-4">
        <Stats columns={4} items={[
          { label: "Open leads", value: num(open.length) },
          { label: "Open pipeline", value: compactRupees(open.reduce((s, l) => s + l.value, 0)), note: "Monthly value" },
          { label: "Won", value: compactRupees(won.reduce((s, l) => s + l.value, 0)), tone: "good", note: `${won.length} leads` },
          { label: "Win rate", value: decided ? pct((won.length / decided) * 100) : "—", note: `${decided} decided` },
        ]} />
      </div>
      <Tabs value={view} onChange={setView} tabs={[{ id: "board", label: "Pipeline" }, { id: "list", label: "List" }]} />

      {view === "board" ? (
        <>
          <div className="mb-3 flex flex-wrap gap-2">{filters}</div>
          <div className="flex snap-x gap-3 overflow-x-auto pb-2">
            {LEAD_STAGES.map((stage) => {
              const column = rows.filter((l) => l.stage === stage).sort((a, b) => b.value - a.value);
              return (
                <section key={stage} aria-label={stage} className="w-[250px] shrink-0 snap-start rounded-md border border-line bg-[#eef0ee]">
                  <header className="flex items-baseline justify-between px-3 py-2">
                    <h2 className="text-[13px] font-bold">{stage} <span className="font-semibold text-muted">{column.length}</span></h2>
                    <span className="text-[11.5px] text-muted">{compactRupees(column.reduce((s, l) => s + l.value, 0))}</span>
                  </header>
                  <ul className="max-h-[60vh] space-y-2 overflow-y-auto px-2 pb-2">
                    {column.map((l) => (
                      <li key={l.id}>
                        <Link href={`/leads/${l.id}`} className="block rounded border border-line bg-white p-2.5 hover:border-brand">
                          <span className="block text-[13px] font-bold text-ink">{l.company}</span>
                          <span className="block text-[12px] text-muted">{l.alloy} {l.product} · {num(l.monthlyKg)} kg/month</span>
                          <span className="mt-1 flex justify-between text-[12px]">
                            <b className="text-ink">{compactRupees(l.value)}</b>
                            {stage !== "Won" && stage !== "Lost" && <span className={l.nextActionOn < today ? "font-bold text-bad" : "text-muted"}>Next {fmtDay(l.nextActionOn)}</span>}
                          </span>
                        </Link>
                      </li>
                    ))}
                    {!column.length && <li className="px-2 py-4 text-center text-[12px] text-muted">No leads</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <DataTable
          rows={rows}
          rowKey={(l) => l.id}
          href={(l) => `/leads/${l.id}`}
          search={(l) => `${l.id} ${l.company} ${l.contact} ${l.alloy}`}
          exportName="rajhans-leads"
          filters={filters}
          initialSort={{ column: 4, desc: true }}
          columns={[
            { header: "Company", cell: (l) => l.company, value: (l) => l.company },
            { header: "Stage", cell: (l) => <Badge>{l.stage}</Badge>, value: (l) => LEAD_STAGES.indexOf(l.stage) },
            { header: "Requirement", cell: (l) => `${l.alloy} ${l.product}`, value: (l) => l.alloy },
            { header: "Per month", cell: (l) => kg(l.monthlyKg), value: (l) => l.monthlyKg, align: "right" },
            { header: "Value", cell: (l) => compactRupees(l.value), value: (l) => l.value, align: "right" },
            { header: "Source", cell: (l) => l.source, value: (l) => l.source },
            { header: "Owner", cell: (l) => l.owner, value: (l) => l.owner },
            { header: "Next action", cell: (l) => `${l.nextAction}, ${fmtDay(l.nextActionOn)}`, value: (l) => l.nextActionOn },
          ]}
        />
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="New lead" wide>
        <NewLead onClose={() => setAdding(false)} />
      </Modal>
    </>
  );
}

function NewLead({ onClose }: { onClose: () => void }) {
  const { today } = useApp();
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [f, setF] = useState({ company: "", contact: "", email: "", country: "India", source: "", alloy: "", product: "", monthlyKg: "", value: "", nextAction: "", nextActionOn: addDays(today, 3) });
  const set = (key: keyof typeof f) => (value: string) => setF((s) => ({ ...s, [key]: value }));
  return (
    <Form submit="Add lead" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => createLead(f), (r) => { onClose(); router.push(`/leads/${r.id}`); })}>
      <Field label="Company"><Input label="Company" value={f.company} onChange={set("company")} /></Field>
      <Field label="Contact"><Input label="Contact" value={f.contact} onChange={set("contact")} /></Field>
      <Field label="Email"><Input label="Email" type="email" value={f.email} onChange={set("email")} /></Field>
      <Field label="Country"><Input label="Country" value={f.country} onChange={set("country")} /></Field>
      <Field label="Source"><Select label="Source" value={f.source} onChange={set("source")} options={toOptions(["Email", "Website", "Referral", "Trade Show", "Repeat Business"])} /></Field>
      <Field label="Alloy"><Select label="Alloy" value={f.alloy} onChange={set("alloy")} options={toOptions(ALLOY_CODES)} /></Field>
      <Field label="Product form"><Select label="Product form" value={f.product} onChange={set("product")} options={toOptions(PRODUCTS)} /></Field>
      <Field label="Monthly volume (kg)"><Input label="Monthly volume in kg" type="number" value={f.monthlyKg} onChange={set("monthlyKg")} /></Field>
      <Field label="Estimated monthly value (₹)"><Input label="Estimated monthly value" type="number" value={f.value} onChange={set("value")} /></Field>
      <Field label="Next action date"><DatePicker label="Next action date" today={today} min={today} value={f.nextActionOn} onChange={set("nextActionOn")} /></Field>
      <Field label="Next action" span><Input label="Next action" value={f.nextAction} onChange={set("nextAction")} /></Field>
    </Form>
  );
}

export function LeadDetail({ lead }: { lead: Lead }) {
  const { today, can, canSee } = useApp();
  const move = useAction();
  const note = useAction();
  const [text, setText] = useState("");
  const [nextAction, setNextAction] = useState(lead.nextAction);
  const [nextActionOn, setNextOn] = useState(lead.nextActionOn < today ? addDays(today, 3) : lead.nextActionOn);
  const writable = can("leads.write");

  return (
    <>
      <PageHeader
        back={{ href: "/leads", label: "Leads" }}
        title={lead.company}
        description={`${lead.id} · created ${fmtDate(lead.createdOn)} · owner ${lead.owner}`}
        actions={writable
          ? <Select label="Pipeline stage" prefix="Stage" className="!w-48" value={lead.stage} disabled={move.pending} onChange={(stage) => stage !== lead.stage && move.run(() => moveLead({ id: lead.id, stage }))} options={toOptions(LEAD_STAGES)} />
          : <Badge>{lead.stage}</Badge>}
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Panel title="Opportunity" className="lg:col-span-2">
          <Details columns={3} items={[
            ["Contact", lead.contact], ["Email", lead.email], ["Country", lead.country], ["Source", lead.source],
            ["Alloy", lead.alloy], ["Product", lead.product], ["Monthly volume", kg(lead.monthlyKg)], ["Monthly value", rupees(lead.value)],
            ["Next action", `${lead.nextAction} · ${fmtDate(lead.nextActionOn)}`],
            ["From inquiry", lead.inquiryId && canSee("inquiries") ? <Link key="i" className="link" href={`/inquiries/${lead.inquiryId}`}>{lead.inquiryId}</Link> : "—"],
          ]} />
        </Panel>
        <Panel title="History" flush>
          <ol className="max-h-80 divide-y divide-line overflow-y-auto">
            {[...lead.notes].reverse().map((n, i) => (
              <li key={i} className="px-4 py-2.5"><p className="text-[13px] text-ink">{n.text}</p><p className="text-[11.5px] text-muted">{n.by} · {fmtDay(n.at)}</p></li>
            ))}
          </ol>
        </Panel>
        {writable && (
          <Panel title="Add a note and set the next step" className="lg:col-span-2">
            <Form submit="Save" pending={note.pending} error={note.error} onSubmit={() => note.run(() => addLeadNote({ id: lead.id, note: text, nextAction, nextActionOn }), () => setText(""))}>
              <Field label="Note" span><textarea className="input" rows={3} maxLength={1000} aria-label="Note" value={text} onChange={(e) => setText(e.target.value)} /></Field>
              <Field label="Next action"><Input label="Next action" value={nextAction} onChange={setNextAction} /></Field>
              <Field label="When"><DatePicker label="Next action date" today={today} min={today} value={nextActionOn} onChange={setNextOn} /></Field>
            </Form>
          </Panel>
        )}
      </div>
    </>
  );
}
