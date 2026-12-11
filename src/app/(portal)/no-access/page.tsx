import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { ROLES } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "No access" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NoAccess />
    </Suspense>
  );
}

async function NoAccess() {
  const user = await requireUser();
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-[18px] font-extrabold">Not part of your access</h1>
      <p className="mt-2 text-[13.5px] text-muted">
        The {ROLES[user.role].label} role does not include this area. Ask an administrator if you need it.
      </p>
      <Link href="/dashboard" className="btn btn-primary mt-4">Back to control tower</Link>
    </div>
  );
}
