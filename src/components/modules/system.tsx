"use client";

import Link from "next/link";
import { useState } from "react";
import { AssistantChat } from "@/components/shell/assistant";
import { Badge, Empty, PageHeader } from "@/components/ui/primitives";
import { Select } from "@/components/ui/select";
import type { Alert } from "@/lib/domain";

const AREA: Record<string, string> = {
  orders: "Orders", dispatch: "Dispatch", materials: "Material", production: "Production",
  inquiries: "Sales", collections: "Collections", payables: "Supplier payments", hr: "HR",
};
const TONE = { bad: "Urgent", warn: "Action", info: "Notice" };

export function AlertsView({ alerts }: { alerts: Alert[] }) {
  const [area, setArea] = useState("All");
  const [level, setLevel] = useState("All");
  const areas = [...new Set(alerts.map((a) => a.module))];
  const rows = alerts.filter((a) => (area === "All" || a.module === area) && (level === "All" || a.tone === level));
  return (
    <>
      <PageHeader title="Alerts" description="Signals worth acting on before they become problems." />
      <div className="mb-3 flex flex-wrap gap-2">
        <Select label="Area" prefix="Area" className="!w-56" value={area} onChange={setArea} options={[{ value: "All", label: "All" }, ...areas.map((a) => ({ value: a, label: AREA[a] }))]} />
        <Select label="Priority" prefix="Priority" className="!w-44" value={level} onChange={setLevel} options={[{ value: "All", label: "All" }, ...Object.entries(TONE).map(([value, label]) => ({ value, label }))]} />
      </div>
      <div className="panel">
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map((a) => (
              <li key={a.id}>
                <Link href={a.href} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-brand-soft/40">
                  <span className="w-16 shrink-0"><Badge tone={a.tone === "bad" ? "bad" : a.tone === "warn" ? "warn" : "info"}>{TONE[a.tone]}</Badge></span>
                  <span className="min-w-0 flex-1 basis-60"><span className="block font-bold text-ink">{a.title}</span><span className="block text-[12.5px] text-muted">{a.detail}</span></span>
                  <span className="text-[12px] text-muted">{AREA[a.module]}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <Empty>No alerts match.</Empty>}
      </div>
    </>
  );
}

export function AssistantView() {
  return (
    <>
      <PageHeader title="AI assistant" description="Powered by Claude, answering from the records your role can open. It reads; it never changes data." />
      <div className="panel mx-auto flex h-[calc(100dvh-13rem)] min-h-[420px] max-w-3xl flex-col">
        <AssistantChat className="flex-1" />
      </div>
    </>
  );
}
