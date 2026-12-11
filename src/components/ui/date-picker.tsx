"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, addMonths, fmtDate, fmtDay, fmtLong, monthStart, PRESETS, presetRange, toUTC, type Preset, type Range } from "@/lib/dates";
import { Popover } from "./popover";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function Calendar({ view, setView, focus, setFocus, onPick, range, min, max, today }: {
  view: string;
  setView: (v: string) => void;
  focus: string;
  setFocus: (v: string) => void;
  onPick: (iso: string) => void;
  range: { from?: string; to?: string };
  min?: string;
  max?: string;
  today: string;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const keyboard = useRef(true);
  const first = toUTC(view);
  const lead = (first.getUTCDay() + 6) % 7; // weeks start on Monday
  const start = addDays(view, -lead);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const off = (iso: string) => Boolean((min && iso < min) || (max && iso > max));

  useEffect(() => {
    if (keyboard.current) grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus({ preventScroll: true });
    keyboard.current = false;
  }, [focus]);

  const move = (e: React.KeyboardEvent) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(e.key in steps)) return;
    e.preventDefault();
    const next = addDays(focus, steps[e.key]);
    keyboard.current = true;
    setFocus(next);
    setView(monthStart(next));
  };

  return (
    <div className="w-[272px] p-3">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className="rounded p-1.5 hover:bg-canvas" aria-label="Previous month" onClick={() => setView(addMonths(view, -1))}>
          <ChevronLeft size={16} />
        </button>
        <div className="text-[13px] font-bold text-ink">{MONTHS[first.getUTCMonth()]} {first.getUTCFullYear()}</div>
        <button type="button" className="rounded p-1.5 hover:bg-canvas" aria-label="Next month" onClick={() => setView(addMonths(view, 1))}>
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div ref={grid} className="grid grid-cols-7" onKeyDown={move}>
        {cells.map((iso) => {
          const inMonth = iso.slice(0, 7) === view.slice(0, 7);
          const end = iso === range.from || iso === range.to;
          const mid = range.from && range.to && iso > range.from && iso < range.to;
          return (
            <button
              key={iso}
              type="button"
              data-date={iso}
              aria-label={fmtLong(iso)}
              aria-pressed={end}
              tabIndex={iso === focus ? 0 : -1}
              disabled={off(iso)}
              onClick={() => onPick(iso)}
              className={`h-9 text-[12.5px] disabled:cursor-not-allowed disabled:text-line-strong ${
                end ? "rounded bg-brand font-bold text-white" : mid ? "bg-brand-soft text-ink" : `rounded hover:bg-canvas ${inMonth ? "text-ink" : "text-muted/60"}`
              } ${iso === today && !end ? "font-bold underline decoration-brand decoration-2 underline-offset-4" : ""}`}
            >
              {toUTC(iso).getUTCDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DatePicker({ value, onChange, today, label, min, max, placeholder = "Select date" }: {
  value: string;
  onChange: (iso: string) => void;
  today: string;
  label: string;
  min?: string;
  max?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => monthStart(value || today));
  const [focus, setFocus] = useState(value || today);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const toggle = () => {
    if (!open) {
      const anchor = value || (min && min > today ? min : today);
      setView(monthStart(anchor));
      setFocus(anchor);
    }
    setOpen(!open);
  };
  return (
    <>
      <button ref={trigger} type="button" className="input flex items-center justify-between gap-2 text-left" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <span className={value ? "" : "text-muted"}>{value ? fmtDate(value) : placeholder}</span>
        <CalendarDays size={15} className="shrink-0 text-muted" aria-hidden />
      </button>
      <Popover anchor={trigger} open={open} onClose={close}>
        <Calendar
          view={view} setView={setView} focus={focus} setFocus={setFocus} today={today} min={min} max={max}
          range={{ from: value }}
          onPick={(iso) => {
            onChange(iso);
            close();
            trigger.current?.focus();
          }}
        />
      </Popover>
    </>
  );
}

export type DateFilter = { preset: Preset | "Custom"; range: Range | null };

export const dateFilter = (preset: Preset, today: string): DateFilter => ({ preset, range: presetRange(preset, today) });

export function DateRangeFilter({ value, onChange, today, label = "Date range", presets = PRESETS }: {
  value: DateFilter;
  onChange: (next: DateFilter) => void;
  today: string;
  label?: string;
  presets?: readonly Preset[];
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => monthStart(value.range?.from ?? today));
  const [focus, setFocus] = useState(value.range?.from ?? today);
  const [start, setStart] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setStart(null);
  }, []);

  const text = value.preset === "Custom" && value.range
    ? value.range.from === value.range.to ? fmtDate(value.range.from) : `${fmtDay(value.range.from)} – ${fmtDate(value.range.to)}`
    : value.preset;

  const pick = (iso: string) => {
    if (!start) return setStart(iso);
    const [from, to] = iso < start ? [iso, start] : [start, iso];
    onChange({ preset: "Custom", range: { from, to } });
    close();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="input !w-auto flex max-w-full items-center gap-2"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${text}`}
        onClick={() => {
          if (!open) {
            setView(monthStart(value.range?.from ?? today));
            setFocus(value.range?.from ?? today);
          }
          if (open) close();
          else setOpen(true);
        }}
      >
        <CalendarDays size={15} className="shrink-0 text-muted" aria-hidden />
        <span className="truncate"><span className="text-muted">{label}:</span> {text}</span>
      </button>
      <Popover anchor={trigger} open={open} onClose={close}>
        <div className="flex flex-col sm:flex-row">
          <div className="grid grid-cols-2 gap-0.5 border-b border-line p-2 sm:block sm:w-40 sm:border-b-0 sm:border-r">
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                className={`block w-full rounded px-2.5 py-1.5 text-left text-[12.5px] ${value.preset === p ? "bg-brand-soft font-bold text-brand-strong" : "hover:bg-canvas"}`}
                onClick={() => {
                  onChange(dateFilter(p, today));
                  close();
                }}
              >
                {p}
              </button>
            ))}
          </div>
          <div>
            <Calendar
              view={view} setView={setView} focus={focus} setFocus={setFocus} today={today} onPick={pick}
              range={start ? { from: start } : { from: value.range?.from, to: value.range?.to }}
            />
            <p className="px-3 pb-3 text-[11.5px] text-muted">{start ? `From ${fmtDate(start)}. Pick the end date.` : "Pick two dates for a custom range."}</p>
          </div>
        </div>
      </Popover>
    </>
  );
}
