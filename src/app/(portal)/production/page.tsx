import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { ProductionData } from "@/server/production";

export const metadata: Metadata = { title: "Production planning" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProductionData />
    </Suspense>
  );
}
