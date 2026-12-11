"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { draftReply } from "./assistant/draft";
import { can, ROLES, type Action, type SessionUser } from "./auth/roles";
import { getUser } from "./auth/session";
import { ALLOY_CODES, DEPARTMENTS, LINES, PRODUCTS, SIZE_LIMITS } from "./catalog";
import { db } from "./data";
import { addDays, diffDays, isISODate, todayISO } from "./dates";
import { balance } from "./domain";
import { categorise, mentionsPrice } from "./inbox";
import { LEAD_STAGES, type Inquiry, type Order, type Tables, type Tranche } from "./types";

export type ActionResult = { ok: true; message: string; id?: string } | { ok: false; error: string };

const date = z.string().refine(isISODate, "Choose a valid date");
const text = (label: string, max = 200) => z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);
const positive = (label: string) => z.coerce.number({ error: `${label} must be a number` }).positive(`${label} must be greater than zero`).max(1e9, `${label} is too large`);

class Refuse extends Error {}

async function mutate<S extends z.ZodType>(
  permission: Action, schema: S, input: unknown,
  work: (data: z.output<S>, user: SessionUser) => Promise<{ message: string; id?: string }>,
): Promise<ActionResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Your session has ended. Sign in again." };
  if (!can(user.role, permission)) return { ok: false, error: `The ${ROLES[user.role].label} role is not allowed to do this.` };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  try {
    const result = await work(parsed.data, user);
    revalidatePath("/", "layout");
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof Refuse) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "That could not be saved. Try again." };
  }
}

async function audit(user: SessionUser, action: string, entity: string, entityId: string, detail = "") {
  await db.insert("audit", {
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    at: new Date().toISOString(),
    user: user.name,
    role: ROLES[user.role].label,
    action, entity, entityId, detail,
  });
}

async function must<K extends keyof Tables>(table: K, id: string): Promise<Tables[K]> {
  const row = await db.get(table, id);
  if (!row) throw new Refuse(`${id} was not found.`);
  return row;
}

async function nextId(table: keyof Tables, prefix: string, width = 4): Promise<string> {
  const rows = await db.list(table);
  const highest = rows.reduce((max, r) => (r.id.startsWith(prefix) ? Math.max(max, Number(r.id.slice(prefix.length)) || 0) : max), 0);
  return `${prefix}${String(highest + 1).padStart(width, "0")}`;
}

// ------------------------------------------------------------------ orders

export async function createOrder(input: unknown) {
  const schema = z.object({
    customerId: text("Customer"),
    poRef: text("Customer PO reference", 40),
    alloy: z.enum(ALLOY_CODES as [string, ...string[]], { error: "Choose an alloy" }),
    product: z.enum(PRODUCTS, { error: "Choose a product form" }),
    size: text("Size", 40),
    ratePerKg: positive("Rate per kg"),
    priority: z.enum(["Normal", "High"]),
    notes: z.string().trim().max(500).default(""),
    tranches: z.array(z.object({ qty: positive("Delivery quantity"), date })).min(1, "Add at least one delivery").max(12),
  });
  return mutate("orders.create", schema, input, async (data, user) => {
    await must("customers", data.customerId);
    const today = todayISO();
    if (data.tranches.some((t) => t.date < today)) throw new Refuse("Delivery dates cannot be in the past.");
    const diameter = data.size.match(/^\s*(\d+(?:\.\d+)?)\s*mm/i);
    if (diameter && (Number(diameter[1]) < SIZE_LIMITS.min || Number(diameter[1]) > SIZE_LIMITS.max)) {
      throw new Refuse(`Size must be between ${SIZE_LIMITS.min} mm and ${SIZE_LIMITS.max} mm.`);
    }
    const id = await nextId("orders", "RM-");
    const tranches: Tranche[] = [...data.tranches]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t, i) => ({ id: `${id}-T${i + 1}`, qty: t.qty, date: t.date, production: "Planned", dispatch: "Pending", readyQty: 0, qc: "Pending" }));
    const order: Order = { ...data, id, orderDate: today, qty: tranches.reduce((s, t) => s + t.qty, 0), tranches };
    await db.insert("orders", order);
    await audit(user, "Created order", "Order", id, `${order.qty} kg ${order.alloy}`);
    return { id, message: `Order ${id} saved with ${tranches.length} scheduled ${tranches.length === 1 ? "delivery" : "deliveries"}.` };
  });
}

