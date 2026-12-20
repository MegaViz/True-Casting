"use client";

import { useParams } from "next/navigation";
import { SupportThreadView } from "@/components/common/support/support-views";

export default function SupportThreadPage() {
  const { id } = useParams<{ id: string }>();
  return <SupportThreadView id={id} base="/company" />;
}
