-- Tables for the Supabase adapter. Names and columns match src/lib/types.ts exactly
-- (hence the quoted camelCase), so rows need no renaming in either direction.
-- Nested lists such as delivery tranches and payments are stored as jsonb.

create table "customers" (
  "id" text primary key,
  "name" text not null,
  "city" text not null,
  "country" text not null,
  "industry" text not null,
  "contact" text not null,
  "email" text not null,
  "phone" text not null,
  "gstin" text not null default '',
  "since" date not null,
  "termsDays" int not null,
  "owner" text not null
);

create table "suppliers" (
  "id" text primary key,
  "name" text not null,
  "city" text not null,
  "supplies" text not null,
  "contact" text not null,
  "email" text not null,
  "phone" text not null,
  "termsDays" int not null,
  "leadDays" int not null,
  "onTimePct" numeric not null
);

create table "materials" (
  "id" text primary key,
  "name" text not null,
  "family" text not null,
  "stockKg" numeric not null,
  "allocatedKg" numeric not null,
  "reorderKg" numeric not null,
  "ratePerKg" numeric not null,
  "location" text not null
);

create table "orders" (
  "id" text primary key,
  "customerId" text not null references "customers" ("id"),
  "poRef" text not null,
  "orderDate" date not null,
  "alloy" text not null,
  "product" text not null,
  "size" text not null,
  "ratePerKg" numeric not null,
  "qty" numeric not null,
  "priority" text not null check ("priority" in ('Normal', 'High')),
  "notes" text not null default '',
  "tranches" jsonb not null default '[]'
);

create table "purchaseOrders" (
  "id" text primary key,
  "supplierId" text not null references "suppliers" ("id"),
  "alloy" text not null,
  "qty" numeric not null,
  "rate" numeric not null,
  "raisedOn" date not null,
  "eta" date not null,
  "status" text not null check ("status" in ('Pending Approval', 'Approved', 'In Transit', 'Received', 'Rejected')),
  "raisedBy" text not null,
  "approvedBy" text,
  "receivedOn" date
);

create table "jobs" (
  "id" text primary key,
  "orderId" text not null references "orders" ("id"),
  "trancheId" text not null,
  "line" text not null,
  "alloy" text not null,
  "qty" numeric not null,
  "start" date not null,
  "end" date not null,
  "status" text not null check ("status" in ('Proposed', 'Approved', 'Running', 'Completed', 'On Hold')),
  "approvedBy" text
);

create table "productionLogs" (
  "id" text primary key,
  "date" date not null,
  "line" text not null,
  "outputKg" numeric not null,
  "scrapKg" numeric not null,
  "downtimeHrs" numeric not null
);

create table "inquiries" (
  "id" text primary key,
  "customerName" text not null,
  "customerId" text references "customers" ("id"),
  "email" text not null,
  "subject" text not null,
  "receivedOn" date not null,
  "lastResponseOn" date,
  "category" text not null,
  "status" text not null,
  "alloy" text not null default '',
  "product" text not null default '',
  "qtyKg" numeric not null default 0,
  "urgency" text not null,
  "owner" text not null,
  "draft" text not null default '',
  "quoteRate" numeric,
  "approvedBy" text,
  "thread" jsonb not null default '[]',
  "followUp" jsonb,
  "leadId" text
);

create table "leads" (
  "id" text primary key,
  "company" text not null,
  "contact" text not null,
  "email" text not null,
  "country" text not null,
  "source" text not null,
  "stage" text not null,
  "alloy" text not null,
  "product" text not null,
  "monthlyKg" numeric not null,
  "value" numeric not null,
  "owner" text not null,
  "createdOn" date not null,
  "nextActionOn" date not null,
  "nextAction" text not null,
  "notes" jsonb not null default '[]',
  "inquiryId" text
);

-- "partyId" is a customer id for receivables and a supplier id for payables.
create table "invoices" (
  "id" text primary key,
  "kind" text not null check ("kind" in ('receivable', 'payable')),
  "partyId" text not null,
  "invoiceDate" date not null,
  "termsDays" int not null,
  "dueDate" date not null,
  "amount" numeric not null,
  "orderId" text,
  "erp" text not null check ("erp" in ('Matched', 'Pending')),
  "payments" jsonb not null default '[]',
  "followUps" jsonb not null default '[]'
);

create table "employees" (
  "id" text primary key,
  "name" text not null,
  "department" text not null,
  "designation" text not null,
  "shift" text not null,
  "joinedOn" date not null,
  "phone" text not null,
  "email" text not null,
  "status" text not null,
  "monthlyCtc" numeric not null,
  "attendance" jsonb not null default '{}'
);

create table "leaves" (
  "id" text primary key,
  "employeeId" text not null references "employees" ("id"),
  "type" text not null,
  "from" date not null,
  "to" date not null,
  "days" int not null,
  "reason" text not null,
  "status" text not null,
  "appliedOn" date not null,
  "decidedBy" text
);

create table "audit" (
  "id" text primary key,
  "at" timestamptz not null,
  "user" text not null,
  "role" text not null,
  "action" text not null,
  "entity" text not null,
  "entityId" text not null,
  "detail" text not null
);

create table "settings" (
  "id" text primary key,
  "followUpDays" jsonb not null,
  "escalateHighUrgency" boolean not null,
  "materialHorizonDays" int not null
);

insert into "settings" values ('settings', '[3, 7, 14, 21]', true, 7);

create index on "orders" ("customerId");
create index on "invoices" ("kind", "dueDate");
create index on "productionLogs" ("date");
create index on "audit" ("at" desc);

-- Row level security with no policies: the public (anon) key can read nothing.
-- The app reaches these tables only from the server with the service role key,
-- and enforces role access itself (src/lib/auth/roles.ts).
alter table "customers" enable row level security;
alter table "suppliers" enable row level security;
alter table "materials" enable row level security;
alter table "orders" enable row level security;
alter table "purchaseOrders" enable row level security;
alter table "jobs" enable row level security;
alter table "productionLogs" enable row level security;
alter table "inquiries" enable row level security;
alter table "leads" enable row level security;
alter table "invoices" enable row level security;
alter table "employees" enable row level security;
alter table "leaves" enable row level security;
alter table "audit" enable row level security;
alter table "settings" enable row level security;
