"use client";

import { Maximize2, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

const SIZE = { desktop: { width: 2040, height: 1275 }, phone: { width: 780, height: 1600 } };

/** A product screenshot in a plain window frame. Click to view it full size. */
export function Shot({ name, alt, kind = "desktop", priority }: { name: string; alt: string; kind?: "desktop" | "phone"; priority?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const phone = kind === "phone";
  const src = `/screens/${name}.webp`;

  return (
    <>
      <button
        type="button"
        aria-label={`Enlarge: ${alt}`}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
        className={`group relative block w-full overflow-hidden border border-line-strong bg-white shadow-[0_24px_48px_-28px_rgba(20,40,28,0.35)] ${phone ? "rounded-[22px] p-1.5" : "rounded-lg"}`}
      >
        {!phone && (
          <span aria-hidden className="flex h-6 items-center gap-1.5 border-b border-line bg-canvas px-2.5">
            {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 rounded-full bg-line-strong" />)}
          </span>
        )}
        <Image
          src={src}
          alt={alt}
          {...SIZE[kind]}
          quality={90}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          sizes={phone ? "(min-width: 640px) 260px, 70vw" : "(min-width: 1200px) 1100px, 100vw"}
          className={`h-auto w-full ${phone ? "rounded-[16px]" : ""}`}
        />
        <span aria-hidden className="absolute bottom-3 right-3 rounded bg-ink/80 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Maximize2 size={14} />
        </span>
      </button>

      <dialog
        ref={dialog}
        aria-label={alt}
        onClose={() => setOpen(false)}
        onClick={() => dialog.current?.close()}
        className={`m-auto max-h-[94dvh] max-w-[96vw] overflow-auto rounded-lg bg-white p-0 backdrop:bg-ink/75 ${phone ? "w-[390px]" : "w-[1360px]"}`}
      >
        <button type="button" aria-label="Close" className="btn sticky left-full top-2 z-10 -mb-11 mr-2 !w-10 !px-0">
          <X size={16} />
        </button>
        {open && <Image src={src} alt={alt} {...SIZE[kind]} quality={90} sizes="96vw" className={`h-auto ${phone ? "w-full" : "w-full min-w-[760px]"}`} />}
      </dialog>
    </>
  );
}