async function updateTranche(orderId: string, trancheId: string, change: (t: Tranche) => Tranche) {
  const order = await must("orders", orderId);
  const index = order.tranches.findIndex((t) => t.id === trancheId);
  if (index < 0) throw new Refuse("That delivery no longer exists.");
  const tranches = [...order.tranches];
  tranches[index] = change(tranches[index]);
  await db.update("orders", orderId, { tranches });
  return tranches[index];
}

export async function rescheduleTranche(input: unknown) {
  const schema = z.object({ orderId: text("Order"), trancheId: text("Delivery"), date, qty: positive("Quantity") });
  return mutate("orders.edit", schema, input, async (data, user) => {
    if (data.date < todayISO()) throw new Refuse("Choose today or a later date.");
    await updateTranche(data.orderId, data.trancheId, (t) => {
      if (t.dispatch === "Dispatched") throw new Refuse("Dispatched deliveries cannot be changed.");
      if (data.qty < t.readyQty) throw new Refuse(`${t.readyQty} kg is already ready. Quantity cannot go below that.`);
      const dispatch = t.dispatch === "Ready" && data.qty > t.readyQty ? "Pending" : t.dispatch;
      const production = dispatch === "Pending" && t.production === "Complete" && data.qty > t.readyQty ? "In Progress" : t.production;
      return { ...t, date: data.date, qty: data.qty, dispatch, production };
    });
    const order = await must("orders", data.orderId);
    await db.update("orders", data.orderId, { qty: order.tranches.reduce((s, t) => s + t.qty, 0) });
    await audit(user, "Rescheduled delivery", "Order", data.orderId, `${data.trancheId}: ${data.qty} kg on ${data.date}`);
    return { message: "Delivery schedule updated." };
  });
}

export async function updateProduction(input: unknown) {
  const schema = z.object({
    orderId: text("Order"),
    trancheId: text("Delivery"),
    production: z.enum(["Planned", "In Progress", "Complete"]),
    readyQty: z.coerce.number().min(0, "Ready quantity cannot be negative"),
    qc: z.enum(["Pending", "Passed", "Hold"]),
    riskNote: z.string().trim().max(200).default(""),
  });
  return mutate("production.update", schema, input, async (data, user) => {
    await updateTranche(data.orderId, data.trancheId, (t) => {
      if (t.dispatch === "Dispatched") throw new Refuse("This delivery has already been dispatched.");
      if (data.readyQty > t.qty) throw new Refuse(`Ready quantity cannot exceed ${t.qty} kg.`);
      if (data.production === "Planned" && data.readyQty > 0) throw new Refuse("A planned delivery cannot have ready quantity.");
      const ready = data.production === "Complete" && data.qc === "Passed" && data.readyQty === t.qty;
      return {
        ...t, production: data.production, readyQty: data.readyQty, qc: data.qc,
        dispatch: ready ? "Ready" : "Pending",
        riskNote: ready ? undefined : data.riskNote || undefined,
      };
    });
    await audit(user, "Updated production status", "Order", data.orderId, `${data.trancheId}: ${data.production}, QC ${data.qc}`);
    return { message: "Production status saved." };
  });
}

export async function markDispatched(input: unknown) {
  const schema = z.object({
    orderId: text("Order"), trancheId: text("Delivery"),
    dispatchedOn: date, vehicle: text("Vehicle number", 20), lrNo: text("LR / docket number", 30),
  });
  return mutate("dispatch.update", schema, input, async (data, user) => {
    if (data.dispatchedOn > todayISO()) throw new Refuse("Dispatch date cannot be in the future.");
    await updateTranche(data.orderId, data.trancheId, (t) => {
      if (t.dispatch !== "Ready") throw new Refuse("Only deliveries that are ready and QC-passed can be dispatched.");
      return { ...t, dispatch: "Dispatched", dispatchedOn: data.dispatchedOn, vehicle: data.vehicle.toUpperCase(), lrNo: data.lrNo };
    });
    await audit(user, "Marked dispatched", "Order", data.orderId, `${data.trancheId} on ${data.vehicle.toUpperCase()}`);
    return { message: `${data.orderId} marked as dispatched.` };
  });
}

