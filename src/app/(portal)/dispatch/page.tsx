import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { DispatchData } from "@/server/dispatch";

export const metadata: Metadata = { title: "Dispatch readiness" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DispatchData />
    </Suspense>
  );
}
