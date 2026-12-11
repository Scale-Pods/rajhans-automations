import "server-only";
import { notFound } from "next/navigation";
import { LeadDetail, LeadsView } from "@/components/modules/leads";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";

export async function LeadsData() {
  await requireModule("leads");
  return <LeadsView leads={await db.list("leads")} />;
}

export async function LeadData({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("leads");
  const { id } = await params;
  const lead = await db.get("leads", id);
  if (!lead) notFound();
  return <LeadDetail lead={lead} />;
}
