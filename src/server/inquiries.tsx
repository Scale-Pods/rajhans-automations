import "server-only";
import { notFound } from "next/navigation";
import { InboxView, InquiryDetail } from "@/components/modules/inquiries";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { followUpDue, isEscalated } from "@/lib/domain";

export async function InquiriesData() {
  await requireModule("inquiries");
  const today = todayISO();
  const [inquiries, [settings]] = await Promise.all([db.list("inquiries"), db.list("settings")]);
  return (
    <InboxView
      followUpDays={settings.followUpDays}
      rows={inquiries.map((i) => ({
        id: i.id, company: i.customerName, subject: i.subject, received: i.receivedOn, category: i.category,
        lastResponse: i.lastResponseOn ?? "", status: i.status, urgency: i.urgency, owner: i.owner,
        followUp: followUpDue(i, today)?.date ?? "", escalated: isEscalated(i, today, settings.escalateHighUrgency),
      }))}
    />
  );
}

export async function InquiryData({ params }: { params: Promise<{ id: string }> }) {
  await requireModule("inquiries");
  const { id } = await params;
  const inquiry = await db.get("inquiries", id);
  if (!inquiry) notFound();
  const [settings] = await db.list("settings");
  const today = todayISO();
  return (
    <InquiryDetail
      inquiry={inquiry}
      nextFollowUp={followUpDue(inquiry, today)}
      escalated={isEscalated(inquiry, today, settings.escalateHighUrgency)}
    />
  );
}
