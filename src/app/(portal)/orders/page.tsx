import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { OrdersData } from "@/server/orders";

export const metadata: Metadata = { title: "Orders & delivery" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OrdersData />
    </Suspense>
  );
}
