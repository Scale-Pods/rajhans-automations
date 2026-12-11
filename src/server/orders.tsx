import "server-only";
import { notFound } from "next/navigation";
import { OrderDetail, OrdersView } from "@/components/modules/orders";
import { canSee, ROLES } from "@/lib/auth/roles";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { dispatchedQty, nextTranche, orderStatus } from "@/lib/domain";
import { customerNames, materialRows, redactOrders } from "@/lib/queries";

export async function OrdersData() {
  const user = await requireModule("orders");
  const today = todayISO();
  const [orders, customers] = await Promise.all([db.list("orders"), db.list("customers")]);
  const names = Object.fromEntries(customers.map((c) => [c.id, c.name]));
  const prices = ROLES[user.role].prices;
  return (
    <OrdersView
      customers={customers.map((c) => ({ value: c.id, label: c.name, hint: c.city }))}
      rows={orders.map((o) => {
        const next = nextTranche(o);
        const open = o.tranches.filter((t) => t.dispatch !== "Dispatched");
        return {
          id: o.id, customer: names[o.customerId], alloy: o.alloy, product: o.product, qty: o.qty,
          value: prices ? o.qty * o.ratePerKg : 0,
          dispatched: dispatchedQty(o), deliveries: o.tranches.length,
          nextDate: next?.date ?? o.tranches.at(-1)!.date,
          openDates: open.length ? open.map((t) => t.date) : o.tranches.map((t) => t.date),
          status: orderStatus(o, today), priority: o.priority,
        };
      })}
    />
  );
}

export async function OrderData({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("orders");
  const { id } = await params;
  const order = await db.get("orders", id);
  if (!order) notFound();
  const today = todayISO();
  const [customer, material, jobs, invoices, audit, names] = await Promise.all([
    db.get("customers", order.customerId), materialRows(today), db.list("jobs"), db.list("invoices"), db.list("audit"), customerNames(),
  ]);
  const prices = ROLES[user.role].prices;
  const alloy = material.rows.find((m) => m.id === order.alloy);
  return (
    <OrderDetail
      order={redactOrders([order], prices)[0]}
      customer={{ id: order.customerId, name: names[order.customerId], contact: customer?.contact ?? "", city: customer?.city ?? "" }}
      material={alloy ? { stock: alloy.stockKg, required: alloy.required, shortfall: alloy.shortfall, incoming: alloy.incoming, eta: alloy.nextEta, status: alloy.status } : null}
      jobs={jobs.filter((j) => j.orderId === order.id)}
      invoices={canSee(user.role, "collections") ? invoices.filter((i) => i.orderId === order.id) : []}
      activity={audit.filter((a) => a.entityId === order.id).sort((a, b) => b.at.localeCompare(a.at))}
    />
  );
}