// ------------------------------------------------------------------ production plan

export async function scheduleJob(input: unknown) {
  const schema = z.object({
    orderId: text("Order"), trancheId: text("Delivery"),
    line: z.enum(LINES as [string, ...string[]], { error: "Choose a line" }),
    start: date, end: date,
  });
  return mutate("production.update", schema, input, async (data, user) => {
    if (data.end < data.start) throw new Refuse("End date is before the start date.");
    const order = await must("orders", data.orderId);
    const tranche = order.tranches.find((t) => t.id === data.trancheId);
    if (!tranche || tranche.production === "Complete") throw new Refuse("This delivery does not need scheduling.");
    const existing = (await db.list("jobs")).find((j) => j.trancheId === data.trancheId && j.status !== "Completed");
    if (existing) throw new Refuse(`${existing.id} already covers this delivery.`);
    const id = await nextId("jobs", "JC-");
    await db.insert("jobs", { id, ...data, alloy: order.alloy, qty: tranche.qty, status: "Proposed" });
    await audit(user, "Proposed job card", "Job", id, `${data.orderId} on ${data.line}`);
    return { id, message: `${id} proposed on ${data.line}. It needs approval before it runs.` };
  });
}

export async function setJobStatus(input: unknown) {
  const schema = z.object({ id: text("Job"), status: z.enum(["Approved", "Running", "Completed", "On Hold"]) });
  return mutate("plan.approve", schema, input, async (data, user) => {
    const job = await must("jobs", data.id);
    const allowed: Record<string, string[]> = { Proposed: ["Approved", "On Hold"], Approved: ["Running", "On Hold"], Running: ["Completed", "On Hold"], "On Hold": ["Approved"], Completed: [] };
    if (!allowed[job.status].includes(data.status)) throw new Refuse(`A ${job.status.toLowerCase()} job cannot move to ${data.status.toLowerCase()}.`);
    await db.update("jobs", job.id, { status: data.status, ...(data.status === "Approved" ? { approvedBy: user.name } : {}) });
    if (data.status === "Running") {
      await updateTranche(job.orderId, job.trancheId, (t) => (t.production === "Planned" ? { ...t, production: "In Progress" } : t));
    }
    if (data.status === "Completed") {
      await updateTranche(job.orderId, job.trancheId, (t) => (t.dispatch === "Dispatched" ? t : { ...t, production: "Complete", readyQty: t.qty }));
    }
    await audit(user, `Job ${data.status.toLowerCase()}`, "Job", job.id, job.orderId);
    return { message: `${job.id} is now ${data.status.toLowerCase()}.` };
  });
}

// ------------------------------------------------------------------ procurement

export async function createPurchaseOrder(input: unknown) {
  const schema = z.object({
    supplierId: text("Supplier"),
    alloy: z.enum(ALLOY_CODES as [string, ...string[]], { error: "Choose an alloy" }),
    qty: positive("Quantity"), rate: positive("Rate per kg"), eta: date,
  });
  return mutate("po.create", schema, input, async (data, user) => {
    await must("suppliers", data.supplierId);
    const today = todayISO();
    if (data.eta < today) throw new Refuse("Expected arrival cannot be in the past.");
    const id = await nextId("purchaseOrders", `PUR-${today.slice(0, 4)}-`);
    await db.insert("purchaseOrders", { id, ...data, raisedOn: today, status: "Pending Approval", raisedBy: user.name });
    await audit(user, "Raised purchase order", "Purchase order", id, `${data.qty} kg ${data.alloy}`);
    return { id, message: `${id} raised and sent for approval.` };
  });
}

