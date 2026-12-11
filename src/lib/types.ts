// Domain model. One interface per table; every row has a string `id`.
// Mirrored in supabase/schema.sql so the Supabase adapter maps 1:1.

export type Customer = {
  id: string;
  name: string;
  city: string;
  country: string;
  industry: string;
  contact: string;
  email: string;
  phone: string;
  gstin: string;
  since: string;
  termsDays: number;
  owner: string;
};

export type Tranche = {
  id: string;
  qty: number;
  date: string;
  production: "Planned" | "In Progress" | "Complete";
  dispatch: "Pending" | "Ready" | "Dispatched";
  readyQty: number;
  qc: "Pending" | "Passed" | "Hold";
  dispatchedOn?: string;
  vehicle?: string;
  lrNo?: string;
  riskNote?: string;
};

export type Order = {
  id: string;
  customerId: string;
  poRef: string;
  orderDate: string;
  alloy: string;
  product: string;
  size: string;
  ratePerKg: number;
  qty: number;
  priority: "Normal" | "High";
  notes: string;
  tranches: Tranche[];
};

export type Material = {
  id: string; // alloy grade
  name: string;
  family: string;
  stockKg: number;
  allocatedKg: number;
  reorderKg: number;
  ratePerKg: number;
  location: string;
};

export type Supplier = {
  id: string;
  name: string;
  city: string;
  supplies: string;
  contact: string;
  email: string;
  phone: string;
  termsDays: number;
  leadDays: number;
  onTimePct: number;
};

export type PurchaseOrder = {
  id: string;
  supplierId: string;
  alloy: string;
  qty: number;
  rate: number;
  raisedOn: string;
  eta: string;
  status: "Pending Approval" | "Approved" | "In Transit" | "Received" | "Rejected";
  raisedBy: string;
  approvedBy?: string;
  receivedOn?: string;
};

export type ProductionJob = {
  id: string;
  orderId: string;
  trancheId: string;
  line: string;
  alloy: string;
  qty: number;
  start: string;
  end: string;
  status: "Proposed" | "Approved" | "Running" | "Completed" | "On Hold";
  approvedBy?: string;
};

export type ProductionLog = {
  id: string;
  date: string;
  line: string;
  outputKg: number;
  scrapKg: number;
  downtimeHrs: number;
};

export type ThreadMessage = { at: string; direction: "in" | "out"; by: string; text: string };

export type FollowUp = {
  active: boolean;
  startedOn: string;
  steps: { day: number; sentOn?: string }[];
  stoppedReason?: string;
};

export type Inquiry = {
  id: string;
  customerName: string;
  customerId?: string;
  email: string;
  subject: string;
  receivedOn: string;
  lastResponseOn?: string;
  category: "New Inquiry" | "Follow-Up" | "Quotation" | "Existing Customer";
  status: "New" | "Draft Ready" | "Pending Approval" | "Awaiting Reply" | "Responded" | "Closed";
  alloy: string;
  product: string;
  qtyKg: number;
  urgency: "High" | "Medium" | "Low";
  owner: string;
  draft: string;
  quoteRate?: number;
  approvedBy?: string;
  thread: ThreadMessage[];
  followUp?: FollowUp;
  leadId?: string;
};

export const LEAD_STAGES = ["New", "Qualified", "Quoted", "Negotiation", "Won", "Lost"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export type Lead = {
  id: string;
  company: string;
  contact: string;
  email: string;
  country: string;
  source: "Email" | "Website" | "Referral" | "Trade Show" | "Repeat Business";
  stage: LeadStage;
  alloy: string;
  product: string;
  monthlyKg: number;
  value: number;
  owner: string;
  createdOn: string;
  nextActionOn: string;
  nextAction: string;
  notes: { at: string; by: string; text: string }[];
  inquiryId?: string;
};

export type Invoice = {
  id: string;
  kind: "receivable" | "payable";
  partyId: string;
  invoiceDate: string;
  termsDays: number;
  dueDate: string;
  amount: number;
  orderId?: string;
  erp: "Matched" | "Pending";
  payments: { on: string; amount: number; mode: string; ref: string; by: string }[];
  followUps: { on: string; by: string; channel: string; note: string }[];
};

export type Employee = {
  id: string;
  name: string;
  department: string;
  designation: string;
  shift: "A" | "B" | "C" | "General";
  joinedOn: string;
  phone: string;
  email: string;
  status: "Active" | "Probation" | "On Notice";
  monthlyCtc: number;
  // date -> P present, A absent, L leave, W weekly off
  attendance: Record<string, "P" | "A" | "L" | "W">;
};

export type LeaveRequest = {
  id: string;
  employeeId: string;
  type: "Casual" | "Sick" | "Earned";
  from: string;
  to: string;
  days: number;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  appliedOn: string;
  decidedBy?: string;
};

export type AuditEvent = {
  id: string;
  at: string;
  user: string;
  role: string;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
};

export type Settings = {
  id: "settings";
  followUpDays: number[];
  escalateHighUrgency: boolean;
  materialHorizonDays: number;
};

export type Tables = {
  customers: Customer;
  orders: Order;
  materials: Material;
  suppliers: Supplier;
  purchaseOrders: PurchaseOrder;
  jobs: ProductionJob;
  productionLogs: ProductionLog;
  inquiries: Inquiry;
  leads: Lead;
  invoices: Invoice;
  employees: Employee;
  leaves: LeaveRequest;
  audit: AuditEvent;
  settings: Settings;
};

export type Database = { [K in keyof Tables]: Tables[K][] };
