import "server-only";
import { ProductionView } from "@/components/modules/production";
import { canSee } from "@/lib/auth/roles";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { addDays, todayISO } from "@/lib/dates";
import { openTranches, productionRecommendations, trancheState } from "@/lib/domain";
import { customerNames, materialRows } from "@/lib/queries";

export async function ProductionData() {
  const user = await requireModule("production");
  const today = todayISO();
  const [{ rows, orders, settings }, jobs, logs, names] = await Promise.all([
    materialRows(today), db.list("jobs"), db.list("productionLogs"), customerNames(),
  ]);
  const scheduled = new Set(jobs.filter((j) => j.status !== "Completed").map((j) => j.trancheId));
  const requirements = openTranches(orders)
    .filter(({ tranche }) => tranche.production !== "Complete" && tranche.date <= addDays(today, 13))
    .map(({ order, tranche }) => ({
      key: tranche.id, orderId: order.id, customer: names[order.customerId], alloy: order.alloy, product: order.product,
      qty: tranche.qty, date: tranche.date, state: trancheState(tranche, today) as string, scheduled: scheduled.has(tranche.id), priority: order.priority,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || b.qty - a.qty);

  return (
    <ProductionView
      canOpenOrders={canSee(user.role, "orders")}
      horizon={settings.materialHorizonDays}
      requirements={requirements}
      materials={rows.filter((m) => m.required > 0).sort((a, b) => b.shortfall - a.shortfall || b.required - a.required)
        .map((m) => ({ alloy: m.id, stock: m.stockKg, required: m.required, shortfall: m.shortfall, status: m.status }))}
      recommendations={productionRecommendations(rows, orders, today)}
      jobs={jobs.filter((j) => j.status !== "Completed" || j.end >= addDays(today, -7)).sort((a, b) => a.start.localeCompare(b.start))}
      logs={logs}
    />
  );
}
