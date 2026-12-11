"use client";

import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Popover } from "./popover";

export type Option = { value: string; label: string; hint?: string };

export const toOptions = (values: readonly string[]): Option[] => values.map((v) => ({ value: v, label: v }));

export function Select({ value, onChange, options, placeholder = "Select", label, className = "", disabled, prefix }: {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  /** Accessible name. */
  label: string;
  className?: string;
  disabled?: boolean;
  /** Short text shown before the value, for toolbar filters. */
  prefix?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const searchable = options.length > 8;
  const shown = query ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(query.toLowerCase())) : options;
  const selected = options.find((o) => o.value === value);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, []);

  const show = () => {
    if (disabled) return;
    setCursor(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };

  const choose = (option: Option | undefined) => {
    if (!option) return;
    onChange(option.value);
    close();
    trigger.current?.focus();
  };

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, cursor]);

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "ArrowDown") setCursor((c) => Math.min(shown.length - 1, c + 1));
    else if (e.key === "ArrowUp") setCursor((c) => Math.max(0, c - 1));
    else if (e.key === "Home") setCursor(0);
    else if (e.key === "End") setCursor(shown.length - 1);
    else if (e.key === "Enter") choose(shown[cursor]);
    else if (e.key === "Tab") return close();
    else return;
    e.preventDefault();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={label}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKey}
        className={`input flex items-center justify-between gap-2 text-left disabled:opacity-60 ${className}`}
      >
        <span className={`truncate ${selected ? "" : "text-muted"}`}>
          {prefix && <span className="mr-1 text-muted">{prefix}:</span>}
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown size={15} className="shrink-0 text-muted" aria-hidden />
      </button>
      <Popover anchor={trigger} open={open} onClose={close} matchWidth>
        {searchable && (
          <div className="sticky top-0 border-b border-line bg-white p-2">
            <input
              autoFocus
              className="input"
              placeholder="Type to search"
              aria-label={`Search ${label}`}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCursor(0);
              }}
              onKeyDown={onKey}
            />
          </div>
        )}
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="py-1">
          {shown.map((option, index) => (
            <li
              key={option.value}
              data-index={index}
              role="option"
              aria-selected={option.value === value}
              onPointerEnter={() => setCursor(index)}
              onClick={() => choose(option)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-[13px] ${index === cursor ? "bg-brand-soft" : ""}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-ink">{option.label}</span>
                {option.hint && <span className="block truncate text-[11.5px] text-muted">{option.hint}</span>}
              </span>
              {option.value === value && <Check size={14} className="shrink-0 text-brand" aria-hidden />}
            </li>
          ))}
          {!shown.length && <li className="px-3 py-3 text-[13px] text-muted">No matches</li>}
        </ul>
      </Popover>
    </>
  );
}