export async function decidePurchaseOrder(input: unknown) {
  const schema = z.object({ id: text("Purchase order"), approve: z.boolean() });
  return mutate("po.approve", schema, input, async (data, user) => {
    const po = await must("purchaseOrders", data.id);
    if (po.status !== "Pending Approval") throw new Refuse("This purchase order has already been decided.");
    await db.update("purchaseOrders", po.id, { status: data.approve ? "Approved" : "Rejected", approvedBy: user.name });
    await audit(user, data.approve ? "Approved purchase order" : "Rejected purchase order", "Purchase order", po.id);
    return { message: `${po.id} ${data.approve ? "approved" : "rejected"}.` };
  });
}

export async function advancePurchaseOrder(input: unknown) {
  const schema = z.object({ id: text("Purchase order"), to: z.enum(["In Transit", "Received"]) });
  return mutate("po.receive", schema, input, async (data, user) => {
    const po = await must("purchaseOrders", data.id);
    const ok = data.to === "In Transit" ? po.status === "Approved" : po.status === "Approved" || po.status === "In Transit";
    if (!ok) throw new Refuse(`A ${po.status.toLowerCase()} order cannot be marked ${data.to.toLowerCase()}.`);
    await db.update("purchaseOrders", po.id, { status: data.to, ...(data.to === "Received" ? { receivedOn: todayISO() } : {}) });
    if (data.to === "Received") {
      const material = await must("materials", po.alloy);
      await db.update("materials", po.alloy, { stockKg: material.stockKg + po.qty });
    }
    await audit(user, `Purchase order ${data.to.toLowerCase()}`, "Purchase order", po.id);
    return { message: data.to === "Received" ? `${po.qty} kg added to ${po.alloy} stock.` : `${po.id} marked in transit.` };
  });
}

// ------------------------------------------------------------------ sales inbox

export async function captureInquiry(input: unknown) {
  const schema = z.object({
    from: text("Company"), contact: text("Contact name", 80),
    email: z.email("Enter a valid email address"),
    subject: text("Subject", 160), body: text("Email text", 4000),
  });
  return mutate("inquiries.write", schema, input, async (data, user) => {
    const found = categorise(data, await db.list("customers"));
    const today = todayISO();
    const id = await nextId("inquiries", "INQ-");
    await db.insert("inquiries", {
      id, ...found, customerName: data.from, email: data.email, subject: data.subject, receivedOn: today,
      status: "New", owner: user.name, draft: "",
      thread: [{ at: today, direction: "in", by: data.contact, text: data.body }],
    });
    await audit(user, "Captured inquiry", "Inquiry", id, data.from);
    return { id, message: `${id} captured: ${found.alloy}, ${found.qtyKg ? `${found.qtyKg} kg` : "quantity not stated"}, ${found.urgency.toLowerCase()} urgency.` };
  });
}

const editable = (i: Inquiry) => {
  if (i.status === "Closed") throw new Refuse("This inquiry is closed.");
};

export async function saveDraft(input: unknown) {
  const schema = z.object({ id: text("Inquiry"), draft: text("Reply", 5000), quoteRate: z.coerce.number().min(0).max(1e6).default(0) });
  return mutate("inquiries.write", schema, input, async (data, user) => {
    const inquiry = await must("inquiries", data.id);
    editable(inquiry);
    // Editing a draft withdraws any earlier approval.
    await db.update("inquiries", inquiry.id, { draft: data.draft, quoteRate: data.quoteRate || undefined, approvedBy: undefined, status: "Draft Ready" });
    await audit(user, "Saved reply draft", "Inquiry", inquiry.id);
    return { message: "Draft saved." };
  });
}

export async function generateDraft(input: unknown) {
  return mutate("inquiries.write", z.object({ id: text("Inquiry") }), input, async (data, user) => {
    const inquiry = await must("inquiries", data.id);
    editable(inquiry);
    const { draft, source } = await draftReply(inquiry);
    await db.update("inquiries", inquiry.id, { draft, approvedBy: undefined, status: "Draft Ready" });
    await audit(user, "Generated reply draft", "Inquiry", inquiry.id, source);
    return { message: source === "Claude" ? "Draft written by Claude. Review it before sending." : "Standard draft added (Claude is not connected). Review it before sending." };
  });
}

