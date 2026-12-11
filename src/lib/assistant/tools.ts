import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { canSee, canSeeCosts, ROLES,type Module, type SessionUser } from "../auth/roles";
import { db } from "../data";
import { addDays, todayISO } from "../dates";
import {
  balance, dispatchBuckets, financeKpis, invoiceStatus, isEscalated, materialAnalysis, openTranches,
  orderKpis, orderStatus, productionRecommendations, trancheState,
} from "../domain";
import type { Order } from "../types";

type Args = Record<string, unknown>;
type Tool = {
  name: string;
  label: string;
  description: string;
  /** The role needs at least one of these modules. */
  needs: Module[];
  properties: Record<string, { type: string; description: string; enum?: string[] }>;
  run: (args: Args, user: SessionUser) => Promise<unknown>;
};

const LIMIT = 40;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const matches = (value: string, query: unknown) => !str(query) || value.toLowerCase().includes(str(query).toLowerCase());
const capped = <T,>(rows: T[]) => ({ total: rows.length, shown: Math.min(rows.length, LIMIT), rows: rows.slice(0, LIMIT) });

async function names() {
  const map = new Map((await db.list("customers")).map((c) => [c.id, c.name]));
  for (const s of await db.list("suppliers")) map.set(s.id, s.name);
  return (id: string) => map.get(id) ?? id;
}

function orderView(o: Order, name: (id: string) => string, user: SessionUser, today: string) {
  return {
    order: o.id, customer: name(o.customerId), alloy: o.alloy, product: o.product, size: o.size, qtyKg: o.qty,
    status: orderStatus(o, today), priority: o.priority,
    ...(ROLES[user.role].prices ? { ratePerKg: o.ratePerKg, valueInr: o.ratePerKg * o.qty } : {}),
    deliveries: o.tranches.map((t) => ({
      qtyKg: t.qty, due: t.date, state: trancheState(t, today), readyKg: t.readyQty, quality: t.qc,
      ...(t.riskNote ? { risk: t.riskNote } : {}), ...(t.dispatchedOn ? { dispatchedOn: t.dispatchedOn } : {}),
    })),
  };
}

async function materialsNow(today: string) {
  const [materials, orders, pos, [settings]] = await Promise.all([db.list("materials"), db.list("orders"), db.list("purchaseOrders"), db.list("settings")]);
  return { rows: materialAnalysis(materials, orders, pos, today, settings.materialHorizonDays), orders, horizon: settings.materialHorizonDays };
}

