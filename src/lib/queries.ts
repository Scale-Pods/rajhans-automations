import "server-only";
import { canSee, type Module, type SessionUser } from "./auth/roles";
import { db } from "./data";
import { buildAlerts, isOpen, materialAnalysis, type Alert, type AlertModule } from "./domain";
import type { Order } from "./types";
import type { SearchEntry } from "@/components/shell/shell";

export async function customerNames(): Promise<Record<string, string>> {
  return Object.fromEntries((await db.list("customers")).map((c) => [c.id, c.name]));
}

export async function supplierNames(): Promise<Record<string, string>> {
  return Object.fromEntries((await db.list("suppliers")).map((s) => [s.id, s.name]));
}

/** Prices are removed on the server for roles that may not see them. */
export function redactOrders(orders: Order[], prices: boolean): Order[] {
  return prices ? orders : orders.map((o) => ({ ...o, ratePerKg: 0 }));
}

export async function materialRows(today: string) {
  const [materials, orders, pos, [settings]] = await Promise.all([
    db.list("materials"), db.list("orders"), db.list("purchaseOrders"), db.list("settings"),
  ]);
  return { rows: materialAnalysis(materials, orders, pos, today, settings.materialHorizonDays), orders, pos, materials, settings };
}

const ALERT_ACCESS: Record<AlertModule, Module> = {
  orders: "orders", dispatch: "dispatch", materials: "materials", production: "production",
  inquiries: "inquiries", collections: "collections", payables: "payables", hr: "hr",
};

export async function alertsFor(user: SessionUser, today: string): Promise<Alert[]> {
  const [{ rows, orders, pos, settings }, invoices, inquiries, leaves, names] = await Promise.all([
    materialRows(today), db.list("invoices"), db.list("inquiries"), db.list("leaves"), customerNames(),
  ]);
  return buildAlerts({
    today, orders, materials: rows, pos, invoices, inquiries,
    pendingLeaves: leaves.filter((l) => l.status === "Pending").length,
    escalateHigh: settings.escalateHighUrgency,
    customerName: (id) => names[id] ?? id,
  }).filter((a) => canSee(user.role, ALERT_ACCESS[a.module]));
}

export async function searchIndex(user: SessionUser): Promise<SearchEntry[]> {
  const see = (m: Module) => canSee(user.role, m);
  const names = await customerNames();
  const out: SearchEntry[] = [];
  if (see("orders")) {
    for (const o of (await db.list("orders")).filter(isOpen)) {
      out.push({ label: o.id, hint: `Order · ${names[o.customerId]} · ${o.alloy} ${o.product}`, href: `/orders/${o.id}` });
    }
  }
  if (see("customers")) {
    for (const c of await db.list("customers")) out.push({ label: c.name, hint: `Customer · ${c.city}, ${c.country}`, href: `/customers/${c.id}` });
  }
  if (see("materials")) {
    for (const m of await db.list("materials")) out.push({ label: m.id, hint: `Alloy · ${m.name}`, href: `/materials/${m.id}` });
    for (const s of await db.list("suppliers")) out.push({ label: s.name, hint: `Supplier · ${s.supplies}`, href: `/materials/suppliers/${s.id}` });
  }
  if (see("inquiries")) {
    for (const i of (await db.list("inquiries")).filter((x) => x.status !== "Closed")) {
      out.push({ label: i.id, hint: `Inquiry · ${i.customerName} · ${i.subject}`, href: `/inquiries/${i.id}` });
    }
  }
  if (see("leads")) {
    for (const l of await db.list("leads")) out.push({ label: l.company, hint: `Lead ${l.id} · ${l.stage}`, href: `/leads/${l.id}` });
  }
  if (see("hr")) {
    for (const e of await db.list("employees")) out.push({ label: e.name, hint: `Employee ${e.id} · ${e.department}`, href: `/hr/${e.id}` });
  }
  return out;
}
