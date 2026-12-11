import "server-only";
import { notFound } from "next/navigation";
import { CustomerDetail, CustomersView } from "@/components/modules/customers";
import { canSee, ROLES } from "@/lib/auth/roles";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { balance, dispatchedQty, invoiceStatus, isOpen, nextTranche, orderStatus } from "@/lib/domain";

export async function CustomersData() {
  const user = await requireModule("customers");
  const today = todayISO();
  const [customers, orders, invoices] = await Promise.all([db.list("customers"), db.list("orders"), db.list("invoices")]);
  const money = canSee(user.role, "collections");
  return (
    <CustomersView
      showMoney={money}
      rows={customers.map((c) => {
        const mine = orders.filter((o) => o.customerId === c.id);
        const owed = money ? invoices.filter((i) => i.kind === "receivable" && i.partyId === c.id && balance(i) > 0) : [];
        return {
          id: c.id, name: c.name, city: c.city, country: c.country, industry: c.industry, owner: c.owner,
          openOrders: mine.filter(isOpen).length,
          yearKg: mine.reduce((s, o) => s + o.qty, 0),
          lastOrder: mine.map((o) => o.orderDate).sort().at(-1) ?? "",
          outstanding: owed.reduce((s, i) => s + balance(i), 0),
          overdue: owed.filter((i) => i.dueDate < today).reduce((s, i) => s + balance(i), 0),
        };
      })}
    />
  );
}

export async function CustomerData({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("customers");
  const { id } = await params;
  const customer = await db.get("customers", id);
  if (!customer) notFound();
  const today = todayISO();
  const [orders, invoices, inquiries, customers] = await Promise.all([db.list("orders"), db.list("invoices"), db.list("inquiries"), db.list("customers")]);
  const prices = ROLES[user.role].prices;
  return (
    <CustomerDetail
      customer={customer}
      allCustomers={customers.map((c) => ({ value: c.id, label: c.name, hint: c.city }))}
      orders={canSee(user.role, "orders") ? orders.filter((o) => o.customerId === id).map((o) => ({
        id: o.id, alloy: o.alloy, product: o.product, qty: o.qty, dispatched: dispatchedQty(o), value: prices ? o.qty * o.ratePerKg : 0,
        booked: o.orderDate, next: nextTranche(o)?.date ?? "", status: orderStatus(o, today),
      })) : null}
      invoices={canSee(user.role, "collections") ? invoices.filter((i) => i.kind === "receivable" && i.partyId === id).map((i) => ({
        id: i.id, invoiceDate: i.invoiceDate, due: i.dueDate, amount: i.amount, balance: balance(i), status: invoiceStatus(i, today),
      })) : null}
      inquiries={canSee(user.role, "inquiries") ? inquiries.filter((i) => i.customerId === id).map((i) => ({ id: i.id, subject: i.subject, received: i.receivedOn, status: i.status })) : null}
    />
  );
}