export async function sendReply(input: unknown) {
  return mutate("inquiries.write", z.object({ id: text("Inquiry") }), input, async (data, user) => {
    const inquiry = await must("inquiries", data.id);
    editable(inquiry);
    if (!inquiry.draft) throw new Refuse("Write or generate a reply first.");
    const needsApproval = Boolean(inquiry.quoteRate) || mentionsPrice(inquiry.draft);
    if (needsApproval && !inquiry.approvedBy) {
      await db.update("inquiries", inquiry.id, { status: "Pending Approval" });
      await audit(user, "Sent quotation for approval", "Inquiry", inquiry.id);
      return { message: "This reply contains pricing, so it has gone to Management for approval." };
    }
    const today = todayISO();
    const [settings] = await db.list("settings");
    await db.update("inquiries", inquiry.id, {
      status: "Awaiting Reply", lastResponseOn: today, draft: "",
      thread: [...inquiry.thread, { at: today, direction: "out", by: user.name, text: inquiry.draft }],
      followUp: { active: true, startedOn: today, steps: settings.followUpDays.map((day) => ({ day })) },
    });
    await audit(user, "Sent reply", "Inquiry", inquiry.id);
    return { message: "Reply logged as sent. Follow-ups are scheduled." };
  });
}

export async function decideQuote(input: unknown) {
  const schema = z.object({ id: text("Inquiry"), approve: z.boolean() });
  return mutate("quote.approve", schema, input, async (data, user) => {
    const inquiry = await must("inquiries", data.id);
    if (inquiry.status !== "Pending Approval") throw new Refuse("There is no quotation waiting for approval.");
    await db.update("inquiries", inquiry.id, { status: "Draft Ready", approvedBy: data.approve ? user.name : undefined });
    await audit(user, data.approve ? "Approved quotation" : "Returned quotation", "Inquiry", inquiry.id);
    return { message: data.approve ? "Approved. Sales can now send it." : "Returned to Sales for changes." };
  });
}

export async function recordCustomerReply(input: unknown) {
  const schema = z.object({ id: text("Inquiry"), message: text("Customer's reply", 4000) });
  return mutate("inquiries.write", schema, input, async (data, user) => {
    const inquiry = await must("inquiries", data.id);
    editable(inquiry);
    await db.update("inquiries", inquiry.id, {
      status: "New", category: "Follow-Up",
      thread: [...inquiry.thread, { at: todayISO(), direction: "in", by: inquiry.customerName, text: data.message }],
      followUp: inquiry.followUp && { ...inquiry.followUp, active: false, stoppedReason: "Customer replied" },
    });
    await audit(user, "Logged customer reply", "Inquiry", inquiry.id);
    return { message: "Reply logged. The follow-up sequence has stopped." };
  });
}

export async function sendFollowUp(input: unknown) {
  return mutate("inquiries.write", z.object({ id: text("Inquiry") }), input, async (data, user) => {
    const inquiry = await must("inquiries", data.id);
    if (!inquiry.followUp?.active) throw new Refuse("There is no active follow-up sequence.");
    const index = inquiry.followUp.steps.findIndex((s) => !s.sentOn);
    if (index < 0) throw new Refuse("All follow-ups have been sent.");
    const today = todayISO();
    const steps = inquiry.followUp.steps.map((s, i) => (i === index ? { ...s, sentOn: today } : s));
    await db.update("inquiries", inquiry.id, {
      lastResponseOn: today,
      followUp: { ...inquiry.followUp, steps, active: steps.some((s) => !s.sentOn) },
      thread: [...inquiry.thread, { at: today, direction: "out", by: user.name, text: `Following up on "${inquiry.subject}". Please let us know if you need any further information.` }],
    });
    await audit(user, "Sent follow-up", "Inquiry", inquiry.id, `Day ${steps[index].day}`);
    return { message: "Follow-up logged." };
  });
}

export async function closeInquiry(input: unknown) {
  return mutate("inquiries.write", z.object({ id: text("Inquiry") }), input, async (data, user) => {
    const inquiry = await must("inquiries", data.id);
    editable(inquiry);
    await db.update("inquiries", inquiry.id, { status: "Closed", followUp: inquiry.followUp && { ...inquiry.followUp, active: false, stoppedReason: "Inquiry closed" } });
    await audit(user, "Closed inquiry", "Inquiry", inquiry.id);
    return { message: "Inquiry closed." };
  });
}

