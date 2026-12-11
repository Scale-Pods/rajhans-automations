# Rajhans Manufacturing & Operations Control Tower

Next.js 16 application built from the Rajhans x ScalePods proposal. It runs on sample data; Supabase is not connected yet.

## Run it

```bash
npm install
npm run dev                      # development
npm run build && npm run start   # production
```

Open http://localhost:3000.

For the AI assistant, put a Claude API key in `.env.local` and restart:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Without a key everything else works. The assistant says it is not connected, and "Generate draft" in the sales inbox uses a fixed template.

## Sample logins

Pick an account on the sign-in page, or type it. Password for all accounts: `Rajhans@2026`.

**Before real use:** set `DEMO_LOGINS=off` (or a private `DEMO_PASSWORD`) and rebuild, so the sign-in page stops offering one-click accounts.

| Email | Sees | Can do |
|---|---|---|
| master@rajhans.demo | Everything, including administration | Everything |
| management@rajhans.demo | All operations, sales and finance | Approve plans, purchase orders and quotations |
| sales@rajhans.demo | Orders, dispatch, inbox, leads, customers, analytics | Book and reschedule orders, handle inquiries, manage leads and customers |
| production@rajhans.demo | Orders, planning, materials, dispatch, analytics (no prices or purchase costs) | Update production and quality, schedule and approve jobs |
| procurement@rajhans.demo | Planning, materials, suppliers, analytics | Raise and receive purchase orders |
| dispatch@rajhans.demo | Orders and dispatch (no prices) | Mark deliveries dispatched |
| finance@rajhans.demo | Orders, customers, collections, supplier payments, analytics | Record invoices, payments and reminders |
| hr@rajhans.demo | People and HR only | Employees, attendance, leave |

Access rules live in one file, `src/lib/auth/roles.ts`. Pages, saved forms, navigation and the assistant's tools all read from it.

## Landing page screenshots

The images in `public/screens/` are captures of the app on sample data. Retake them after visible changes to the screens.

## Environment variables

| Name | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Claude assistant and reply drafts |
| `ANTHROPIC_MODEL` | Optional, defaults to `claude-opus-5-5` |
| `SESSION_SECRET` | Signs the login cookie. **Set it before deploying.** Locally a random one is created in `.data/` |
| `DEMO_PASSWORD` | Optional password for the sample accounts. Hides the account list on the sign-in page |
| `DEMO_LOGINS` | `off` hides the account list on the sign-in page |

## Where things are

```
src/app/                pages and the assistant API route
src/server/             per-module data loading and role redaction
src/components/         screens and UI controls
src/lib/domain.ts       business rules (statuses, shortfalls, ageing, follow-ups)
src/lib/actions.ts      every write, with permission check, validation and audit entry
src/lib/data/           data layer
src/lib/assistant/      Claude client and role-filtered tools
supabase/schema.sql     tables for the Supabase move
```

## Sample data

Generated from `src/lib/data/seed.ts` with dates relative to today, so "due today" and "overdue" stay meaningful. Saved changes go to `.data/db.json`; once something has been saved the data stops rolling forward. To start fresh, use **Administration → Restore sample data** or delete `.data/db.json`.

## Connecting Supabase

The app only talks to the `DataStore` interface (`src/lib/data/store.ts`). Pages and forms do not change.

1. Run `supabase/schema.sql` in the Supabase SQL editor.
2. `npm install @supabase/supabase-js`, then add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to `.env.local`.
3. Create `src/lib/data/supabase-store.ts`. This is a starting point that has not been run against a Supabase project:

```ts
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { DataStore } from "./store";

const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const PAGE = 1000; // Supabase returns at most 1000 rows per request

// The app expects optional fields to be absent, not null.
const clean = <T>(row: object) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null)) as T;
const check = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
  return data;
};

export const supabaseStore: DataStore = {
  async list(table) {
    const rows: object[] = [];
    for (let from = 0; ; from += PAGE) {
      const page = check(await client.from(table).select("*").order("id").range(from, from + PAGE - 1)) ?? [];
      rows.push(...page);
      if (page.length < PAGE) return rows.map((r) => clean(r));
    }
  },
  async get(table, id) {
    const row = check(await client.from(table).select("*").eq("id", id).maybeSingle());
    return row ? clean(row) : null;
  },
  async insert(table, row) {
    check(await client.from(table).insert(row as never));
    return row;
  },
  async update(table, id, patch) {
    // Fields set to undefined must be cleared in the database.
    const values = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v]));
    return clean(check(await client.from(table).update(values as never).eq("id", id).select().single()));
  },
};
```

4. In `src/lib/data/index.ts`, export `supabaseStore` as `db`.

Still to do at that point:

- Replace the sample accounts in `src/lib/auth/users.ts` with Supabase Auth.
- Load real master data (from the ERP or spreadsheets); the sample data is not copied across.
- Move record numbering to database sequences. Numbers are currently worked out in the app, so two people saving at the same moment could collide.
- Move multi-step writes (for example receiving a purchase order) into database functions so they succeed or fail together.

## Reading a customer PO

In **Orders & delivery > New order**, upload a PDF or image (up to 4 MB). Claude fills the form; a person checks it and saves. Needs `ANTHROPIC_API_KEY`. Code: `src/app/api/extract/route.ts`.

## Before going live

- The local data file is for one running server. Serverless hosts such as Vercel do not keep it, so connect Supabase before deploying there.
- Login lockout and the assistant's rate limit are held in memory, per server.
- Email sending, WhatsApp notifications and ERP sync are recorded in the app but not connected to any outside service.
