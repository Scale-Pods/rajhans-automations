import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { DashboardData } from "@/server/dashboard";

export const metadata: Metadata = { title: "Control tower" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardData />
    </Suspense>
  );
}
