import "server-only";
import { ROLES, type SessionUser } from "./roles";

// Sample accounts. Replace with Supabase Auth: keep SessionUser as the shape and
// take `role` from the user's app_metadata.
export const USERS: SessionUser[] = [
  { id: "u-admin", name: "Arjun Vora", email: "master@rajhans.demo", role: "admin", title: "Master administrator" },
  { id: "u-mgmt", name: "Rakesh Shah", email: "management@rajhans.demo", role: "management", title: "Director, Operations" },
  { id: "u-sales", name: "Priya Raval", email: "sales@rajhans.demo", role: "sales", title: "Sales Manager" },
  { id: "u-prod", name: "Jayesh Parmar", email: "production@rajhans.demo", role: "production", title: "Planning Head" },
  { id: "u-proc", name: "Mitul Pandya", email: "procurement@rajhans.demo", role: "procurement", title: "Purchase Manager" },
  { id: "u-disp", name: "Salim Sheikh", email: "dispatch@rajhans.demo", role: "dispatch", title: "Dispatch In-charge" },
  { id: "u-fin", name: "Bharat Trivedi", email: "finance@rajhans.demo", role: "finance", title: "Accounts Manager" },
  { id: "u-hr", name: "Komal Desai", email: "hr@rajhans.demo", role: "hr", title: "HR Manager" },
];

const SAMPLE_PASSWORD = "Rajhans@2026";
export const demoPassword = () => process.env.DEMO_PASSWORD || SAMPLE_PASSWORD;

// The sign-in page offers the sample accounts to pick from. Switched off with
// DEMO_LOGINS=off, and automatically once a private DEMO_PASSWORD is set, so a
// real password is never sent to the browser. Read when the app is built.
export function demoLogins() {
  if (process.env.DEMO_LOGINS === "off" || process.env.DEMO_PASSWORD) return null;
  return { password: SAMPLE_PASSWORD, accounts: USERS.map((u) => ({ email: u.email, label: ROLES[u.role].label })) };
}
