"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { RankBars, TimeChart } from "@/components/ui/charts";
import { DataTable, Tabs } from "@/components/ui/data-table";
import { DatePicker, DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { Field, Form, Input, useAction } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Badge, Details, Empty, PageHeader, Panel, Stats } from "@/components/ui/primitives";
import { Select, toOptions } from "@/components/ui/select";
import { useParam } from "@/components/ui/use-param";
import { addEmployee, applyLeave, decideLeave, markAttendance } from "@/lib/actions";
import { DEPARTMENTS } from "@/lib/catalog";
import { addDays, fmtDate, fmtDay, fmtLong, inRange, toUTC } from "@/lib/dates";
import { num, pct, rupees } from "@/lib/format";
import type { Employee, LeaveRequest } from "@/lib/types";

type Person = Omit<Employee, "monthlyCtc" | "phone" | "email">;
const DEPT_NAMES = DEPARTMENTS.map((d) => d[0]);
const MARK: Record<string, string> = { P: "Present", A: "Absent", L: "On leave", W: "Weekly off", "": "Not marked" };
const SHIFTS = ["A", "B", "C", "General"];

export function HrView({ employees, leaves }: { employees: Person[]; leaves: LeaveRequest[] }) {
  const { today, can } = useApp();
  const [tab, setTab] = useParam("tab", "overview");
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const present = employees.filter((e) => e.attendance[today] === "P").length;
  const pending = leaves.filter((l) => l.status === "Pending").length;

  return (
    <>
      <PageHeader
        title="People & HR"
        description="Workforce, attendance, shifts and leave."
        actions={can("hr.write") && (
          <>
            <button type="button" className="btn" onClick={() => setLeaving(true)}>New leave request</button>
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={15} /> Add employee</button>
          </>
        )}
      />
      <div className="mb-4">
        <Stats columns={4} items={[
          { label: "Headcount", value: num(employees.length) },
          { label: "Present today", value: num(present), tone: "good", note: pct((present / employees.length) * 100) },
          { label: "On leave today", value: num(employees.filter((e) => e.attendance[today] === "L").length) },
          { label: "Leave to decide", value: num(pending), tone: pending ? "warn" : undefined },
        ]} />
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: "overview", label: "Overview" }, { id: "employees", label: "Employees" },
        { id: "attendance", label: "Attendance" }, { id: "leave", label: "Leave", count: pending || undefined },
      ]} />
      {tab === "overview" && <Overview employees={employees} />}
      {tab === "employees" && <Directory employees={employees} />}
      {tab === "attendance" && <Attendance employees={employees} />}
      {tab === "leave" && <Leave employees={employees} leaves={leaves} />}

      <Modal open={adding} onClose={() => setAdding(false)} title="Add employee" wide>
        <EmployeeForm onClose={() => setAdding(false)} />
      </Modal>
      <Modal open={leaving} onClose={() => setLeaving(false)} title="New leave request">
        <LeaveForm employees={employees} onClose={() => setLeaving(false)} />
      </Modal>
    </>
  );
}

function Overview({ employees }: { employees: Person[] }) {
  const { today } = useApp();
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const rate = days.map((d) => {
    const marked = employees.filter((e) => e.attendance[d] && e.attendance[d] !== "W");
    return marked.length ? Math.round((marked.filter((e) => e.attendance[d] === "P").length / marked.length) * 100) : 0;
  });
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Attendance, last 30 days" className="lg:col-span-2">
        <TimeChart type="line" labels={days.map(fmtDay)} series={[{ name: "Present", values: rate }]} format={(v) => `${Math.round(v)}%`} summary="Share of rostered employees present each day" />
      </Panel>
      <Panel title="Headcount by department">
        <RankBars items={DEPT_NAMES.map((d) => ({ label: d, value: employees.filter((e) => e.department === d).length })).sort((a, b) => b.value - a.value)} format={num} />
      </Panel>
      <Panel title="Present today by shift">
        <RankBars color="#2a6fbb" items={SHIFTS.map((s) => {
          const rows = employees.filter((e) => e.shift === s);
          return { label: s === "General" ? "General shift" : `Shift ${s}`, value: rows.filter((e) => e.attendance[today] === "P").length, note: `of ${rows.length}` };
        })} format={num} />
      </Panel>
    </div>
  );
}

