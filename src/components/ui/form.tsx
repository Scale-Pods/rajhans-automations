"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import type { ActionResult } from "@/lib/actions";
import { useToast } from "./toast";

/** Runs a server action, shows the outcome, and reports whether it saved. */
export function useAction() {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  const run = (action: () => Promise<ActionResult>, onDone?: (result: Extract<ActionResult, { ok: true }>) => void) => {
    setError("");
    start(async () => {
      try {
        const result = await action();
        if (result.ok) {
          toast(result.message);
          onDone?.(result);
        } else {
          setError(result.error);
          toast(result.error, "error");
        }
      } catch {
        const message = "Could not reach the server. Check your connection and try again.";
        setError(message);
        toast(message, "error");
      }
    });
  };
  return { run, pending, error, clear: () => setError("") };
}

export function Field({ label, children, hint, span }: { label: string; children: ReactNode; hint?: string; span?: boolean }) {
  return (
    <div className={span ? "sm:col-span-2" : ""}>
      <span className="label" aria-hidden>{label}</span>
      {children}
      {hint && <p className="mt-1 text-[11.5px] text-muted">{hint}</p>}
    </div>
  );
}

export function Form({ onSubmit, children, submit, pending, error, onCancel }: {
  onSubmit: () => void;
  children: ReactNode;
  submit: string;
  pending: boolean;
  error: string;
  onCancel?: () => void;
}) {
  const handle = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={handle} noValidate>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">{children}</div>
      {error && <p role="alert" className="mt-3 rounded bg-bad-soft px-3 py-2 text-[12.5px] font-semibold text-bad">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : submit}</button>
      </div>
    </form>
  );
}

export function Input({ label, value, onChange, type = "text", placeholder, ...rest }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: "text" | "number" | "email" | "tel" | "password";
  placeholder?: string;
  maxLength?: number;
  autoComplete?: string;
}) {
  return (
    <input
      {...rest}
      aria-label={label}
      className="input"
      type={type === "number" ? "text" : type}
      inputMode={type === "number" ? "decimal" : undefined}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(type === "number" ? e.target.value.replace(/[^0-9.]/g, "") : e.target.value)}
    />
  );
}
