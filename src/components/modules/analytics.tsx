"use client";

import { useState } from "react";
import { useApp } from "@/components/shell/app-context";
import { RankBars, TimeChart } from "@/components/ui/charts";
import { DateRangeFilter, dateFilter } from "@/components/ui/date-picker";
import { PageHeader, Panel, Stats, type StatItem } from "@/components/ui/primitives";
import { LINES } from "@/lib/catalog";
import { inRange } from "@/lib/dates";
import { compactRupees, num, pct, tonnes } from "@/lib/format";
import { LEAD_STAGES, type ProductionLog } from "@/lib/types";
import { bucketise } from "./series";

type Props = {
  orders: { date: string; qty: number; value: number; alloy: string; customer: string }[] | null;
  deliveries: { date: string; qty: number; onTime: boolean }[] | null;
  logs: ProductionLog[] | null;
  inquiries: { date: string; category: string; converted: boolean; responded: boolean }[] | null;
  leads: { date: string; stage: string; source: string; value: number }[] | null;
  invoices: { kind: "receivable" | "payable"; date: string; amount: number; due: string; payments: { on: string; amount: number }[] }[];
  purchases: { date: string; supplier: string; alloy: string; qty: number; amount: number }[] | null;
};

function top<T>(rows: T[], key: (r: T) => string, value: (r: T) => number, limit = 8) {
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(key(r), (totals.get(key(r)) ?? 0) + value(r));
  return [...totals].map(([label, v]) => ({ label, value: v })).sort((a, b) => b.value - a.value).slice(0, limit);
}

const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);

