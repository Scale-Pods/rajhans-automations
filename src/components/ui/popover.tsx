"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/** Floating panel anchored to a trigger. Escapes scroll containers and stays on screen. */
export function Popover({ anchor, open, onClose, children, width, matchWidth }: {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  matchWidth?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  // Hidden with opacity, not visibility: contents must be able to take focus before the panel is placed.
  const [style, setStyle] = useState<React.CSSProperties>({ top: 0, left: 0, opacity: 0 });

  useLayoutEffect(() => {
    const box = panel.current;
    if (!open || !box) return;

    const place = () => {
      const trigger = anchor.current?.getBoundingClientRect();
      if (!trigger) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const w = Math.min(width ?? (matchWidth ? Math.max(trigger.width, 200) : box.offsetWidth), vw - 16);
      const h = box.scrollHeight;
      const below = vh - trigger.bottom - 12;
      const above = trigger.top - 12;
      const up = h > below && above > below;
      const room = Math.max(up ? above : below, 160);
      const left = Math.min(Math.max(8, trigger.left), vw - w - 8);
      const top = up ? Math.max(8, trigger.top - Math.min(h, room) - 4) : trigger.bottom + 4;
      setStyle({ top, left, width: w, maxHeight: room, opacity: 1 });
    };
    place();

    // Re-position when the contents change size, e.g. a filtered option list.
    const observer = new ResizeObserver(place);
    for (const child of box.children) observer.observe(child);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchor, width, matchWidth]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        anchor.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key, true);
    };
  }, [open, onClose, anchor]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={panel}
      data-popover=""
      style={style}
      className="fixed z-[70] overflow-auto rounded-md border border-line-strong bg-white shadow-[0_12px_32px_-12px_rgba(20,30,24,0.25)]"
    >
      {children}
    </div>,
    // Inside a modal the panel must live in the dialog, or it would sit behind it.
    anchor.current?.closest("dialog") ?? document.body,
  );
}
