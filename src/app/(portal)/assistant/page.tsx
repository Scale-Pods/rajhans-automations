import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { AssistantData } from "@/server/system";

export const metadata: Metadata = { title: "AI assistant" };

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AssistantData />
    </Suspense>
  );
}
