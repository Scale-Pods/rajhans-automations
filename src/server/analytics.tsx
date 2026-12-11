import "server-only";
import { AnalyticsView } from "@/components/modules/analytics";
import { canSee, canSeeCosts, ROLES } from "@/lib/auth/roles";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { customerNames, supplierNames } from "@/lib/queries";

export async function AnalyticsData() {
  const user = await requireModule("analytics");
  const prices = ROLES[user.role].prices;
  const see = canSee.bind(null, user.role);
  const [orders, logs, inquiries, leads, invoices, pos, names, suppliers] = await Promise.all([
    db.list("orders"), db.list("productionLogs"), db.list("inquiries"), db.list("leads"), db.list("invoices"),
    db.list("purchaseOrders"), customerNames(), supplierNames(),
  ]);

  return (
    <AnalyticsView
      orders={see("orders") ? orders.map((o) => ({ date: o.orderDate, qty: o.qty, value: prices ? o.qty * o.ratePerKg : 0, alloy: o.alloy, customer: names[o.customerId] })) : null}
      deliveries={see("orders") || see("production") ? orders.flatMap((o) => o.tranches.filter((t) => t.dispatchedOn).map((t) => ({ date: t.dispatchedOn!, qty: t.qty, onTime: t.dispatchedOn! <= t.date }))) : null}
      logs={see("production") ? logs : null}
      inquiries={see("inquiries") ? inquiries.map((i) => ({ date: i.receivedOn, category: i.category, converted: Boolean(i.leadId), responded: Boolean(i.lastResponseOn) })) : null}
      leads={see("leads") ? leads.map((l) => ({ date: l.createdOn, stage: l.stage, source: l.source, value: l.value })) : null}
      invoices={invoices
        .filter((i) => (i.kind === "receivable" ? see("collections") : see("payables")))
        .map((i) => ({ kind: i.kind, date: i.invoiceDate, amount: i.amount, due: i.dueDate, payments: i.payments.map((p) => ({ on: p.on, amount: p.amount })) }))}
      purchases={canSeeCosts(user.role)
        ? pos.filter((p) => p.status !== "Rejected" && p.status !== "Pending Approval").map((p) => ({ date: p.raisedOn, supplier: suppliers[p.supplierId], alloy: p.alloy, qty: p.qty, amount: p.qty * p.rate }))
        : null}
    />
  );
}
