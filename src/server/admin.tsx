import "server-only";
import { AdminView } from "@/components/modules/admin";
import { requireModule } from "@/lib/auth/session";
import { USERS } from "@/lib/auth/users";
import { assistantConfigured, MODEL } from "@/lib/assistant/client";
import { db } from "@/lib/data";

export async function AdminData() {
  await requireModule("admin");
  const [audit, [settings], orders, invoices, inquiries] = await Promise.all([
    db.list("audit"), db.list("settings"), db.list("orders"), db.list("invoices"), db.list("inquiries"),
  ]);
  return (
    <AdminView
      users={USERS}
      audit={audit.sort((a, b) => b.at.localeCompare(a.at))}
      settings={settings}
      counts={{ orders: orders.length, invoices: invoices.length, inquiries: inquiries.length }}
      assistant={{ ready: assistantConfigured(), model: MODEL }}
    />
  );
}
