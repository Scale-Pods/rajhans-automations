import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { MaterialsData } from "@/server/materials";

export const metadata: Metadata = { title: "Material & procurement" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MaterialsData />
    </Suspense>
  );
}