export function AnalyticsView({ orders, deliveries, logs, inquiries, leads, invoices, purchases }: Props) {
  const { today, prices } = useApp();
  const [period, setPeriod] = useState(() => dateFilter("Last 12 months", today));
  const range = period.range;
  const within = <T extends { date: string }>(rows: T[] | null) => (rows ?? []).filter((r) => inRange(r.date, range));
  const series = <T,>(rows: T[], date: (r: T) => string, value: (r: T) => number) => bucketise(rows, range, today, date, value);

  const booked = within(orders);
  const shipped = within(deliveries);
  const output = within(logs);
  const mail = within(inquiries);
  const pipeline = within(leads);
  const bought = within(purchases);
  const payments = (kind: "receivable" | "payable") => invoices.filter((i) => i.kind === kind).flatMap((i) => i.payments).filter((p) => inRange(p.on, range));
  const collected = payments("receivable");
  const paidOut = payments("payable");
  const raised = invoices.filter((i) => i.kind === "receivable" && inRange(i.date, range));
  const hasReceivables = invoices.some((i) => i.kind === "receivable");
  const hasPayables = invoices.some((i) => i.kind === "payable");

  // Days from invoice to money received, weighted by amount.
  const settled = invoices.filter((i) => i.kind === "receivable" && i.payments.some((p) => inRange(p.on, range)));
  const days = settled.flatMap((i) => i.payments.map((p) => ({ amount: p.amount, days: (Date.parse(p.on) - Date.parse(i.date)) / 86_400_000 })));
  const dso = days.length ? sum(days, (d) => d.days * d.amount) / sum(days, (d) => d.amount) : 0;

  const stats: StatItem[] = [];
  if (orders) stats.push({ label: "Order intake", value: tonnes(sum(booked, (o) => o.qty)), note: `${num(booked.length)} orders` });
  if (orders && prices) stats.push({ label: "Order value", value: compactRupees(sum(booked, (o) => o.value)) });
  if (deliveries) {
    stats.push(
      { label: "Dispatched", value: tonnes(sum(shipped, (d) => d.qty)), note: `${num(shipped.length)} deliveries` },
      { label: "On-time delivery", value: shipped.length ? pct((shipped.filter((d) => d.onTime).length / shipped.length) * 100) : "—", tone: "good" },
    );
  }
  if (logs) {
    const out = sum(output, (l) => l.outputKg);
    stats.push({ label: "Scrap rate", value: out ? `${((sum(output, (l) => l.scrapKg) / out) * 100).toFixed(1)}%` : "—" });
  }
  if (inquiries) stats.push({ label: "Inquiries answered", value: mail.length ? pct((mail.filter((m) => m.responded).length / mail.length) * 100) : "—", note: `${num(mail.length)} received` });
  if (hasReceivables) stats.push({ label: "Collected", value: compactRupees(sum(collected, (p) => p.amount)), note: dso ? `${dso.toFixed(0)} days to collect` : undefined });
  if (hasPayables) stats.push({ label: "Paid to suppliers", value: compactRupees(sum(paidOut, (p) => p.amount)) });

  const intake = series(booked, (o) => o.date, (o) => o.qty);
  const dispatchSeries = series(shipped, (d) => d.date, (d) => d.qty);
  const onTime = bucketise(shipped, range, today, (d) => d.date, () => 1, (d) => Number(d.onTime));
  const casting = series(output.filter((l) => l.line.startsWith("CC")), (l) => l.date, (l) => l.outputKg);
  const extrusion = series(output.filter((l) => l.line.startsWith("EX")), (l) => l.date, (l) => l.outputKg);
  const invoiced = series(raised, (i) => i.date, (i) => i.amount);
  const received = series(collected, (p) => p.on, (p) => p.amount);
  const outflow = series(paidOut, (p) => p.on, (p) => p.amount);

  // Series built from different row sets must share one axis.
  const align = (labels: string[], other: { labels: string[]; values: number[] }) => labels.map((l) => other.values[other.labels.indexOf(l)] ?? 0);

  return (
    <>
      <PageHeader title="Analytics" description="Trends from order, production, sales and finance records." actions={<DateRangeFilter label="Period" value={period} onChange={setPeriod} today={today} presets={["Last 7 days", "Last 30 days", "This month", "Last month", "Last 90 days", "Last 12 months"]} />} />
      <div className="mb-4"><Stats items={stats} columns={4} /></div>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {orders && deliveries && (
          <Panel title="Order intake and dispatch">
            <TimeChart labels={intake.labels} series={[{ name: "Booked", values: intake.values }, { name: "Dispatched", values: align(intake.labels, dispatchSeries) }]} format={tonnes} summary="Weight booked and dispatched over time" />
          </Panel>
        )}
        {deliveries && (
          <Panel title="On-time delivery">
            <TimeChart type="line" labels={onTime.labels} series={[{ name: "On time", values: onTime.all[0].map((total, i) => (total ? Math.round((onTime.all[1][i] / total) * 100) : 0)) }]} format={(v) => `${Math.round(v)}%`} summary="Share of deliveries dispatched on or before the due date" />
          </Panel>
        )}
        {logs && (
          <Panel title="Casting and extrusion output">
            <TimeChart type="line" labels={casting.labels} series={[{ name: "Casting", values: casting.values }, { name: "Extrusion", values: align(casting.labels, extrusion) }]} format={tonnes} summary="Output from casting and extrusion lines" />
          </Panel>
        )}
        {logs && (
          <Panel title="Output by line">
            <RankBars items={LINES.map((line) => ({ label: line, value: sum(output.filter((l) => l.line === line), (l) => l.outputKg) }))} format={tonnes} />
          </Panel>
        )}
        {orders && (
          <>
            <Panel title="Order intake by alloy"><RankBars items={top(booked, (o) => o.alloy, (o) => o.qty)} format={tonnes} /></Panel>
            <Panel title="Largest customers by weight"><RankBars items={top(booked, (o) => o.customer, (o) => o.qty)} format={tonnes} /></Panel>
          </>
        )}
        {hasReceivables && (
          <Panel title="Invoiced and collected">
            <TimeChart labels={invoiced.labels} series={[{ name: "Invoiced", values: invoiced.values }, { name: "Collected", values: align(invoiced.labels, received) }]} format={compactRupees} summary="Value invoiced and collected over time" />
          </Panel>
        )}
        {hasPayables && (
          <Panel title="Supplier payments">
            <TimeChart labels={outflow.labels} series={[{ name: "Paid", values: outflow.values }]} format={compactRupees} summary="Supplier payments over time" />
          </Panel>
        )}
        {leads && (
          <>
            <Panel title="Pipeline by stage"><RankBars items={LEAD_STAGES.map((stage) => ({ label: stage, value: sum(pipeline.filter((l) => l.stage === stage), (l) => l.value), note: `${pipeline.filter((l) => l.stage === stage).length} leads` }))} format={compactRupees} color="#2a6fbb" /></Panel>
            <Panel title="Lead sources"><RankBars items={top(pipeline, (l) => l.source, () => 1)} format={num} color="#2a6fbb" /></Panel>
          </>
        )}
        {inquiries && <Panel title="Inquiries by category"><RankBars items={top(mail, (m) => m.category, () => 1)} format={num} color="#2a6fbb" /></Panel>}
        {purchases && (
          <>
            <Panel title="Purchases by supplier"><RankBars items={top(bought, (p) => p.supplier, (p) => p.amount)} format={compactRupees} color="#c0601f" /></Panel>
            <Panel title="Material bought by alloy"><RankBars items={top(bought, (p) => p.alloy, (p) => p.qty)} format={tonnes} color="#c0601f" /></Panel>
          </>
        )}
      </div>
    </>
  );
}
