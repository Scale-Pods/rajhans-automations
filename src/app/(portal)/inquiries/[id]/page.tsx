import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/primitives";
import { InquiryData } from "@/server/inquiries";

export const metadata: Metadata = { title: "Inquiry" };

export default function Page({ params }: PageProps<"/inquiries/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InquiryData params={params} />
    </Suspense>
  );
}
