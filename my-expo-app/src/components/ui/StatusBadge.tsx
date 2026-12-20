import { useTranslation } from 'react-i18next';

import type { StatusTone } from '@/theme';
import { Tag } from '@/components/ui/Controls';

/** Every PRD status (§5) with its label and tone. */
const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  // Application
  APPLIED: { label: 'Applied', tone: 'applied' },
  SHORTLISTED: { label: 'Shortlisted', tone: 'shortlisted' },
  SELECTED: { label: 'Selected', tone: 'selected' },
  DECLINED: { label: 'Declined', tone: 'declined' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'neutral' },
  // Listing
  DRAFT: { label: 'Draft', tone: 'neutral' },
  UNDER_REVIEW: { label: 'Under review', tone: 'pending' },
  LIVE: { label: 'Live', tone: 'selected' },
  CLOSED: { label: 'Closed', tone: 'neutral' },
  COMPLETED: { label: 'Completed', tone: 'applied' },
  REJECTED: { label: 'Rejected', tone: 'declined' },
  REMOVED: { label: 'Removed', tone: 'declined' },
  // Negotiation / KYC
  PENDING: { label: 'Pending', tone: 'pending' },
  ACCEPTED: { label: 'Accepted', tone: 'selected' },
  APPROVED: { label: 'Approved', tone: 'selected' },
  NOT_SUBMITTED: { label: 'Not submitted', tone: 'neutral' },
  VERIFIED: { label: 'Verified', tone: 'selected' },
  // Audition
  UPLOADING: { label: 'Uploading', tone: 'applied' },
  UPLOADED: { label: 'Uploaded', tone: 'applied' },
  FAILED: { label: 'Failed', tone: 'declined' },
  SUBMITTED: { label: 'Submitted', tone: 'shortlisted' },
  VIEWED: { label: 'Viewed by casting team', tone: 'selected' },
  // Report
  OPEN: { label: 'Open', tone: 'pending' },
  IN_REVIEW: { label: 'In review', tone: 'pending' },
  RESOLVED: { label: 'Resolved', tone: 'selected' },
};

export function statusLabel(status: string): string {
  return STATUS[status]?.label ?? status;
}

export function statusTone(status: string): StatusTone {
  return STATUS[status]?.tone ?? 'neutral';
}

export function StatusBadge({
  status,
  size = 'sm',
}: {
  status: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const { t } = useTranslation();
  return <Tag label={t(statusLabel(status))} tone={statusTone(status)} size={size} bordered />;
}
