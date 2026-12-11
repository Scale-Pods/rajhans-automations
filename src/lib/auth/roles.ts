// Who can see what. This file is the single source of truth for the proxy, pages,
// server actions, navigation and the assistant's tools.

export const MODULES = [
  "dashboard", "orders", "production", "materials", "dispatch", "inquiries", "leads",
  "customers", "collections", "payables", "analytics", "hr", "alerts", "assistant", "admin",
] as const;
export type Module = (typeof MODULES)[number];

export type Action =
  | "orders.create" | "orders.edit"
  | "production.update" | "plan.approve"
  | "po.create" | "po.approve" | "po.receive"
  | "dispatch.update"
  | "inquiries.write" | "quote.approve"
  | "leads.write" | "customers.write"
  | "finance.write"
  | "hr.write"
  | "admin.write";

export type RoleId = "admin" | "management" | "sales" | "production" | "procurement" | "dispatch" | "finance" | "hr";

type Role = {
  label: string;
  summary: string;
  modules: Module[];
  actions: Action[];
  /** May see selling prices and order values. */
  prices: boolean;
};

const COMMON: Module[] = ["dashboard", "alerts", "assistant"];

export const ROLES: Record<RoleId, Role> = {
  admin: {
    label: "Master Admin",
    summary: "Every module, every record, system administration.",
    modules: [...MODULES],
    actions: [
      "orders.create", "orders.edit", "production.update", "plan.approve", "po.create", "po.approve", "po.receive",
      "dispatch.update", "inquiries.write", "quote.approve", "leads.write", "customers.write", "finance.write",
      "hr.write", "admin.write",
    ],
    prices: true,
  },
  management: {
    label: "Management",
    summary: "Whole-business visibility and approvals.",
    modules: [...COMMON, "orders", "production", "materials", "dispatch", "inquiries", "leads", "customers", "collections", "payables", "analytics"],
    actions: ["plan.approve", "po.approve", "quote.approve"],
    prices: true,
  },
  sales: {
    label: "Sales",
    summary: "Inquiries, leads, customers and order capture.",
    modules: [...COMMON, "orders", "dispatch", "inquiries", "leads", "customers", "analytics"],
    actions: ["orders.create", "orders.edit", "inquiries.write", "leads.write", "customers.write"],
    prices: true,
  },
  production: {
    label: "Production Planning",
    summary: "Delivery commitments, scheduling and material availability.",
    modules: [...COMMON, "orders", "production", "materials", "dispatch", "analytics"],
    actions: ["production.update", "plan.approve"],
    prices: false,
  },
  procurement: {
    label: "Procurement",
    summary: "Raw material stock, shortfalls, purchase orders and suppliers.",
    modules: [...COMMON, "production", "materials", "analytics"],
    actions: ["po.create", "po.receive"],
    prices: false,
  },
  dispatch: {
    label: "Dispatch",
    summary: "Readiness, quality release and shipment.",
    modules: [...COMMON, "orders", "dispatch"],
    actions: ["dispatch.update"],
    prices: false,
  },
  finance: {
    label: "Finance",
    summary: "Collections, supplier payments and customer accounts.",
    modules: [...COMMON, "orders", "customers", "collections", "payables", "analytics"],
    actions: ["finance.write"],
    prices: true,
  },
  hr: {
    label: "Human Resources",
    summary: "People, attendance, shifts and leave.",
    modules: [...COMMON, "hr"],
    actions: ["hr.write"],
    prices: false,
  },
};

export type SessionUser = { id: string; name: string; email: string; role: RoleId; title: string };

/** May see what raw material costs to buy. */
export const canSeeCosts = (role: RoleId) => role === "admin" || role === "management" || role === "procurement";

export const canSee = (role: RoleId, module: Module) => ROLES[role].modules.includes(module);
export const can = (role: RoleId, action: Action) => ROLES[role].actions.includes(action);

export function moduleForPath(pathname: string): Module | null {
  const segment = pathname.split("/")[1] ?? "";
  return (MODULES as readonly string[]).includes(segment) ? (segment as Module) : null;
}
