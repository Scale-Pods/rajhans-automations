import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { ReceivableData } from "@/server/finance";

export const metadata: Metadata = { title: "Invoice" };

export default function Page({ params }: PageProps<"/collections/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReceivableData params={params} />
    </Suspense>
  );
}
