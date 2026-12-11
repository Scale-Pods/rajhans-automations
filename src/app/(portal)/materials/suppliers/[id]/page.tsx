import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { SupplierData } from "@/server/materials";

export const metadata: Metadata = { title: "Supplier" };

export default function Page({ params }: PageProps<"/materials/suppliers/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SupplierData params={params} />
    </Suspense>
  );
}
