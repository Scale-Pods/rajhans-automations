import "server-only";
import { AlertsView, AssistantView } from "@/components/modules/system";
import { requireModule } from "@/lib/auth/session";
import { todayISO } from "@/lib/dates";
import { alertsFor } from "@/lib/queries";

export async function AlertsData() {
  const user = await requireModule("alerts");
  return <AlertsView alerts={await alertsFor(user, todayISO())} />;
}

export async function AssistantData() {
  await requireModule("assistant");
  return <AssistantView />;
}
