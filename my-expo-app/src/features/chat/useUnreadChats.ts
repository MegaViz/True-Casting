import { useThreads } from '@/api/chat';

/** Unread message total across the first page of threads (tab badge). */
export function useUnreadChats() {
  const threads = useThreads();
  return threads.items.reduce((sum, thread) => sum + (thread.unread > 0 ? 1 : 0), 0);
}