function Directory({ employees }: { employees: Person[] }) {
  const [department, setDepartment] = useState("All");
  const [shift, setShift] = useState("All");
  return (
    <DataTable
      rows={employees.filter((e) => (department === "All" || e.department === department) && (shift === "All" || e.shift === shift))}
      rowKey={(e) => e.id}
      href={(e) => `/hr/${e.id}`}
      search={(e) => `${e.id} ${e.name} ${e.designation} ${e.department}`}
      exportName="rajhans-employees"
      columns={[
        { header: "ID", cell: (e) => e.id, value: (e) => e.id },
        { header: "Name", cell: (e) => <b className="text-ink">{e.name}</b>, value: (e) => e.name },
        { header: "Department", cell: (e) => e.department, value: (e) => e.department },
        { header: "Designation", cell: (e) => e.designation, value: (e) => e.designation },
        { header: "Shift", cell: (e) => e.shift, value: (e) => e.shift },
        { header: "Joined", cell: (e) => fmtDate(e.joinedOn), value: (e) => e.joinedOn },
        { header: "Status", cell: (e) => <Badge>{e.status}</Badge>, value: (e) => e.status },
      ]}
      filters={
        <>
          <Select label="Department" prefix="Department" className="!w-56" value={department} onChange={setDepartment} options={toOptions(["All", ...DEPT_NAMES])} />
          <Select label="Shift" prefix="Shift" className="!w-auto" value={shift} onChange={setShift} options={toOptions(["All", ...SHIFTS])} />
        </>
      }
    />
  );
}

function Attendance({ employees }: { employees: Person[] }) {
  const { today, can } = useApp();
  const action = useAction();
  const [date, setDate] = useState(today);
  const [department, setDepartment] = useState("All");
  const [mark, setMark] = useState("All");
  const inDept = employees.filter((e) => department === "All" || e.department === department);
  const rows = inDept.filter((e) => mark === "All" || MARK[e.attendance[date] ?? ""] === mark);
  const count = (code: string) => inDept.filter((e) => (e.attendance[date] ?? "") === code).length;

  return (
    <>
      <p className="mb-2 text-[13px] text-muted">{fmtLong(date)}: <b className="text-ink">{count("P")}</b> present, <b className="text-ink">{count("A")}</b> absent, <b className="text-ink">{count("L")}</b> on leave, <b className="text-ink">{count("")}</b> not marked.</p>
      <DataTable
        rows={rows}
        rowKey={(e) => e.id}
        href={(e) => `/hr/${e.id}`}
        search={(e) => `${e.id} ${e.name}`}
        exportName={`rajhans-attendance-${date}`}
        columns={[
          { header: "Name", cell: (e) => e.name, value: (e) => e.name },
          { header: "ID", cell: (e) => e.id, value: (e) => e.id },
          { header: "Department", cell: (e) => e.department, value: (e) => e.department },
          { header: "Shift", cell: (e) => e.shift, value: (e) => e.shift },
          {
            header: "Attendance",
            cell: (e) => can("hr.write") ? (
              <Select label={`Attendance for ${e.name}`} className="!h-8 !w-36" disabled={action.pending} value={e.attendance[date] ?? ""} placeholder="Not marked"
                onChange={(code) => action.run(() => markAttendance({ employeeId: e.id, date, code }))}
                options={["P", "A", "L", "W"].map((c) => ({ value: c, label: MARK[c] }))} />
            ) : <Badge>{MARK[e.attendance[date] ?? ""]}</Badge>,
            value: (e) => MARK[e.attendance[date] ?? ""],
          },
        ]}
        filters={
          <>
            <span className="w-44"><DatePicker label="Attendance date" today={today} min={addDays(today, -29)} max={today} value={date} onChange={setDate} /></span>
            <Select label="Department" prefix="Department" className="!w-56" value={department} onChange={setDepartment} options={toOptions(["All", ...DEPT_NAMES])} />
            <Select label="Mark" prefix="Mark" className="!w-auto" value={mark} onChange={setMark} options={toOptions(["All", "Present", "Absent", "On leave", "Weekly off", "Not marked"])} />
          </>
        }
      />
    </>
  );
}

