import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { EmployeeData } from "@/server/hr";

export const metadata: Metadata = { title: "Employee" };

export default function Page({ params }: PageProps<"/hr/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EmployeeData params={params} />
    </Suspense>
  );
}
