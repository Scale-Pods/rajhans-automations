"use client";

import { Check, Minus } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { DataTable, Tabs } from "@/components/ui/data-table";
import { DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Field, Form, Input, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, PageHeader, Panel } from "@/components/ui/primitives";
import { Select } from "@/components/ui/select";
import { useParam } from "@/components/ui/use-param";
import { resetSampleData, saveSettings } from "@/lib/actions";
import { MODULES, ROLES, type RoleId, type SessionUser } from "@/lib/auth/roles";
import { inRange } from "@/lib/dates";
import { num } from "@/lib/format";
import type { AuditEvent, Settings } from "@/lib/types";

const MODULE_NAME: Record<string, string> = {
  dashboard: "Control tower", orders: "Orders", production: "Production", materials: "Material", dispatch: "Dispatch",
  inquiries: "Sales inbox", leads: "Leads", customers: "Customers", collections: "Collections", payables: "Supplier payments",
  analytics: "Analytics", hr: "HR", alerts: "Alerts", assistant: "AI assistant", admin: "Administration",
};

type Props = {
  users: SessionUser[];
  audit: AuditEvent[];
  settings: Settings;
  counts: { orders: number; invoices: number; inquiries: number };
  assistant: { ready: boolean; model: string };
};

export function AdminView({ users, audit, settings, counts, assistant }: Props) {
  const [tab, setTab] = useParam("tab", "access");
  return (
    <>
      <PageHeader title="Administration" description="Access, audit trail, platform settings and data sources." />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: "access", label: "Users & access" }, { id: "audit", label: "Audit trail" }, { id: "settings", label: "Settings" },
        { id: "sources", label: "Data sources" }, { id: "engagement", label: "Implementation & support" },
      ]} />
      {tab === "access" && <Access users={users} />}
      {tab === "audit" && <Audit audit={audit} />}
      {tab === "settings" && <SettingsForm settings={settings} />}
      {tab === "sources" && <Sources counts={counts} assistant={assistant} />}
      {tab === "engagement" && <Engagement />}
    </>
  );
}

