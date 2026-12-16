"use client";

import { Suspense } from "react";
import { FeedListSkeleton } from "@/components/shared/skeletons";
import { OpportunityFeed } from "@/components/talent/opportunity-feed";

export default function TalentOpportunitiesPage() {
  return (
    <Suspense fallback={<FeedListSkeleton count={6} />}>
      <OpportunityFeed />
    </Suspense>
  );
}
