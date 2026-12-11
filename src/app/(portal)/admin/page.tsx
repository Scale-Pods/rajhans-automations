import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { AdminData } from "@/server/admin";

export const metadata: Metadata = { title: "Administration" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminData />
    </Suspense>
  );
}
