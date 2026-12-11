"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** A filter held in the URL, so links can open a page already filtered. */
export function useParam(name: string, fallback: string): [string, (value: string) => void] {
  const params = useSearchParams();
  const value = params.get(name) ?? fallback;
  const set = useCallback(
    (next: string) => {
      const url = new URL(window.location.href);
      if (next === fallback) url.searchParams.delete(name);
      else url.searchParams.set(name, next);
      window.history.replaceState(null, "", url);
    },
    [name, fallback],
  );
  return [value, set];
}
