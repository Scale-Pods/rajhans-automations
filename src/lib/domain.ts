// Business rules. Pure functions over rows, shared by pages, actions and the assistant.
import { addDays, diffDays, fmtDay } from "./dates";
import { compactRupees, kg } from "./format";
import type { Inquiry, Invoice, Material, Order, PurchaseOrder, Tranche } from "./types";

// ------------------------------------------------------------------ deliveries

export type TrancheState = "Dispatched" | "Overdue" | "At Risk" | "Ready" | "Partial" | "In Production" | "Planned";

export function trancheState(t: Tranche, today: string): TrancheState {
  if (t.dispatch === "Dispatched") return "Dispatched";
  if (t.date < today) return "Overdue";
  if (t.dispatch === "Ready") return "Ready";
  if (t.riskNote || (t.production === "Planned" && diffDays(t.date, today) <= 1)) return "At Risk";
  if (t.readyQty > 0) return "Partial";
  return t.production === "Planned" ? "Planned" : "In Production";
}

export type OrderStatus = "Dispatched" | "Overdue" | "At Risk" | "Ready" | "In Production" | "Planned";

export function orderStatus(o: Order, today: string): OrderStatus {
  const states = o.tranches.filter((t) => t.dispatch !== "Dispatched").map((t) => trancheState(t, today));
  if (!states.length) return "Dispatched";
  if (states.includes("Overdue")) return "Overdue";
  if (states.includes("At Risk")) return "At Risk";
  if (states.includes("Ready")) return "Ready";
  if (states.includes("Partial") || states.includes("In Production")) return "In Production";
  return "Planned";
}

export function nextTranche(o: Order): Tranche | undefined {
  return o.tranches.filter((t) => t.dispatch !== "Dispatched").sort((a, b) => a.date.localeCompare(b.date))[0];
}

export const dispatchedQty = (o: Order) =>
  o.tranches.filter((t) => t.dispatch === "Dispatched").reduce((s, t) => s + t.qty, 0);

export const isOpen = (o: Order) => o.tranches.some((t) => t.dispatch !== "Dispatched");

export function openTranches(orders: Order[]) {
  return orders.flatMap((order) =>
    order.tranches.filter((t) => t.dispatch !== "Dispatched").map((tranche) => ({ order, tranche })));
}

export function orderKpis(orders: Order[], today: string) {
  const open = orders.filter(isOpen);
  const has = (o: Order, f: (t: Tranche) => boolean) => o.tranches.some((t) => t.dispatch !== "Dispatched" && f(t));
  const weekEnd = addDays(today, 6);
  return {
    open: open.length,
    dueToday: open.filter((o) => has(o, (t) => t.date === today)).length,
    dueWeek: open.filter((o) => has(o, (t) => t.date >= today && t.date <= weekEnd)).length,
    inProduction: open.filter((o) => has(o, (t) => t.production === "In Progress")).length,
    overdue: open.filter((o) => has(o, (t) => t.date < today)).length,
  };
}

export function dispatchBuckets(orders: Order[], today: string) {
  const rows = openTranches(orders).filter((r) => r.tranche.date <= addDays(today, 3));
  const state = (r: (typeof rows)[number]) => trancheState(r.tranche, today);
  const ready = rows.filter((r) => state(r) === "Ready");
  return {
    readyToday: ready.filter((r) => r.tranche.date === today).length,
    readyTomorrow: ready.filter((r) => r.tranche.date === addDays(today, 1)).length,
    readyLater: ready.filter((r) => r.tranche.date >= addDays(today, 2)).length,
    pending: rows.filter((r) => ["Partial", "In Production", "Planned"].includes(state(r))).length,
    atRisk: rows.filter((r) => state(r) === "At Risk").length,
    overdue: rows.filter((r) => state(r) === "Overdue").length,
  };
}

// ------------------------------------------------------------------ material

export type MaterialStatus = "Sufficient" | "Procurement Required" | "Critical Shortfall" | "PO Pending Receipt" | "Below Reorder";

export type MaterialRow = Material & {
  required: number;
  shortfall: number;
  incoming: number;
  nextEta?: string;
  status: MaterialStatus;
  orders: { orderId: string; qty: number; date: string }[];
};

