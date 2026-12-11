import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { CollectionsData } from "@/server/finance";

export const metadata: Metadata = { title: "Collections" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CollectionsData />
    </Suspense>
  );
}
