import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { HrData } from "@/server/hr";

export const metadata: Metadata = { title: "People & HR" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HrData />
    </Suspense>
  );
}
