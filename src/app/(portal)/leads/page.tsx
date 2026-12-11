import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { LeadsData } from "@/server/leads";

export const metadata: Metadata = { title: "Leads" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LeadsData />
    </Suspense>
  );
}
