import "server-only";
import { Dashboard } from "@/components/modules/dashboard";
import { canSee, ROLES, type Module } from "@/lib/auth/roles";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { addDays, todayISO } from "@/lib/dates";
import {
  balance, dispatchBuckets, financeKpis, followUpDue, isEscalated, isOpen, nextTranche, openTranches, orderKpis,
  orderStatus, productionRecommendations, trancheState,
} from "@/lib/domain";
import { alertsFor, customerNames, materialRows, supplierNames } from "@/lib/queries";

export async function DashboardData() {
  const user = await requireModule("dashboard");
  const today = todayISO();
  const see = (m: Module) => canSee(user.role, m);
  const [material, invoices, inquiries, leads, jobs, logs, employees, leaves, names, suppliers, alerts] = await Promise.all([
    materialRows(today), db.list("invoices"), db.list("inquiries"), db.list("leads"), db.list("jobs"),
    db.list("productionLogs"), db.list("employees"), db.list("leaves"), customerNames(), supplierNames(), alertsFor(user, today),
  ]);
  const { orders, rows: materials, pos, settings } = material;
  const week = addDays(today, 6);
  const soon = addDays(today, 3);
  const deliveries = openTranches(orders)
    .map(({ order, tranche }) => ({
      key: tranche.id, orderId: order.id, customer: names[order.customerId], alloy: order.alloy, product: order.product,
      qty: tranche.qty, ready: tranche.readyQty, date: tranche.date, state: trancheState(tranche, today),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const ledgerRows = (kind: "receivable" | "payable") =>
    invoices.filter((i) => i.kind === kind && balance(i) > 0 && i.dueDate <= week)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || balance(b) - balance(a))
      .map((i) => ({ id: i.id, party: (kind === "receivable" ? names : suppliers)[i.partyId], due: i.dueDate, amount: balance(i) }));

  const orderSection = see("orders") || see("dispatch");

  return (
    <Dashboard
      roleSummary={ROLES[user.role].summary}
      alerts={alerts.slice(0, 7)}
      alertCount={alerts.length}
      orderKpis={see("orders") ? orderKpis(orders, today) : null}
      dispatch={see("dispatch") ? dispatchBuckets(orders, today) : null}
      attention={see("orders") ? deliveries.filter((d) => d.state === "At Risk" || d.state === "Overdue").slice(0, 12) : null}
      upcoming={see("dispatch") ? deliveries.filter((d) => d.date >= today && d.date <= soon).slice(0, 40) : null}
      recent={orderSection ? orders.filter(isOpen).sort((a, b) => b.orderDate.localeCompare(a.orderDate)).map((o) => ({
        id: o.id, customer: names[o.customerId], alloy: o.alloy, product: o.product, qty: o.qty, booked: o.orderDate,
        due: nextTranche(o)?.date ?? o.orderDate, status: orderStatus(o, today),
      })) : null}
      requirements={see("production") ? {
        materials: materials.filter((m) => m.required > 0).sort((a, b) => b.shortfall - a.shortfall || b.required - a.required)
          .slice(0, 6).map((m) => ({ alloy: m.id, stock: m.stockKg, required: m.required, shortfall: m.shortfall, status: m.status })),
        recommendations: productionRecommendations(materials, orders, today).slice(0, 4),
        jobsToApprove: jobs.filter((j) => j.status === "Proposed").length,
        output: see("analytics") ? logs.filter((l) => l.line.startsWith("EX") && l.date >= addDays(today, -90)).map((l) => ({ date: l.date, kg: l.outputKg })) : [],
      } : null}
      procurement={see("materials") ? {
        shortfalls: materials.filter((m) => m.shortfall > 0).length,
        shortfallKg: materials.reduce((s, m) => s + m.shortfall, 0),
        inTransit: pos.filter((p) => p.status === "In Transit" || p.status === "Approved").length,
        toApprove: pos.filter((p) => p.status === "Pending Approval").length,
      } : null}
      collections={see("collections") ? { kpis: financeKpis(invoices, "receivable", today), rows: ledgerRows("receivable") } : null}
      payables={see("payables") ? { kpis: financeKpis(invoices, "payable", today), rows: ledgerRows("payable") } : null}
      sales={see("inquiries") ? {
        awaiting: inquiries.filter((i) => i.status === "Awaiting Reply").length,
        needsReply: inquiries.filter((i) => i.status === "New" || i.status === "Draft Ready").length,
        approvals: inquiries.filter((i) => i.status === "Pending Approval").length,
        followUpsDue: inquiries.filter((i) => followUpDue(i, today)?.overdue).length,
        openPipeline: see("leads") ? leads.filter((l) => l.stage !== "Won" && l.stage !== "Lost").reduce((s, l) => s + l.value, 0) : 0,
        queue: inquiries.filter((i) => ["New", "Draft Ready", "Pending Approval"].includes(i.status) || isEscalated(i, today, settings.escalateHighUrgency))
          .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn)).slice(0, 8)
          .map((i) => ({ id: i.id, company: i.customerName, subject: i.subject, status: i.status, received: i.receivedOn })),
      } : null}
      people={see("hr") ? {
        headcount: employees.length,
        present: employees.filter((e) => e.attendance[today] === "P").length,
        absent: employees.filter((e) => e.attendance[today] === "A").length,
        onLeave: employees.filter((e) => e.attendance[today] === "L").length,
        pendingLeave: leaves.filter((l) => l.status === "Pending").length,
        byDepartment: Object.entries(employees.reduce<Record<string, [number, number]>>((acc, e) => {
          const row = (acc[e.department] ??= [0, 0]);
          row[0] += e.attendance[today] === "P" ? 1 : 0;
          row[1] += 1;
          return acc;
        }, {})).map(([name, [present, total]]) => ({ name, present, total })),
      } : null}
    />
  );
}
