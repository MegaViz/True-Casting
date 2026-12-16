"use client";

import { useParams } from "next/navigation";
import { ChatWorkspace } from "@/components/company/chat/chat-workspace";

export default function ThreadPage() {
  const { threadId } = useParams<{ threadId: string }>();
  return <ChatWorkspace threadId={threadId} base="/home/chat" />;
}
