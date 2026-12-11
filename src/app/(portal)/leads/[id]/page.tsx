import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { LeadData } from "@/server/leads";

export const metadata: Metadata = { title: "Lead" };

export default function Page({ params }: PageProps<"/leads/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LeadData params={params} />
    </Suspense>
  );
}
