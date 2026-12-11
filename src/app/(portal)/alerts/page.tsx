import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { AlertsData } from "@/server/system";

export const metadata: Metadata = { title: "Alerts" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AlertsData />
    </Suspense>
  );
}
