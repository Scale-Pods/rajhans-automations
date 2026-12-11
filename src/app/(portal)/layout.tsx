import { Suspense } from "react";
import { AppProvider } from "@/components/shell/app-context";
import { AssistantProvider } from "@/components/shell/assistant";
import { Shell } from "@/components/shell/shell";
import { PageSkeleton } from "@/components/ui/primitives";
import { ToastProvider } from "@/components/ui/toast";
import { assistantConfigured } from "@/lib/assistant/client";
import { requireUser } from "@/lib/auth/session";
import { todayISO } from "@/lib/dates";
import { alertsFor, searchIndex } from "@/lib/queries";

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Portal>{children}</Portal>
    </Suspense>
  );
}

async function Portal({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const today = todayISO();
  const [alerts, search] = await Promise.all([alertsFor(user, today), searchIndex(user)]);
  return (
    <AppProvider value={{ user, today, assistantReady: assistantConfigured() }}>
      <ToastProvider>
        {/* keyed so a different sign-in never inherits a conversation */}
        <AssistantProvider key={user.id}>
          <Shell alerts={alerts} search={search}>{children}</Shell>
        </AssistantProvider>
      </ToastProvider>
    </AppProvider>
  );
}

function ShellFallback() {
  return (
    <div className="min-h-dvh lg:pl-60">
      <div className="fixed inset-y-0 left-0 hidden w-60 border-r border-line bg-white lg:block" />
      <div className="h-14 border-b border-line bg-white" />
      <main className="mx-auto max-w-[1500px] px-3 py-5 sm:px-5">
        <PageSkeleton />
      </main>
    </div>
  );
}