function Leave({ employees, leaves }: { employees: Person[]; leaves: LeaveRequest[] }) {
  const { today, can } = useApp();
  const action = useAction();
  const [status, setStatus] = useState("All");
  const [period, setPeriod] = useState(() => dateFilter("All dates", today));
  const byId = new Map(employees.map((e) => [e.id, e]));
  const rows = leaves.filter((l) => (status === "All" || l.status === status) && inRange(l.from, period.range));
  return (
    <DataTable
      rows={rows}
      rowKey={(l) => l.id}
      search={(l) => `${l.id} ${byId.get(l.employeeId)?.name}`}
      exportName="rajhans-leave"
      initialSort={{ column: 6, desc: true }}
      columns={[
        { header: "Request", cell: (l) => <b className="text-ink">{l.id}</b>, value: (l) => l.id },
        { header: "Employee", cell: (l) => <Link className="link" href={`/hr/${l.employeeId}`}>{byId.get(l.employeeId)?.name}</Link>, value: (l) => byId.get(l.employeeId)?.name ?? "" },
        { header: "Type", cell: (l) => l.type, value: (l) => l.type },
        { header: "Dates", cell: (l) => `${fmtDay(l.from)} – ${fmtDay(l.to)}`, value: (l) => l.from },
        { header: "Days", cell: (l) => l.days, value: (l) => l.days, align: "right" },
        { header: "Reason", cell: (l) => l.reason, value: (l) => l.reason },
        { header: "Applied", cell: (l) => fmtDay(l.appliedOn), value: (l) => l.appliedOn },
        {
          header: "Status",
          cell: (l) => l.status === "Pending" && can("hr.write") ? (
            <span className="inline-flex gap-1">
              <button type="button" className="btn btn-sm btn-primary" disabled={action.pending} onClick={() => action.run(() => decideLeave({ id: l.id, approve: true }))}>Approve</button>
              <button type="button" className="btn btn-sm" disabled={action.pending} onClick={() => action.run(() => decideLeave({ id: l.id, approve: false }))}>Reject</button>
            </span>
          ) : <Badge>{l.status}</Badge>,
          value: (l) => ({ Pending: 0, Approved: 1, Rejected: 2 })[l.status],
        },
      ]}
      filters={
        <>
          <Select label="Status" prefix="Status" className="!w-auto" value={status} onChange={setStatus} options={toOptions(["All", "Pending", "Approved", "Rejected"])} />
          <DateRangeFilter label="Starting" value={period} onChange={setPeriod} today={today} presets={["All dates", "Next 7 days", "Next 30 days", "Last 30 days", "Last 90 days"]} />
        </>
      }
    />
  );
}

function EmployeeForm({ onClose }: { onClose: () => void }) {
  const { today } = useApp();
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [f, setF] = useState({ name: "", department: "", designation: "", shift: "", joinedOn: today, phone: "", email: "", monthlyCtc: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((s) => ({ ...s, [key]: value }));
  return (
    <Form submit="Add employee" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => addEmployee(f), (r) => { onClose(); router.push(`/hr/${r.id}`); })}>
      <Field label="Full name"><Input label="Full name" value={f.name} onChange={set("name")} /></Field>
      <Field label="Department"><Select label="Department" value={f.department} onChange={set("department")} options={toOptions(DEPT_NAMES)} /></Field>
      <Field label="Designation"><Input label="Designation" value={f.designation} onChange={set("designation")} /></Field>
      <Field label="Shift"><Select label="Shift" value={f.shift} onChange={set("shift")} options={toOptions(SHIFTS)} /></Field>
      <Field label="Joining date"><DatePicker label="Joining date" today={today} value={f.joinedOn} onChange={set("joinedOn")} /></Field>
      <Field label="Monthly CTC (₹)"><Input label="Monthly CTC" type="number" value={f.monthlyCtc} onChange={set("monthlyCtc")} /></Field>
      <Field label="Phone"><Input label="Phone" type="tel" value={f.phone} onChange={set("phone")} /></Field>
      <Field label="Email"><Input label="Email" type="email" value={f.email} onChange={set("email")} /></Field>
    </Form>
  );
}

