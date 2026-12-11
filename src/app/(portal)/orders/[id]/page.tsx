import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { OrderData } from "@/server/orders";

export const metadata: Metadata = { title: "Order" };

export default function Page({ params }: PageProps<"/orders/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OrderData params={params} />
    </Suspense>
  );
}
