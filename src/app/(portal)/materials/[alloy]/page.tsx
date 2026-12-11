import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { AlloyData } from "@/server/materials";

export const metadata: Metadata = { title: "Alloy" };

export default function Page({ params }: PageProps<"/materials/[alloy]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AlloyData params={params} />
    </Suspense>
  );
}
