"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ApplicationDetailContent } from "@/components/talent/application-detail-drawer";
import { PageHeaderActions, PageTitle } from "@/components/shared/page-parts";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "@/components/ui/icons";

export default function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();

  const headerActions = (
    <Button variant="ghost" size="sm" asChild>
      <Link href="/home/applications">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Applications
      </Link>
    </Button>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeaderActions>{headerActions}</PageHeaderActions>
      <PageTitle
        title="Application"
        actions={<div className="lg:hidden">{headerActions}</div>}
      />
      <ApplicationDetailContent applicationId={id} />
    </div>
  );
}