export async function convertToLead(input: unknown) {
  return mutate("leads.write", z.object({ id: text("Inquiry") }), input, async (data, user) => {
    const inquiry = await must("inquiries", data.id);
    if (inquiry.leadId) throw new Refuse(`Already tracked as ${inquiry.leadId}.`);
    const material = await db.get("materials", inquiry.alloy);
    const today = todayISO();
    const id = await nextId("leads", "LD-");
    await db.insert("leads", {
      id, company: inquiry.customerName, contact: inquiry.thread[0]?.by ?? inquiry.customerName, email: inquiry.email,
      country: "India", source: "Email", stage: "Qualified", alloy: inquiry.alloy, product: inquiry.product,
      monthlyKg: inquiry.qtyKg, value: Math.round(inquiry.qtyKg * (inquiry.quoteRate ?? (material ? material.ratePerKg + 55 : 0))),
      owner: inquiry.owner, createdOn: today, nextActionOn: addDays(today, 3), nextAction: "Follow up on inquiry",
      notes: [{ at: today, by: user.name, text: `Converted from ${inquiry.id}.` }], inquiryId: inquiry.id,
    });
    await db.update("inquiries", inquiry.id, { leadId: id });
    await audit(user, "Converted inquiry to lead", "Lead", id, inquiry.id);
    return { id, message: `Lead ${id} created.` };
  });
}

// ------------------------------------------------------------------ leads & customers

export async function createLead(input: unknown) {
  const schema = z.object({
    company: text("Company", 100), contact: text("Contact", 80), email: z.email("Enter a valid email address"),
    country: text("Country", 60),
    source: z.enum(["Email", "Website", "Referral", "Trade Show", "Repeat Business"], { error: "Choose a source" }),
    alloy: text("Alloy"), product: text("Product"),
    monthlyKg: positive("Monthly volume"), value: positive("Estimated value"),
    nextAction: text("Next action", 120), nextActionOn: date,
  });
  return mutate("leads.write", schema, input, async (data, user) => {
    const id = await nextId("leads", "LD-");
    const today = todayISO();
    await db.insert("leads", { id, ...data, stage: "New", owner: user.name, createdOn: today, notes: [{ at: today, by: user.name, text: "Lead created." }] });
    await audit(user, "Created lead", "Lead", id, data.company);
    return { id, message: `Lead ${id} added to the pipeline.` };
  });
}

export async function moveLead(input: unknown) {
  const schema = z.object({ id: text("Lead"), stage: z.enum(LEAD_STAGES) });
  return mutate("leads.write", schema, input, async (data, user) => {
    const lead = await must("leads", data.id);
    await db.update("leads", lead.id, { stage: data.stage, notes: [...lead.notes, { at: todayISO(), by: user.name, text: `Stage changed from ${lead.stage} to ${data.stage}.` }] });
    await audit(user, `Moved lead to ${data.stage}`, "Lead", lead.id);
    return { message: `${lead.company} moved to ${data.stage}.` };
  });
}

export async function addLeadNote(input: unknown) {
  const schema = z.object({ id: text("Lead"), note: text("Note", 1000), nextAction: text("Next action", 120), nextActionOn: date });
  return mutate("leads.write", schema, input, async (data, user) => {
    const lead = await must("leads", data.id);
    await db.update("leads", lead.id, { nextAction: data.nextAction, nextActionOn: data.nextActionOn, notes: [...lead.notes, { at: todayISO(), by: user.name, text: data.note }] });
    await audit(user, "Updated lead", "Lead", lead.id);
    return { message: "Note and next action saved." };
  });
}

const customerSchema = z.object({
  name: text("Company name", 100), contact: text("Contact", 80), email: z.email("Enter a valid email address"),
  phone: text("Phone", 30), city: text("City", 60), country: text("Country", 60), industry: text("Industry", 60),
  gstin: z.string().trim().max(20).default(""), termsDays: z.coerce.number().int().min(0).max(120),
});

