import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { demoLogins } from "@/lib/auth/users";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  const demo = demoLogins();
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[1fr_minmax(0,34rem)]">
      <div className="relative hidden overflow-hidden border-r border-line bg-canvas lg:block">
        <p className="max-w-xl text-balance px-10 pt-10 text-[24px] font-extrabold leading-snug text-ink">
          Every customer order, tracked from the casting line to the lorry.
        </p>
        {/* the screenshot runs off the edge, like a window onto the tool */}
        <div className="absolute bottom-0 left-10 right-0 top-36 overflow-hidden rounded-tl-lg border-l border-t border-line-strong bg-white shadow-[0_0_48px_-24px_rgba(20,40,28,0.35)]">
          <Image src="/screens/dashboard.webp" alt="" width={2040} height={1275} quality={90} loading="eager" sizes="1500px" className="h-full w-full object-cover object-left-top" />
        </div>
      </div>
      <main className="flex flex-col px-5 py-6 sm:px-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="w-fit">
            <Image src="/brand/rajhans.png" alt="Rajhans home" width={389} height={39} loading="eager" className="h-auto w-[140px] sm:w-[160px]" />
          </Link>
          <Link href="/" className="btn btn-sm">
            <ArrowLeft size={14} aria-hidden /> Back to home
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-6">
          <h1 className="text-[24px] font-extrabold">Sign in</h1>
          <p className="mb-5 mt-1 text-[13.5px] text-muted">{demo ? "Pick your department, then sign in." : "Use the account issued for your department."}</p>
          <LoginForm demo={demo} />
        </div>
        <div className="flex items-center justify-center gap-2 text-[12px] text-muted">
          Powered by <Image src="/brand/scalepods-dark.png" alt="ScalePods" width={458} height={76} className="h-auto w-[92px]" />
        </div>
      </main>
    </div>
  );
}
