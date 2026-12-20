/** Root route loading fallback shown while server components suspend. */
import { LinearLoader } from "@/app/(app)/components/linear-loader";

export default function Loading() {
  return <LinearLoader message="Setting up your environment, please wait." />;
}