const TOOLS: Tool[] = [
  {
    name: "order_summary", label: "Checking order position", needs: ["orders", "dispatch"],
    description: "Headline order counts (open, due today, due this week, in production, overdue) and dispatch readiness buckets.",
    properties: {},
    async run() {
      const today = todayISO();
      const orders = await db.list("orders");
      return { today, orders: orderKpis(orders, today), dispatch: dispatchBuckets(orders, today) };
    },
  },
  {
    name: "search_orders", label: "Searching orders", needs: ["orders"],
    description: "Find customer orders. Filter by order id, customer, alloy, status, or by delivery date window (YYYY-MM-DD). Only open orders unless include_closed is true.",
    properties: {
      order_id: { type: "string", description: "e.g. RM-1024" },
      customer: { type: "string", description: "Part of the customer name" },
      alloy: { type: "string", description: "e.g. CuZn37" },
      status: { type: "string", description: "Order status", enum: ["Overdue", "At Risk", "Ready", "In Production", "Planned", "Dispatched"] },
      due_from: { type: "string", description: "Earliest delivery date" },
      due_to: { type: "string", description: "Latest delivery date" },
      include_closed: { type: "boolean", description: "Include fully dispatched orders" },
    },
    async run(args, user) {
      const today = todayISO();
      const name = await names();
      const closed = args.include_closed === true || str(args.status) === "Dispatched" || Boolean(str(args.order_id));
      const rows = (await db.list("orders")).filter((o) => {
        if (!matches(o.id, args.order_id) || !matches(name(o.customerId), args.customer) || !matches(o.alloy, args.alloy)) return false;
        if (!closed && orderStatus(o, today) === "Dispatched") return false;
        if (str(args.status) && orderStatus(o, today) !== str(args.status)) return false;
        const from = str(args.due_from), to = str(args.due_to);
        if (!from && !to) return true;
        return o.tranches.some((t) => (closed || t.dispatch !== "Dispatched") && (!from || t.date >= from) && (!to || t.date <= to));
      });
      return capped(rows.map((o) => orderView(o, name, user, today)));
    },
  },
  {
    name: "dispatch_readiness", label: "Reading dispatch readiness", needs: ["dispatch"],
    description: "Scheduled deliveries not yet dispatched, with ready quantity and state, up to a given number of days ahead (default 3).",
    properties: {
      days_ahead: { type: "number", description: "0 = today only" },
      state: { type: "string", description: "Delivery state", enum: ["Ready", "Partial", "In Production", "Planned", "At Risk", "Overdue"] },
    },
    async run(args) {
      const today = todayISO();
      const name = await names();
      const until = addDays(today, typeof args.days_ahead === "number" ? args.days_ahead : 3);
      const rows = openTranches(await db.list("orders"))
        .filter((r) => r.tranche.date <= until)
        .map((r) => ({
          order: r.order.id, customer: name(r.order.customerId), alloy: r.order.alloy, product: r.order.product,
          due: r.tranche.date, scheduledKg: r.tranche.qty, readyKg: r.tranche.readyQty, state: trancheState(r.tranche, today), quality: r.tranche.qc,
        }))
        .filter((r) => !str(args.state) || r.state === str(args.state))
        .sort((a, b) => a.due.localeCompare(b.due));
      return { today, totalScheduledKg: rows.reduce((s, r) => s + r.scheduledKg, 0), totalReadyKg: rows.reduce((s, r) => s + r.readyKg, 0), ...capped(rows) };
    },
  },
  {
    name: "material_position", label: "Checking raw material", needs: ["materials", "production"],
    description: "Raw material stock, allocation, upcoming requirement, shortfall and incoming quantity per alloy, with production recommendations.",
    properties: {},
    async run() {
      const today = todayISO();
      const { rows, orders, horizon } = await materialsNow(today);
      return {
        requirementWindowDays: horizon,
        materials: rows.map((m) => ({ alloy: m.id, stockKg: m.stockKg, allocatedKg: m.allocatedKg, requiredKg: m.required, shortfallKg: m.shortfall, incomingKg: m.incoming, eta: m.nextEta, status: m.status, forOrders: m.orders.slice(0, 6) })),
        recommendations: productionRecommendations(rows, orders, today).map((r) => `${r.title}: ${r.detail}`),
      };
    },
  },
  {
    name: "purchase_orders", label: "Looking up purchase orders", needs: ["materials"],
    description: "Purchase orders for raw material, open ones first.",
    properties: { include_received: { type: "boolean", description: "Include received and rejected orders" } },
    async run(args, user) {
      const name = await names();
      const costs = canSeeCosts(user.role);
      const rows = (await db.list("purchaseOrders"))
        .filter((p) => args.include_received === true || !["Received", "Rejected"].includes(p.status))
        .map((p) => ({ po: p.id, supplier: name(p.supplierId), alloy: p.alloy, qtyKg: p.qty, ...(costs ? { ratePerKg: p.rate } : {}), eta: p.eta, status: p.status }));
      return capped(rows);
    },
  },
  {
    name: "production_schedule", label: "Reading the production schedule", needs: ["production"],
    description: "Job cards on extrusion lines that are not completed.",
    properties: {},
    async run() {
      const rows = (await db.list("jobs")).filter((j) => j.status !== "Completed").sort((a, b) => a.start.localeCompare(b.start));
      return capped(rows.map((j) => ({ job: j.id, order: j.orderId, line: j.line, alloy: j.alloy, qtyKg: j.qty, start: j.start, end: j.end, status: j.status })));
    },
  },
  {
    name: "sales_inquiries", label: "Reading the sales inbox", needs: ["inquiries"],
    description: "Customer inquiries. By default only those still needing action or awaiting a reply.",
    properties: {
      status: { type: "string", description: "Inquiry status", enum: ["New", "Draft Ready", "Pending Approval", "Awaiting Reply", "Responded", "Closed"] },
      customer: { type: "string", description: "Part of the company name" },
    },
    async run(args) {
      const today = todayISO();
      const [settings] = await db.list("settings");
      const rows = (await db.list("inquiries"))
        .filter((i) => (str(args.status) ? i.status === str(args.status) : i.status !== "Closed" && i.status !== "Responded"))
        .filter((i) => matches(i.customerName, args.customer))
        .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn))
        .map((i) => ({ id: i.id, company: i.customerName, subject: i.subject, received: i.receivedOn, lastResponse: i.lastResponseOn, status: i.status, urgency: i.urgency, owner: i.owner, escalated: isEscalated(i, today, settings.escalateHighUrgency) }));
      return capped(rows);
    },
  },
  {
    name: "sales_leads", label: "Reading the lead pipeline", needs: ["leads"],
    description: "Lead pipeline with totals by stage.",
    properties: { stage: { type: "string", description: "Pipeline stage", enum: ["New", "Qualified", "Quoted", "Negotiation", "Won", "Lost"] } },
    async run(args) {
      const all = await db.list("leads");
      const byStage: Record<string, { count: number; valueInr: number }> = {};
      for (const l of all) {
        const entry = (byStage[l.stage] ??= { count: 0, valueInr: 0 });
        entry.count++;
        entry.valueInr += l.value;
      }
      const rows = all.filter((l) => (str(args.stage) ? l.stage === str(args.stage) : l.stage !== "Won" && l.stage !== "Lost"))
        .sort((a, b) => b.value - a.value)
        .map((l) => ({ id: l.id, company: l.company, stage: l.stage, alloy: l.alloy, monthlyKg: l.monthlyKg, valueInr: l.value, owner: l.owner, nextAction: l.nextAction, nextActionOn: l.nextActionOn }));
      return { byStage, ...capped(rows) };
    },
  },
  {
    name: "customer_profile", label: "Looking up customers", needs: ["customers"],
    description: "Customer details with open order count; receivable balance included when the user may see collections.",
    properties: { customer: { type: "string", description: "Part of the customer name" } },
    async run(args, user) {
      const today = todayISO();
      const [customers, orders, invoices] = await Promise.all([db.list("customers"), db.list("orders"), db.list("invoices")]);
      const money = canSee(user.role, "collections");
      return capped(customers.filter((c) => matches(c.name, args.customer)).map((c) => {
        const owed = invoices.filter((i) => i.kind === "receivable" && i.partyId === c.id && balance(i) > 0);
        return {
          name: c.name, city: c.city, country: c.country, industry: c.industry, contact: c.contact, owner: c.owner, termsDays: c.termsDays,
          openOrders: orders.filter((o) => o.customerId === c.id && orderStatus(o, today) !== "Dispatched").length,
          ...(money ? { outstandingInr: owed.reduce((s, i) => s + balance(i), 0), overdueInr: owed.filter((i) => i.dueDate < today).reduce((s, i) => s + balance(i), 0) } : {}),
        };
      }));
    },
  },
  {
    name: "receivables", label: "Checking customer collections", needs: ["collections"],
    description: "Customer invoices with outstanding balance, plus totals.",
    properties: { status: { type: "string", description: "Filter", enum: ["Overdue", "Due Today", "Due This Week", "Upcoming"] }, customer: { type: "string", description: "Part of the customer name" } },
    run: (args) => ledger("receivable", args),
  },
  {
    name: "payables", label: "Checking supplier payments", needs: ["payables"],
    description: "Supplier bills with outstanding balance, plus totals.",
    properties: { status: { type: "string", description: "Filter", enum: ["Overdue", "Due Today", "Due This Week", "Upcoming"] }, supplier: { type: "string", description: "Part of the supplier name" } },
    run: (args) => ledger("payable", { ...args, customer: args.supplier }),
  },
  {
    name: "workforce_summary", label: "Reading workforce data", needs: ["hr"],
    description: "Headcount and today's attendance by department, and pending leave requests.",
    properties: {},
    async run() {
      const today = todayISO();
      const [employees, leaves] = await Promise.all([db.list("employees"), db.list("leaves")]);
      const departments: Record<string, { headcount: number; present: number; absent: number; onLeave: number }> = {};
      for (const e of employees) {
        const d = (departments[e.department] ??= { headcount: 0, present: 0, absent: 0, onLeave: 0 });
        d.headcount++;
        if (e.attendance[today] === "P") d.present++;
        if (e.attendance[today] === "A") d.absent++;
        if (e.attendance[today] === "L") d.onLeave++;
      }
      const byId = new Map(employees.map((e) => [e.id, e]));
      return {
        today, headcount: employees.length, departments,
        pendingLeave: leaves.filter((l) => l.status === "Pending").map((l) => ({ id: l.id, employee: byId.get(l.employeeId)?.name, department: byId.get(l.employeeId)?.department, type: l.type, from: l.from, to: l.to, days: l.days })),
      };
    },
  },
  {
    name: "find_employee", label: "Looking up employees", needs: ["hr"],
    description: "Find employees by name, id or department.",
    properties: { query: { type: "string", description: "Name, employee id or department" } },
    async run(args) {
      const rows = (await db.list("employees")).filter((e) => matches(`${e.name} ${e.id} ${e.department}`, args.query));
      return capped(rows.map((e) => ({ id: e.id, name: e.name, department: e.department, designation: e.designation, shift: e.shift, status: e.status, joined: e.joinedOn, monthlyCtcInr: e.monthlyCtc })));
    },
  },
];