function LeaveForm({ employees, onClose, employeeId = "" }: { employees: { id: string; name: string; department: string }[]; onClose: () => void; employeeId?: string }) {
  const { today } = useApp();
  const { run, pending, error } = useAction();
  const [f, setF] = useState({ employeeId, type: "Casual", from: today, to: today, reason: "" });
  const set = (key: keyof typeof f) => (value: string) => setF((s) => ({ ...s, [key]: value }));
  return (
    <Form submit="Submit request" pending={pending} error={error} onCancel={onClose} onSubmit={() => run(() => applyLeave(f), onClose)}>
      <Field label="Employee" span><Select label="Employee" value={f.employeeId} onChange={set("employeeId")} options={employees.map((e) => ({ value: e.id, label: e.name, hint: `${e.id} · ${e.department}` }))} /></Field>
      <Field label="Type"><Select label="Leave type" value={f.type} onChange={set("type")} options={toOptions(["Casual", "Sick", "Earned"])} /></Field>
      <Field label="Reason"><Input label="Reason" value={f.reason} onChange={set("reason")} /></Field>
      <Field label="From"><DatePicker label="From date" today={today} value={f.from} onChange={(from) => setF((s) => ({ ...s, from, to: s.to < from ? from : s.to }))} /></Field>
      <Field label="To"><DatePicker label="To date" today={today} min={f.from} value={f.to} onChange={set("to")} /></Field>
    </Form>
  );
}

export function EmployeeDetail({ employee, leaves }: { employee: Employee; leaves: LeaveRequest[] }) {
  const { today, can } = useApp();
  const [leaving, setLeaving] = useState(false);
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const marked = days.filter((d) => employee.attendance[d] && employee.attendance[d] !== "W");
  const presentDays = marked.filter((d) => employee.attendance[d] === "P").length;
  const tone: Record<string, string> = { P: "bg-brand-soft text-brand-strong", A: "bg-bad-soft text-bad", L: "bg-warn-soft text-warn", W: "bg-canvas text-muted", "": "bg-white text-muted" };

  return (
    <>
      <PageHeader
        back={{ href: "/hr?tab=employees", label: "Employees" }}
        title={employee.name}
        description={`${employee.id} · ${employee.designation}, ${employee.department}`}
        actions={<><Badge>{employee.status}</Badge>{can("hr.write") && <button type="button" className="btn btn-primary" onClick={() => setLeaving(true)}>New leave request</button>}</>}
      />
      <Panel title="Employment">
        <Details columns={4} items={[
          ["Shift", employee.shift], ["Joined", fmtDate(employee.joinedOn)], ["Phone", employee.phone], ["Email", employee.email],
          ["Monthly CTC", rupees(employee.monthlyCtc)], ["Attendance, 30 days", marked.length ? pct((presentDays / marked.length) * 100) : "No record"],
        ]} />
      </Panel>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Attendance, last 30 days">
          <ol className="grid grid-cols-6 gap-1 sm:grid-cols-10">
            {days.map((d) => {
              const code = employee.attendance[d] ?? "";
              return (
                <li key={d} title={`${fmtLong(d)}: ${MARK[code]}`} aria-label={`${fmtDay(d)}: ${MARK[code]}`} className={`rounded border border-line px-1 py-1.5 text-center ${tone[code]}`}>
                  <span className="block text-[10.5px]">{toUTC(d).getUTCDate()}</span>
                  <span className="block text-[12px] font-bold">{code || "–"}</span>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-[12px] text-muted">P present · A absent · L leave · W weekly off</p>
        </Panel>
        <Panel title="Leave history" flush>
          {leaves.length ? (
            <ul className="divide-y divide-line">
              {leaves.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span><b className="text-ink">{l.type}, {l.days} {l.days === 1 ? "day" : "days"}</b><span className="block text-[12px] text-muted">{fmtDay(l.from)} – {fmtDay(l.to)} · {l.reason}</span></span>
                  <Badge>{l.status}</Badge>
                </li>
              ))}
            </ul>
          ) : <Empty>No leave requests.</Empty>}
        </Panel>
      </div>
      <Modal open={leaving} onClose={() => setLeaving(false)} title="New leave request">
        <LeaveForm employees={[employee]} employeeId={employee.id} onClose={() => setLeaving(false)} />
      </Modal>
    </>
  );
}
