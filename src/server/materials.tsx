import "server-only";
import { notFound } from "next/navigation";
import { AlloyDetail, MaterialsView, SupplierDetail } from "@/components/modules/materials";
import { canSee, canSeeCosts } from "@/lib/auth/roles";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { balance } from "@/lib/domain";
import { customerNames, materialRows, supplierNames } from "@/lib/queries";
import type { PurchaseOrder } from "@/lib/types";

// Purchase rates are zeroed before they leave the server for roles that may not see costs.
const hideRates = (pos: PurchaseOrder[], costs: boolean) => (costs ? pos : pos.map((p) => ({ ...p, rate: 0 })));

export async function MaterialsData() {
  const user = await requireModule("materials");
  const costs = canSeeCosts(user.role);
  const today = todayISO();
  const [{ rows, pos, settings }, suppliers] = await Promise.all([materialRows(today), db.list("suppliers")]);
  return <MaterialsView costs={costs} horizon={settings.materialHorizonDays} materials={costs ? rows : rows.map((m) => ({ ...m, ratePerKg: 0 }))} pos={hideRates(pos, costs)} suppliers={suppliers} />;
}

export async function AlloyData({ params }: { params: Promise<{ alloy: string }> }) {
  const user = await requireModule("materials");
  const { alloy } = await params;
  const today = todayISO();
  const [{ rows, pos, orders }, suppliers, names] = await Promise.all([materialRows(today), db.list("suppliers"), customerNames()]);
  const material = rows.find((m) => m.id === alloy);
  if (!material) notFound();
  const customerOf = Object.fromEntries(orders.map((o) => [o.id, names[o.customerId]]));
  const costs = canSeeCosts(user.role);
  return (
    <AlloyDetail
      costs={costs}
      canOpenOrders={canSee(user.role, "orders")}
      material={costs ? material : { ...material, ratePerKg: 0 }}
      customerOf={Object.fromEntries(material.orders.map((o) => [o.orderId, customerOf[o.orderId]]))}
      pos={hideRates(pos.filter((p) => p.alloy === material.id), costs).sort((a, b) => b.raisedOn.localeCompare(a.raisedOn))}
      suppliers={suppliers}
    />
  );
}

export async function SupplierData({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("materials");
  const { id } = await params;
  const supplier = await db.get("suppliers", id);
  if (!supplier) notFound();
  const [pos, invoices, names] = await Promise.all([db.list("purchaseOrders"), db.list("invoices"), supplierNames()]);
  const owed = invoices.filter((i) => i.kind === "payable" && i.partyId === id && balance(i) > 0);
  return (
    <SupplierDetail
      supplier={supplier}
      name={names[id]}
      pos={hideRates(pos.filter((p) => p.supplierId === id), canSeeCosts(user.role)).sort((a, b) => b.raisedOn.localeCompare(a.raisedOn))}
      payables={canSee(user.role, "payables") ? owed.map((i) => ({ id: i.id, due: i.dueDate, amount: balance(i) })) : null}
    />
  );
}