function Access({ users }: { users: SessionUser[] }) {
  const roles = Object.entries(ROLES) as [RoleId, (typeof ROLES)[RoleId]][];
  return (
    <div className="space-y-4">
      <Panel title="Accounts" flush>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>What they do</th></tr></thead>
            <tbody>{users.map((u) => <tr key={u.id}><td><b className="text-ink">{u.name}</b><div className="text-[11.5px] text-muted">{u.title}</div></td><td>{u.email}</td><td><Badge tone="info">{ROLES[u.role].label}</Badge></td><td className="min-w-64">{ROLES[u.role].summary}</td></tr>)}</tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Module access by role" flush>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Module</th>{roles.map(([id, r]) => <th key={id} className="text-center">{r.label}</th>)}</tr></thead>
            <tbody>
              {MODULES.map((m) => (
                <tr key={m}>
                  <td className="whitespace-nowrap font-bold text-ink">{MODULE_NAME[m]}</td>
                  {roles.map(([id, r]) => (
                    <td key={id} className="text-center">
                      {r.modules.includes(m) ? <Check size={15} className="mx-auto text-brand" aria-label="Allowed" /> : <Minus size={15} className="mx-auto text-line-strong" aria-label="Not allowed" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function Audit({ audit }: { audit: AuditEvent[] }) {
  const { today } = useApp();
  const [period, setPeriod] = useState(() => dateFilter("All dates", today));
  const [user, setUser] = useState("All");
  const local = (at: string) => new Date(at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  const day = (at: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(at));
  return (
    <DataTable
      rows={audit.filter((a) => (user === "All" || a.user === user) && inRange(day(a.at), period.range))}
      rowKey={(a) => a.id}
      search={(a) => `${a.action} ${a.entityId} ${a.detail}`}
      exportName="rajhans-audit-trail"
      pageSize={20}
      columns={[
        { header: "When", cell: (a) => <span className="whitespace-nowrap">{local(a.at)}</span>, value: (a) => a.at },
        { header: "User", cell: (a) => <><b className="text-ink">{a.user}</b><span className="block text-[11.5px] text-muted">{a.role}</span></>, value: (a) => a.user },
        { header: "Action", cell: (a) => a.action, value: (a) => a.action },
        { header: "Record", cell: (a) => `${a.entity} ${a.entityId}`, value: (a) => a.entityId },
        { header: "Detail", cell: (a) => a.detail || "—", value: (a) => a.detail },
      ]}
      filters={
        <>
          <Select label="User" prefix="User" className="!w-52" value={user} onChange={setUser} options={["All", ...new Set(audit.map((a) => a.user))].map((v) => ({ value: v, label: v }))} />
          <DateRangeFilter label="Date" value={period} onChange={setPeriod} today={today} presets={["All dates", "Today", "Last 7 days", "Last 30 days"]} />
        </>
      }
    />
  );
}

function SettingsForm({ settings }: { settings: Settings }) {
  const save = useAction();
  const reset = useAction();
  const [days, setDays] = useState(settings.followUpDays.join(", "));
  const [escalate, setEscalate] = useState(settings.escalateHighUrgency ? "yes" : "no");
  const [horizon, setHorizon] = useState(String(settings.materialHorizonDays));
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Follow-ups and planning">
        <Form
          submit="Save settings"
          pending={save.pending}
          error={save.error}
          onSubmit={() => save.run(() => saveSettings({ followUpDays: days.split(/[,\s]+/).filter(Boolean).map(Number), escalateHighUrgency: escalate === "yes", materialHorizonDays: horizon }))}
        >
          <Field label="Follow-up days after a reply" span hint="Comma separated, up to day 21. The sequence stops when the customer responds.">
            <Input label="Follow-up days" value={days} onChange={setDays} />
          </Field>
          <Field label="Escalate unanswered high-urgency inquiries">
            <Select label="Escalation" value={escalate} onChange={setEscalate} options={[{ value: "yes", label: "Yes, after 3 days" }, { value: "no", label: "No" }]} />
          </Field>
          <Field label="Material requirement window (days)"><Input label="Material window in days" type="number" value={horizon} onChange={setHorizon} /></Field>
        </Form>
      </Panel>
      <Panel title="Sample data">
        <p className="mb-3 text-[13px]">Restore the original sample records. Everything entered since will be removed.</p>
        <button type="button" className="btn" onClick={() => setConfirming(true)}>Restore sample data</button>
      </Panel>
      <Modal open={confirming} onClose={() => setConfirming(false)} title="Restore sample data?">
        <p className="mb-4 text-[13px]">All orders, payments, replies and other changes made in this environment will be lost.</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => setConfirming(false)}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={reset.pending} onClick={() => reset.run(() => resetSampleData(), () => setConfirming(false))}>Restore</button>
        </div>
      </Modal>
    </div>
  );
}

function Sources({ counts, assistant }: { counts: Props["counts"]; assistant: Props["assistant"] }) {
  const sources = [
    { name: "Existing ERP", role: "Primary system of record", state: "Awaiting discovery", note: `${num(counts.orders)} sample orders stand in until APIs, database access or exports are agreed.` },
    { name: "Excel / operations sheets", role: "Supplementary operational data", state: "Awaiting discovery", note: "To be mapped in Phase 1." },
    { name: "Business email", role: "Customer inquiries and communication", state: "Not connected", note: `Emails are captured by hand for now (${num(counts.inquiries)} sample inquiries).` },
    { name: "Finance records", role: "Invoices, payments and terms", state: "Awaiting discovery", note: `${num(counts.invoices)} sample invoices.` },
    { name: "Central database (Supabase)", role: "Operational data layer and access management", state: "Not connected", note: "Running on the local sample store." },
    { name: "Claude API", role: "Assistant, drafting and recommendations", state: assistant.ready ? "Active" : "Not connected", note: assistant.ready ? `Model ${assistant.model}.` : "Add ANTHROPIC_API_KEY to .env.local." },
  ];
  return (
    <>
      <Panel flush>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Source</th><th>Used for</th><th>State</th><th>Notes</th></tr></thead>
            <tbody>{sources.map((s) => <tr key={s.name}><td className="font-bold text-ink">{s.name}</td><td>{s.role}</td><td><Badge tone={s.state === "Active" ? "good" : "warn"}>{s.state}</Badge></td><td className="min-w-64">{s.note}</td></tr>)}</tbody>
          </table>
        </div>
      </Panel>
      <p className="mt-3 text-[13px] text-muted">The existing ERP remains the system of record. This platform is a visibility and decision-support layer on top of it, not a replacement.</p>
    </>
  );
}

const PHASES = [
  ["Phase 1", "Discovery & data mapping", "Understand the existing ERP, map Excel files and operational data, identify APIs and integration options, finalise data requirements and access permissions."],
  ["Phase 2", "Core operations platform", "Build the dashboard, integrate order and delivery information, develop the dispatch readiness view and management reporting."],
  ["Phase 3", "Intelligence & automation", "Production planning recommendations, material and procurement visibility, email automation, collections and supplier payment tracking."],
  ["Phase 4", "Testing & optimisation", "Validate against ERP records, run controlled pilot workflows, collect feedback, refine logic and recommendations, deploy approved modules."],
];

const SCOPE: [string, number][] = [
  ["Discovery & process blueprint", 40000], ["Core platform, ERP integration & security", 85000],
  ["Module 1: Management control tower", 45000], ["Module 2: Order & delivery management", 55000],
  ["Module 3: Intelligent production planning", 65000], ["Module 4: Raw material & procurement visibility", 45000],
  ["Module 5: Dispatch readiness control tower", 40000], ["Module 6: Sales inquiry & email automation", 55000],
  ["Module 7: Customer collections & supplier payments", 35000], ["Module 8: AI business assistant", 30000],
  ["Deployment, UAT, go-live & hypercare", 32000],
];

const SUPPORT = [
  ["Pay per change", "₹2,199 + GST per change", "Minor configuration or workflow changes as needed. No monthly commitment."],
  ["Essential", "₹12,890 + GST per month", "Technical support and maintenance, up to 5 minor configuration changes a month."],
  ["Managed operations (recommended)", "₹27,840 + GST per month", "Managed support and maintenance, up to 10 minor enhancements a month."],
];

const RUNNING = [
  ["Claude API", "Document extraction, analysis, recommendations, assistant", "₹948–2,843"],
  ["Supabase", "Central database, operational data layer, access management", "₹2,369"],
  ["Vercel", "Dashboard and application hosting", "₹1,895"],
  ["n8n hosting (optional)", "Workflow automation and notifications, if not covered by retainer", "₹1,895–4,738"],
];

function Engagement() {
  return (
    <div className="space-y-4">
      <Panel title="Implementation roadmap">
        <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PHASES.map(([n, title, text]) => (
            <li key={n} className="border-t-2 border-brand pt-2">
              <div className="text-[11.5px] font-bold text-muted">{n}</div>
              <div className="font-bold text-ink">{title}</div>
              <p className="mt-1 text-[12.5px]">{text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[12.5px] text-muted">21 days of post-go-live hypercare are included. Sequencing and timelines depend on ERP and data-source discovery.</p>
      </Panel>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title="One-time implementation" flush>
          <table className="tbl">
            <thead><tr><th>Scope</th><th className="num">Investment</th></tr></thead>
            <tbody>
              {SCOPE.map(([item, cost]) => <tr key={item}><td>{item}</td><td className="num">₹{num(cost)}</td></tr>)}
              <tr><td className="font-extrabold text-ink">Total, GST additional</td><td className="num font-extrabold text-ink">₹{num(SCOPE.reduce((s, [, c]) => s + c, 0))}</td></tr>
            </tbody>
          </table>
        </Panel>
        <div className="space-y-4">
          <Panel title="Ongoing support (choose one, after hypercare)" flush>
            <table className="tbl">
              <thead><tr><th>Option</th><th>Fee</th><th>Covers</th></tr></thead>
              <tbody>{SUPPORT.map(([name, fee, text]) => <tr key={name}><td className="font-bold text-ink">{name}</td><td>{fee}</td><td>{text}</td></tr>)}</tbody>
            </table>
            <p className="border-t border-line px-4 py-2 text-[12px] text-muted">New modules and major scope changes are quoted separately. Third-party consumption is not included in support fees.</p>
          </Panel>
          <Panel title="Estimated monthly platform costs" flush>
            <table className="tbl">
              <thead><tr><th>Platform</th><th>Purpose</th><th className="num">Per month</th></tr></thead>
              <tbody>{RUNNING.map(([name, purpose, cost]) => <tr key={name}><td className="font-bold text-ink">{name}</td><td>{purpose}</td><td className="num">{cost}</td></tr>)}</tbody>
            </table>
            <p className="border-t border-line px-4 py-2 text-[12px] text-muted">Core total ₹5,212–7,107, excluding the optional n8n hosting, taxes and usage-based messaging services.</p>
          </Panel>
        </div>
      </div>
      <p className="text-[12.5px] text-muted">Prepared by ScalePods · Raunak Kumar (raunak@scalepods.co) · Adnan Shaikh (adnan@scalepods.co)</p>
    </div>
  );
}
