import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { PayableData } from "@/server/finance";

export const metadata: Metadata = { title: "Supplier invoice" };

export default function Page({ params }: PageProps<"/payables/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PayableData params={params} />
    </Suspense>
  );
}