export async function createCustomer(input: unknown) {
  return mutate("customers.write", customerSchema, input, async (data, user) => {
    const customers = await db.list("customers");
    if (customers.some((c) => c.name.toLowerCase() === data.name.toLowerCase())) throw new Refuse("A customer with this name already exists.");
    const id = await nextId("customers", "C", 3);
    await db.insert("customers", { id, ...data, since: todayISO(), owner: user.name });
    await audit(user, "Added customer", "Customer", id, data.name);
    return { id, message: `${data.name} added.` };
  });
}

export async function updateCustomer(input: unknown) {
  return mutate("customers.write", customerSchema.extend({ id: text("Customer") }), input, async ({ id, ...data }, user) => {
    await must("customers", id);
    await db.update("customers", id, data);
    await audit(user, "Edited customer", "Customer", id, data.name);
    return { id, message: "Customer details saved." };
  });
}

// ------------------------------------------------------------------ finance

export async function createInvoice(input: unknown) {
  const schema = z.object({
    kind: z.enum(["receivable", "payable"]), partyId: text("Party"), invoiceDate: date,
    termsDays: z.coerce.number().int().min(0, "Terms cannot be negative").max(120), amount: positive("Amount"),
  });
  return mutate("finance.write", schema, input, async (data, user) => {
    await must(data.kind === "receivable" ? "customers" : "suppliers", data.partyId);
    if (data.invoiceDate > todayISO()) throw new Refuse("Invoice date cannot be in the future.");
    const prefix = `${data.kind === "receivable" ? "INV" : "PO"}-${todayISO().slice(0, 4)}-`;
    const id = await nextId("invoices", prefix);
    await db.insert("invoices", { id, ...data, dueDate: addDays(data.invoiceDate, data.termsDays), erp: "Pending", payments: [], followUps: [] });
    await audit(user, "Recorded invoice", "Invoice", id, `${data.amount}`);
    return { id, message: `${id} recorded. It is marked pending ERP validation.` };
  });
}

export async function recordPayment(input: unknown) {
  const schema = z.object({
    id: text("Invoice"), amount: positive("Amount"), on: date,
    mode: z.enum(["RTGS", "NEFT", "Cheque", "LC", "UPI"], { error: "Choose a payment mode" }), ref: text("Reference", 40),
  });
  return mutate("finance.write", schema, input, async (data, user) => {
    const invoice = await must("invoices", data.id);
    if (data.on > todayISO()) throw new Refuse("Payment date cannot be in the future.");
    if (diffDays(data.on, invoice.invoiceDate) < 0) throw new Refuse("Payment date is before the invoice date.");
    if (data.amount > balance(invoice)) throw new Refuse(`Only ₹${balance(invoice).toLocaleString("en-IN")} is outstanding.`);
    await db.update("invoices", invoice.id, { payments: [...invoice.payments, { on: data.on, amount: data.amount, mode: data.mode, ref: data.ref, by: user.name }] });
    await audit(user, "Recorded payment", "Invoice", invoice.id, `${data.amount} by ${data.mode}`);
    return { message: "Payment recorded." };
  });
}

export async function logFollowUp(input: unknown) {
  const schema = z.object({ id: text("Invoice"), channel: z.enum(["Email", "Phone", "Visit", "WhatsApp"], { error: "Choose a channel" }), note: text("Note", 500) });
  return mutate("finance.write", schema, input, async (data, user) => {
    const invoice = await must("invoices", data.id);
    await db.update("invoices", invoice.id, { followUps: [...invoice.followUps, { on: todayISO(), by: user.name, channel: data.channel, note: data.note }] });
    await audit(user, "Logged follow-up", "Invoice", invoice.id, data.channel);
    return { message: "Follow-up added to the history." };
  });
}

export async function validateWithErp(input: unknown) {
  return mutate("finance.write", z.object({ id: text("Invoice") }), input, async (data, user) => {
    await must("invoices", data.id);
    await db.update("invoices", data.id, { erp: "Matched" });
    await audit(user, "Confirmed against ERP", "Invoice", data.id);
    return { message: "Marked as matched with the ERP record." };
  });
}

// ------------------------------------------------------------------ people

