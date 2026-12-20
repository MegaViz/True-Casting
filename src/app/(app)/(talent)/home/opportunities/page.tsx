"use client";

import { Suspense } from "react";
import { OpportunityFeed } from "@/app/(app)/(talent)/home/opportunities/components/opportunity-feed";
import { FeedListSkeleton } from "@/components/common/skeletons";

export default function TalentOpportunitiesPage() {
  return (
    <Suspense fallback={<FeedListSkeleton count={6} />}>
      <OpportunityFeed />
    </Suspense>
  );
}
