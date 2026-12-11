import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { CustomersData } from "@/server/customers";

export const metadata: Metadata = { title: "Customers" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomersData />
    </Suspense>
  );
}