async function ledger(kind: "receivable" | "payable", args: Args) {
  const today = todayISO();
  const name = await names();
  const invoices = await db.list("invoices");
  const rows = invoices
    .filter((i) => i.kind === kind && balance(i) > 0)
    .filter((i) => matches(name(i.partyId), args.customer))
    .filter((i) => {
      const status = str(args.status);
      if (!status) return true;
      if (status === "Due This Week") return i.dueDate >= today && i.dueDate <= addDays(today, 6);
      return invoiceStatus(i, today) === status;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((i) => ({ invoice: i.id, party: name(i.partyId), invoiceDate: i.invoiceDate, due: i.dueDate, termsDays: i.termsDays, balanceInr: balance(i), status: invoiceStatus(i, today), erp: i.erp, lastFollowUp: i.followUps.at(-1) }));
  return { totals: financeKpis(invoices, kind, today), filteredBalanceInr: rows.reduce((s, r) => s + r.balanceInr, 0), ...capped(rows) };
}

const allowed = (tool: Tool, user: SessionUser) => tool.needs.some((m) => canSee(user.role, m));

export function toolsFor(user: SessionUser): Anthropic.Beta.BetaTool[] {
  return TOOLS.filter((t) => allowed(t, user)).map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: { type: "object", properties: t.properties, additionalProperties: false },
  }));
}

export const toolLabel = (name: string) => TOOLS.find((t) => t.name === name)?.label ?? "Checking records";

export async function runTool(name: string, input: unknown, user: SessionUser): Promise<{ content: string; isError: boolean }> {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool || !allowed(tool, user)) {
    return { content: `Access denied: the ${ROLES[user.role].label} role cannot use "${name}".`, isError: true };
  }
  try {
    const args = input && typeof input === "object" ? (input as Args) : {};
    return { content: JSON.stringify(await tool.run(args, user)), isError: false };
  } catch (error) {
    console.error(`Assistant tool ${name} failed:`, error);
    return { content: "The records could not be read.", isError: true };
  }
}
