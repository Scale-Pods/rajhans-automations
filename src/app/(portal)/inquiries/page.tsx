import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { InquiriesData } from "@/server/inquiries";

export const metadata: Metadata = { title: "Sales inbox" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InquiriesData />
    </Suspense>
  );
}
