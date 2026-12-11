"use client";

import {
  BarChart3, Bell, Boxes, ClipboardList, Factory, Inbox, IndianRupee, LayoutGrid, LogOut, Menu, MessageSquare,
  Search, Settings, Target, Truck, UserRound, Users, Wallet, X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { Popover } from "@/components/ui/popover";
import { ROLES, type Module } from "@/lib/auth/roles";
import { fmtLong } from "@/lib/dates";
import type { Alert } from "@/lib/domain";
import { useApp } from "./app-context";
import { AssistantChat, useAssistant } from "./assistant";

const NAV: { group: string; items: { module: Module; label: string; icon: typeof Bell }[] }[] = [
  { group: "Overview", items: [
    { module: "dashboard", label: "Control tower", icon: LayoutGrid },
    { module: "analytics", label: "Analytics", icon: BarChart3 },
  ] },
  { group: "Operations", items: [
    { module: "orders", label: "Orders & delivery", icon: ClipboardList },
    { module: "production", label: "Production planning", icon: Factory },
    { module: "materials", label: "Material & procurement", icon: Boxes },
    { module: "dispatch", label: "Dispatch readiness", icon: Truck },
  ] },
  { group: "Commercial", items: [
    { module: "inquiries", label: "Sales inbox", icon: Inbox },
    { module: "leads", label: "Leads", icon: Target },
    { module: "customers", label: "Customers", icon: Users },
  ] },
  { group: "Finance", items: [
    { module: "collections", label: "Collections", icon: IndianRupee },
    { module: "payables", label: "Supplier payments", icon: Wallet },
  ] },
  { group: "Organisation", items: [
    { module: "hr", label: "People & HR", icon: UserRound },
    { module: "assistant", label: "AI assistant", icon: MessageSquare },
    { module: "admin", label: "Administration", icon: Settings },
  ] },
];

export type SearchEntry = { label: string; hint: string; href: string };

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { canSee, user } = useApp();
  return (
    <div className="flex h-full flex-col bg-white">
      <Link href="/dashboard" onClick={onNavigate} className="flex h-14 shrink-0 items-center border-b border-line px-4">
        <Image src="/brand/rajhans.png" alt="Rajhans" width={389} height={39} loading="eager" className="h-auto w-[150px]" />
      </Link>
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {NAV.map((section) => {
          const items = section.items.filter((i) => canSee(i.module));
          if (!items.length) return null;
          return (
            <div key={section.group} className="mb-1.5">
              <div className="px-2.5 pb-1 text-[11px] font-bold text-muted/80">{section.group}</div>
              {items.map(({ module, label, icon: Icon }) => {
                const active = pathname === `/${module}` || pathname.startsWith(`/${module}/`);
                return (
                  <Link
                    key={module}
                    href={`/${module}`}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded px-2.5 py-[5px] text-[13px] font-semibold ${active ? "bg-brand-soft text-brand-strong shadow-[inset_3px_0_0_var(--color-brand)]" : "text-body hover:bg-canvas"}`}
                  >
                    <Icon size={16} strokeWidth={1.8} aria-hidden /> {label}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="shrink-0 border-t border-line p-3">
        <div className="mb-2 min-w-0">
          <div className="truncate text-[13px] font-bold text-ink">{user.name}</div>
          <div className="truncate text-[11.5px] text-muted">{ROLES[user.role].label} · {user.title}</div>
        </div>
        <form action={signOut}>
          <button type="submit" className="btn btn-sm w-full"><LogOut size={14} /> Sign out</button>
        </form>
        <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted">
          Powered by <Image src="/brand/scalepods-dark.png" alt="ScalePods" width={458} height={76} loading="eager" className="h-auto w-[78px]" />
        </div>
      </div>
    </div>
  );
}

function GlobalSearch({ entries }: { entries: SearchEntry[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const q = query.trim().toLowerCase();
  const results = q.length < 2 ? [] : entries.filter((e) => `${e.label} ${e.hint}`.toLowerCase().includes(q)).slice(0, 8);

  const go = (entry?: SearchEntry) => {
    if (!entry) return;
    setQuery("");
    setOpen(false);
    input.current?.blur();
    router.push(entry.href);
  };

  return (
    <div className="relative min-w-0 max-w-md flex-1">
      <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
      <input
        ref={input}
        className="input !pl-8"
        placeholder="Search records"
        aria-label="Search records"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCursor(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setCursor((c) => Math.min(results.length - 1, c + 1));
          else if (e.key === "ArrowUp") setCursor((c) => Math.max(0, c - 1));
          else if (e.key === "Enter") go(results[cursor]);
          else return;
          e.preventDefault();
        }}
      />
      <Popover anchor={input} open={open && q.length >= 2} onClose={close} width={360}>
        {results.length ? (
          <ul className="py-1">
            {results.map((r, i) => (
              <li key={r.href}>
                <button type="button" onClick={() => go(r)} onPointerEnter={() => setCursor(i)} className={`block w-full px-3 py-2 text-left ${i === cursor ? "bg-brand-soft" : ""}`}>
                  <span className="block text-[13px] font-bold text-ink">{r.label}</span>
                  <span className="block truncate text-[11.5px] text-muted">{r.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-3 text-[13px] text-muted">No records match “{query.trim()}”.</p>
        )}
      </Popover>
    </div>
  );
}

const DOT = { bad: "bg-bad", warn: "bg-[#c8851a]", info: "bg-info" };

function Alerts({ alerts }: { alerts: Alert[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button ref={button} type="button" className="btn relative !w-10 !px-0" aria-label={`Alerts: ${alerts.length}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell size={16} />
        {alerts.length > 0 && <span className="absolute -right-1.5 -top-1.5 min-w-[18px] rounded-full bg-bad px-1 text-center text-[10.5px] font-bold leading-[18px] text-white">{alerts.length > 99 ? "99+" : alerts.length}</span>}
      </button>
      <Popover anchor={button} open={open} onClose={close} width={380}>
        <div className="border-b border-line px-3 py-2 text-[13px] font-bold text-ink">Alerts</div>
        <ul className="max-h-[55vh] overflow-y-auto">
          {alerts.slice(0, 8).map((a) => (
            <li key={a.id} className="border-b border-line">
              <Link href={a.href} onClick={close} className="flex gap-2.5 px-3 py-2.5 hover:bg-canvas">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[a.tone]}`} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold text-ink">{a.title}</span>
                  <span className="block text-[12px] text-muted">{a.detail}</span>
                </span>
              </Link>
            </li>
          ))}
          {!alerts.length && <li className="px-3 py-6 text-center text-[13px] text-muted">Nothing needs your attention.</li>}
        </ul>
        <Link href="/alerts" onClick={close} className="link block px-3 py-2 text-center text-[12.5px]">View all alerts</Link>
      </Popover>
    </>
  );
}

export function Shell({ children, alerts, search }: { children: ReactNode; alerts: Alert[]; search: SearchEntry[] }) {
  const pathname = usePathname();
  const { today } = useApp();
  const { open, setOpen } = useAssistant();
  const [menu, setMenu] = useState(false);
  const onAssistantPage = pathname === "/assistant";

  useEffect(() => {
    if (!menu && !open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        setMenu(false);
        setOpen(false);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [menu, open, setOpen]);

  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-line lg:block">
        <Sidebar />
      </aside>

      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Close menu" onClick={() => setMenu(false)} />
          <div className="relative h-full w-[17rem] max-w-[85vw] shadow-xl">
            <Sidebar onNavigate={() => setMenu(false)} />
          </div>
          <button type="button" className="btn absolute left-[min(17.5rem,calc(85vw+0.5rem))] top-2 !w-10 !px-0" aria-label="Close menu" onClick={() => setMenu(false)}><X size={16} /></button>
        </div>
      )}

      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-white px-3 sm:px-5">
        <button type="button" className="btn !w-10 !px-0 lg:hidden" aria-label="Open menu" onClick={() => setMenu(true)}><Menu size={17} /></button>
        <GlobalSearch entries={search} />
        <div className="ml-auto flex items-center gap-2">
          <span className="mr-1 hidden text-[12.5px] font-semibold text-muted xl:block">{fmtLong(today)}</span>
          <Alerts alerts={alerts} />
          {!onAssistantPage && (
            <button type="button" className="btn" aria-label="Open assistant" aria-expanded={open} onClick={() => setOpen(!open)}>
              <MessageSquare size={15} /> <span className="hidden sm:inline">Assistant</span>
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-5 sm:py-5">{children}</main>

      {open && !onAssistantPage && (
        <aside aria-label="Assistant" className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-white shadow-[-16px_0_40px_-24px_rgba(20,30,24,0.35)] sm:w-[400px]">
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
            <h2 className="text-[14px] font-bold">Business assistant</h2>
            <button type="button" className="rounded p-1.5 text-muted hover:bg-canvas" aria-label="Close assistant" onClick={() => setOpen(false)}><X size={17} /></button>
          </div>
          <AssistantChat className="flex-1" />
        </aside>
      )}
    </div>
  );
}
