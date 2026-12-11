import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { CustomerData } from "@/server/customers";

export const metadata: Metadata = { title: "Customer" };

export default function Page({ params }: PageProps<"/customers/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomerData params={params} />
    </Suspense>
  );
}