export async function addEmployee(input: unknown) {
  const departments = DEPARTMENTS.map((d) => d[0]) as [string, ...string[]];
  const schema = z.object({
    name: text("Name", 80), department: z.enum(departments, { error: "Choose a department" }), designation: text("Designation", 80),
    shift: z.enum(["A", "B", "C", "General"], { error: "Choose a shift" }), joinedOn: date,
    phone: text("Phone", 30), email: z.email("Enter a valid email address"), monthlyCtc: positive("Monthly CTC"),
  });
  return mutate("hr.write", schema, input, async (data, user) => {
    const id = await nextId("employees", "RJ-");
    await db.insert("employees", { id, ...data, status: "Probation", attendance: {} });
    await audit(user, "Added employee", "Employee", id, data.name);
    return { id, message: `${data.name} added as ${id}.` };
  });
}

export async function applyLeave(input: unknown) {
  const schema = z.object({
    employeeId: text("Employee"), type: z.enum(["Casual", "Sick", "Earned"], { error: "Choose a leave type" }),
    from: date, to: date, reason: text("Reason", 200),
  });
  return mutate("hr.write", schema, input, async (data, user) => {
    await must("employees", data.employeeId);
    if (data.to < data.from) throw new Refuse("The end date is before the start date.");
    const days = diffDays(data.to, data.from) + 1;
    if (days > 30) throw new Refuse("A single request cannot exceed 30 days.");
    const clash = (await db.list("leaves")).find((l) => l.employeeId === data.employeeId && l.status !== "Rejected" && l.from <= data.to && l.to >= data.from);
    if (clash) throw new Refuse(`Overlaps with ${clash.id}.`);
    const id = await nextId("leaves", "LV-");
    await db.insert("leaves", { id, ...data, days, status: "Pending", appliedOn: todayISO() });
    await audit(user, "Entered leave request", "Leave", id, data.employeeId);
    return { id, message: `${id} submitted for ${days} ${days === 1 ? "day" : "days"}.` };
  });
}

export async function decideLeave(input: unknown) {
  const schema = z.object({ id: text("Leave request"), approve: z.boolean() });
  return mutate("hr.write", schema, input, async (data, user) => {
    const leave = await must("leaves", data.id);
    if (leave.status !== "Pending") throw new Refuse("This request has already been decided.");
    await db.update("leaves", leave.id, { status: data.approve ? "Approved" : "Rejected", decidedBy: user.name });
    await audit(user, data.approve ? "Approved leave" : "Rejected leave", "Leave", leave.id);
    return { message: `Leave ${data.approve ? "approved" : "rejected"}.` };
  });
}

export async function markAttendance(input: unknown) {
  const schema = z.object({ employeeId: text("Employee"), date, code: z.enum(["P", "A", "L", "W"]) });
  return mutate("hr.write", schema, input, async (data, user) => {
    const employee = await must("employees", data.employeeId);
    if (data.date > todayISO()) throw new Refuse("Attendance cannot be marked for a future date.");
    await db.update("employees", employee.id, { attendance: { ...employee.attendance, [data.date]: data.code } });
    await audit(user, "Marked attendance", "Employee", employee.id, `${data.date}: ${data.code}`);
    return { message: "Attendance updated." };
  });
}

// ------------------------------------------------------------------ administration

export async function saveSettings(input: unknown) {
  const schema = z.object({
    followUpDays: z.array(z.coerce.number().int().min(1, "Follow-up days start at 1").max(21, "Follow-ups can run for at most 21 days")).min(1, "Keep at least one follow-up").max(8),
    escalateHighUrgency: z.boolean(),
    materialHorizonDays: z.coerce.number().int().min(1).max(60),
  });
  return mutate("admin.write", schema, input, async (data, user) => {
    const followUpDays = [...new Set(data.followUpDays)].sort((a, b) => a - b);
    await db.update("settings", "settings", { ...data, followUpDays });
    await audit(user, "Changed settings", "Settings", "settings", `Follow-ups on day ${followUpDays.join(", ")}`);
    return { message: "Settings saved." };
  });
}

export async function resetSampleData() {
  return mutate("admin.write", z.object({}), {}, async () => {
    await db.reset?.();
    return { message: "Sample data restored." };
  });
}
