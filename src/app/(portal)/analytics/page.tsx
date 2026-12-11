import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { AnalyticsData } from "@/server/analytics";

export const metadata: Metadata = { title: "Analytics" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AnalyticsData />
    </Suspense>
  );
}