export function materialAnalysis(
  materials: Material[], orders: Order[], pos: PurchaseOrder[], today: string, horizonDays: number,
): MaterialRow[] {
  const until = addDays(today, horizonDays - 1);
  const demand = openTranches(orders).filter(
    ({ tranche }) => tranche.dispatch === "Pending" && tranche.production !== "Complete" && tranche.date <= until);
  return materials.map((m) => {
    const lines = demand.filter((d) => d.order.alloy === m.id)
      .map((d) => ({ orderId: d.order.id, qty: d.tranche.qty, date: d.tranche.date }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const required = lines.reduce((s, l) => s + l.qty, 0);
    const shortfall = Math.max(0, required - m.stockKg);
    const due = pos.filter((p) => p.alloy === m.id && (p.status === "In Transit" || p.status === "Approved"));
    const incoming = due.reduce((s, p) => s + p.qty, 0);
    const status: MaterialStatus =
      shortfall === 0 ? (m.stockKg < m.reorderKg && required > 0 && m.stockKg - required < 0 ? "Below Reorder" : "Sufficient")
      : incoming >= shortfall ? "PO Pending Receipt"
      : shortfall / required >= 0.7 ? "Critical Shortfall"
      : "Procurement Required";
    return { ...m, required, shortfall, incoming, nextEta: due.map((p) => p.eta).sort()[0], status, orders: lines };
  });
}

export type Recommendation = { title: string; detail: string; href: string; tone: "bad" | "warn" | "info" };

export function productionRecommendations(rows: MaterialRow[], orders: Order[], today: string): Recommendation[] {
  const out: Recommendation[] = [];
  const upcoming = openTranches(orders)
    .filter(({ tranche }) => tranche.production !== "Complete" && tranche.date >= today && tranche.date <= addDays(today, 6))
    .sort((a, b) =>
      Number(b.order.priority === "High") - Number(a.order.priority === "High") ||
      b.tranche.qty - a.tranche.qty || a.tranche.date.localeCompare(b.tranche.date));
  const top = upcoming[0];
  if (top) {
    out.push({
      title: `Prioritise ${top.order.id}`,
      detail: `${kg(top.tranche.qty)} ${top.order.alloy} ${top.order.product} to support the ${fmtDay(top.tranche.date)} delivery commitment.`,
      href: `/orders/${top.order.id}`,
      tone: "info",
    });
  }
  for (const m of rows.filter((r) => r.shortfall > 0).sort((a, b) => b.shortfall / b.required - a.shortfall / a.required)) {
    const first = m.orders[0];
    out.push({
      title: m.status === "PO Pending Receipt" ? `Chase inbound ${m.id}` : `Procure ${m.id}`,
      detail: m.status === "PO Pending Receipt"
        ? `${kg(m.shortfall)} short; ${kg(m.incoming)} on order, expected ${m.nextEta ? fmtDay(m.nextEta) : "date not set"}.`
        : `${kg(m.shortfall)} shortfall, first needed for ${first.orderId} on ${fmtDay(first.date)}.`,
      href: `/materials/${m.id}`,
      tone: m.status === "Critical Shortfall" ? "bad" : "warn",
    });
  }
  return out;
}

// ------------------------------------------------------------------ finance

export const paidAmount = (i: Invoice) => i.payments.reduce((s, p) => s + p.amount, 0);
export const balance = (i: Invoice) => i.amount - paidAmount(i);

export type InvoiceStatus = "Paid" | "Overdue" | "Due Today" | "Due This Week" | "Upcoming";

export function invoiceStatus(i: Invoice, today: string): InvoiceStatus {
  if (balance(i) <= 0) return "Paid";
  if (i.dueDate < today) return "Overdue";
  if (i.dueDate === today) return "Due Today";
  if (i.dueDate <= addDays(today, 6)) return "Due This Week";
  return "Upcoming";
}

export function financeKpis(invoices: Invoice[], kind: Invoice["kind"], today: string) {
  const open = invoices.filter((i) => i.kind === kind && balance(i) > 0);
  const sum = (f: (i: Invoice) => boolean) => open.filter(f).reduce((s, i) => s + balance(i), 0);
  return {
    total: sum(() => true),
    dueToday: sum((i) => i.dueDate === today),
    dueWeek: sum((i) => i.dueDate >= today && i.dueDate <= addDays(today, 6)),
    overdue: sum((i) => i.dueDate < today),
    overdueParties: new Set(open.filter((i) => i.dueDate < today).map((i) => i.partyId)).size,
  };
}

export function ageing(invoices: Invoice[], kind: Invoice["kind"], today: string) {
  const buckets = [
    { label: "Not due", value: 0 },
    { label: "1–7 days", value: 0 },
    { label: "8–15 days", value: 0 },
    { label: "16–30 days", value: 0 },
    { label: "30+ days", value: 0 },
  ];
  for (const i of invoices) {
    if (i.kind !== kind || balance(i) <= 0) continue;
    const late = diffDays(today, i.dueDate);
    buckets[late <= 0 ? 0 : late <= 7 ? 1 : late <= 15 ? 2 : late <= 30 ? 3 : 4].value += balance(i);
  }
  return buckets;
}

// ------------------------------------------------------------------ sales inbox

export function followUpDue(i: Inquiry, today: string): { day: number; date: string; overdue: boolean } | null {
  if (!i.followUp?.active) return null;
  const step = i.followUp.steps.find((s) => !s.sentOn);
  if (!step) return null;
  const date = addDays(i.followUp.startedOn, step.day);
  return { day: step.day, date, overdue: date <= today };
}

export function isEscalated(i: Inquiry, today: string, escalateHigh: boolean): boolean {
  if (!escalateHigh || i.urgency !== "High") return false;
  if (i.status === "Awaiting Reply") return diffDays(today, i.lastResponseOn ?? i.receivedOn) >= 3;
  return i.status === "New" && diffDays(today, i.receivedOn) >= 1;
}

// ------------------------------------------------------------------ alerts

export type AlertModule = "orders" | "dispatch" | "materials" | "production" | "inquiries" | "collections" | "payables" | "hr";
export type Alert = { id: string; module: AlertModule; tone: "bad" | "warn" | "info"; title: string; detail: string; href: string };

export function buildAlerts(input: {
  today: string;
  orders: Order[];
  materials: MaterialRow[];
  pos: PurchaseOrder[];
  invoices: Invoice[];
  inquiries: Inquiry[];
  pendingLeaves: number;
  escalateHigh: boolean;
  customerName: (id: string) => string;
}): Alert[] {
  const { today, orders, materials, pos, invoices, inquiries, customerName } = input;
  const out: Alert[] = [];

  const urgent = new Set(
    openTranches(orders)
      .filter(({ tranche }) => tranche.production !== "Complete" && tranche.date >= today && tranche.date <= addDays(today, 2))
      .map(({ order }) => order.id),
  );
  if (urgent.size) {
    out.push({ id: "prod-48h", module: "production", tone: "bad", title: `${urgent.size} order${urgent.size === 1 ? " requires" : "s require"} production prioritisation within 48 hours`, detail: `${[...urgent].slice(0, 4).join(", ")}${urgent.size > 4 ? " and others" : ""}.`, href: "/production" });
  }

  for (const { order, tranche } of openTranches(orders)) {
    const state = trancheState(tranche, today);
    if (state === "At Risk" && tranche.date <= addDays(today, 3)) {
      out.push({ id: `risk-${tranche.id}`, module: "orders", tone: "bad", title: `${order.id} at risk for ${fmtDay(tranche.date)}`, detail: `${customerName(order.customerId)}. ${tranche.riskNote ?? "Production not started."}`, href: `/orders/${order.id}` });
    }
    if (state === "Overdue") {
      out.push({ id: `late-${tranche.id}`, module: "dispatch", tone: "bad", title: `${order.id} delivery overdue`, detail: `${kg(tranche.qty)} was due ${fmtDay(tranche.date)}. ${tranche.riskNote ?? ""}`.trim(), href: `/orders/${order.id}` });
    }
  }
  for (const m of materials.filter((r) => r.shortfall > 0)) {
    out.push({ id: `mat-${m.id}`, module: "materials", tone: m.status === "Critical Shortfall" ? "bad" : "warn", title: `${m.id} short by ${kg(m.shortfall)}`, detail: `Required for ${m.orders[0].orderId} due ${fmtDay(m.orders[0].date)}.`, href: `/materials/${m.id}` });
  }
  for (const p of pos) {
    if (p.status === "In Transit") out.push({ id: `po-${p.id}`, module: "materials", tone: "info", title: `${p.alloy} awaiting receipt`, detail: `${kg(p.qty)} in transit, expected ${fmtDay(p.eta)}.`, href: "/materials?tab=orders" });
    if (p.status === "Pending Approval") out.push({ id: `poa-${p.id}`, module: "materials", tone: "warn", title: `${p.id} needs approval`, detail: `${kg(p.qty)} ${p.alloy}.`, href: "/materials?tab=orders" });
  }
  const receivable = financeKpis(invoices, "receivable", today);
  if (receivable.overdue) out.push({ id: "col-overdue", module: "collections", tone: "bad", title: `${compactRupees(receivable.overdue)} overdue from ${receivable.overdueParties} customers`, detail: "Follow-up recommended.", href: "/collections" });
  for (const i of invoices.filter((x) => balance(x) > 0 && x.dueDate === today)) {
    const receivableRow = i.kind === "receivable";
    out.push({ id: `due-${i.id}`, module: receivableRow ? "collections" : "payables", tone: "warn", title: `${i.id} due today`, detail: `${compactRupees(balance(i))} ${receivableRow ? "to collect" : "to pay"}.`, href: `/${receivableRow ? "collections" : "payables"}/${i.id}` });
  }
  for (const i of inquiries) {
    if (isEscalated(i, today, input.escalateHigh)) out.push({ id: `esc-${i.id}`, module: "inquiries", tone: "bad", title: `${i.customerName} is unanswered`, detail: `High-urgency inquiry: ${i.subject}.`, href: `/inquiries/${i.id}` });
    if (i.status === "Pending Approval") out.push({ id: `apr-${i.id}`, module: "inquiries", tone: "warn", title: `Quotation awaiting approval`, detail: `${i.customerName}: ${i.subject}.`, href: `/inquiries/${i.id}` });
  }
  if (input.pendingLeaves) out.push({ id: "hr-leave", module: "hr", tone: "info", title: `${input.pendingLeaves} leave requests to review`, detail: "Waiting for HR decision.", href: "/hr?tab=leave" });

  const rank = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}
