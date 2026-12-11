"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { num } from "@/lib/format";
import { Empty } from "./primitives";

export type Column<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  /** Used for sorting and CSV export. */
  value: (row: T) => string | number;
  align?: "right";
};

function csv<T>(name: string, columns: Column<T>[], rows: T[]) {
  const escape = (v: string | number) => {
    // Leading =+-@ would be run as a formula by spreadsheets.
    const s = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : String(v);
    return `"${s.replaceAll('"', '""')}"`;
  };
  const lines = [columns.map((c) => escape(c.header)), ...rows.map((r) => columns.map((c) => escape(c.value(r))))];
  const url = URL.createObjectURL(new Blob(["﻿" + lines.map((l) => l.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataTable<T>({ rows, columns, rowKey, href, search, filters, pageSize = 15, exportName, empty = "Nothing matches these filters.", initialSort }: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  href?: (row: T) => string;
  /** Text searched by the search box. */
  search?: (row: T) => string;
  filters?: ReactNode;
  pageSize?: number;
  exportName?: string;
  empty?: string;
  initialSort?: { column: number; desc?: boolean };
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = q && search ? rows.filter((r) => search(r).toLowerCase().includes(q)) : rows;
    if (sort) {
      const column = columns[sort.column];
      out = [...out].sort((a, b) => {
        const x = column.value(a), y = column.value(b);
        const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en", { numeric: true });
        return sort.desc ? -order : order;
      });
    }
    return out;
  }, [rows, query, search, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = sorted.slice(current * pageSize, current * pageSize + pageSize);

  const open = (e: React.MouseEvent, row: T) => {
    if (!href || (e.target as HTMLElement).closest("a,button,input,[role=combobox]")) return;
    router.push(href(row));
  };

  return (
    <div className="panel">
      {(search || filters || exportName) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          {search && (
            <label className="relative w-full sm:w-64">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                className="input !pl-8"
                placeholder="Search"
                aria-label="Search this table"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
              />
            </label>
          )}
          {filters}
          {exportName && (
            <button type="button" className="btn ml-auto" onClick={() => csv(exportName, columns, sorted)} disabled={!sorted.length}>
              <Download size={14} /> Export
            </button>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <Empty>{empty}</Empty>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="tbl">
              <thead>
                <tr>
                  {columns.map((c, i) => (
                    <th key={c.header} className={c.align === "right" ? "num" : ""} aria-sort={sort?.column === i ? (sort.desc ? "descending" : "ascending") : "none"}>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 font-bold hover:text-ink"
                        onClick={() => setSort(sort?.column === i ? { column: i, desc: !sort.desc } : { column: i })}
                      >
                        {c.header}
                        {sort?.column === i && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={rowKey(row)} onClick={(e) => open(e, row)} className={href ? "cursor-pointer hover:bg-brand-soft/40" : ""}>
                    {columns.map((c, i) => (
                      <td key={c.header} className={c.align === "right" ? "num" : ""}>
                        {i === 0 && href ? <Link href={href(row)} className="link">{c.cell(row)}</Link> : c.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line md:hidden">
            {visible.map((row) => (
              <li key={rowKey(row)} onClick={(e) => open(e, row)} className="px-4 py-3">
                <div className="mb-1.5 font-bold text-ink">
                  {href ? <Link href={href(row)} className="link">{columns[0].cell(row)}</Link> : columns[0].cell(row)}
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {columns.slice(1).map((c) => (
                    <div key={c.header} className="min-w-0">
                      <dt className="text-[11px] font-semibold text-muted">{c.header}</dt>
                      <dd className="break-words text-[13px]">{c.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2 text-[12px] text-muted">
        <span>
          {sorted.length ? `${num(current * pageSize + 1)}–${num(current * pageSize + visible.length)} of ${num(sorted.length)}` : "0 records"}
        </span>
        {pages > 1 && (
          <span className="flex items-center gap-1">
            <button type="button" className="btn btn-sm" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft size={14} /></button>
            <span className="px-1.5 tabular-nums">{current + 1} / {pages}</span>
            <button type="button" className="btn btn-sm" aria-label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}><ChevronRight size={14} /></button>
          </span>
        )}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" className="mb-3 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-semibold ${value === t.id ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"}`}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 rounded bg-canvas px-1.5 text-[11px] text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
