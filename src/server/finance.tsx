import "server-only";
import { notFound } from "next/navigation";
import { InvoiceDetail, LedgerView } from "@/components/modules/finance";
import { canSee, type SessionUser } from "@/lib/auth/roles";
import { requireModule } from "@/lib/auth/session";
import { db } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { ageing, balance, financeKpis, invoiceStatus } from "@/lib/domain";
import { customerNames, supplierNames } from "@/lib/queries";
import type { Invoice } from "@/lib/types";

async function ledger(kind: Invoice["kind"]) {
  const today = todayISO();
  const [invoices, names] = await Promise.all([db.list("invoices"), kind === "receivable" ? customerNames() : supplierNames()]);
  const mine = invoices.filter((i) => i.kind === kind);
  return (
    <LedgerView
      kind={kind}
      kpis={financeKpis(mine, kind, today)}
      ageing={ageing(mine, kind, today)}
      parties={Object.entries(names).map(([value, label]) => ({ value, label }))}
      payments={mine.flatMap((i) => i.payments.map((p) => ({ on: p.on, amount: p.amount })))}
      rows={mine.map((i) => ({
        id: i.id, party: names[i.partyId], partyId: i.partyId, invoiceDate: i.invoiceDate, due: i.dueDate, terms: i.termsDays,
        amount: i.amount, balance: balance(i), status: invoiceStatus(i, today), erp: i.erp,
        lastFollowUp: i.followUps.at(-1)?.on ?? "",
      }))}
    />
  );
}

export async function CollectionsData() {
  await requireModule("collections");
  return ledger("receivable");
}

export async function PayablesData() {
  await requireModule("payables");
  return ledger("payable");
}

async function detail(kind: Invoice["kind"], id: string, user: SessionUser) {
  const invoice = await db.get("invoices", id);
  if (!invoice || invoice.kind !== kind) notFound();
  const today = todayISO();
  const names = await (kind === "receivable" ? customerNames() : supplierNames());
  const partyHref =
    kind === "receivable" ? (canSee(user.role, "customers") ? `/customers/${invoice.partyId}` : null)
    : canSee(user.role, "materials") ? `/materials/suppliers/${invoice.partyId}` : null;
  return (
    <InvoiceDetail
      invoice={invoice}
      party={names[invoice.partyId]}
      partyHref={partyHref}
      status={invoiceStatus(invoice, today)}
      balance={balance(invoice)}
      orderHref={invoice.orderId && canSee(user.role, "orders") ? `/orders/${invoice.orderId}` : null}
    />
  );
}

export async function ReceivableData({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("collections");
  return detail("receivable", (await params).id, user);
}

export async function PayableData({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("payables");
  return detail("payable", (await params).id, user);
}
