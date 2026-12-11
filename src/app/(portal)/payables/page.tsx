import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { PayablesData } from "@/server/finance";

export const metadata: Metadata = { title: "Supplier payments" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PayablesData />
    </Suspense>
  );
}
