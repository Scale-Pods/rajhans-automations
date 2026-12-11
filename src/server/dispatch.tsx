import "server-only";
import { DispatchView } from "@/components/modules/dispatch";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { addDays, todayISO } from "@/lib/dates";
import { dispatchBuckets, openTranches, trancheState } from "@/lib/domain";
import { customerNames } from "@/lib/queries";

export async function DispatchData() {
  await requireModule("dispatch");
  const today = todayISO();
  const [orders, names] = await Promise.all([db.list("orders"), customerNames()]);
  const row = ({ order, tranche }: ReturnType<typeof openTranches>[number]) => ({
    key: tranche.id, orderId: order.id, customer: names[order.customerId], alloy: order.alloy, product: order.product,
    qty: tranche.qty, ready: tranche.readyQty, date: tranche.date, qc: tranche.qc,
    state: trancheState(tranche, today) as string, note: tranche.riskNote ?? "", vehicle: tranche.vehicle ?? "", lrNo: tranche.lrNo ?? "",
  });
  const shipped = orders.flatMap((order) =>
    order.tranches
      .filter((t) => t.dispatch === "Dispatched" && t.dispatchedOn! >= addDays(today, -90))
      .map((tranche) => ({ ...row({ order, tranche }), date: tranche.dispatchedOn! })));
  return <DispatchView buckets={dispatchBuckets(orders, today)} pending={openTranches(orders).map(row)} shipped={shipped} />;
}
