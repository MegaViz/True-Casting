/** Display helpers for listings (feed cards, detail page, company views). */
import type { CatalogLookups } from '@/api/account';
import type { Deliverable, DeliverableKind, Gender, Listing, ListingRole } from '@/api/types';
import i18n from '@/i18n';
import { compactCount, rupeeRange, rupeeRangeFull, rupees, rupeesCompact } from '@/lib/format';

const t = (key: string, options: Record<string, unknown> = {}) => i18n.t(key, options);

const DELIVERABLE: Record<DeliverableKind, [string, string]> = {
  IG_REEL: ['Reel', 'Reels'],
  IG_STORY: ['Story', 'Stories'],
  IG_POST: ['Post', 'Posts'],
  YT_VIDEO: ['YouTube video', 'YouTube videos'],
  YT_SHORT: ['Short', 'Shorts'],
  FB_POST: ['Facebook post', 'Facebook posts'],
  FB_REEL: ['Facebook reel', 'Facebook reels'],
  USAGE_ADDON: ['Usage add-on', 'Usage add-ons'],
  LIVE: ['Live', 'Lives'],
  EVENT: ['Event', 'Events'],
  OTHER: ['Deliverable', 'Deliverables'],
};

export const DELIVERABLE_KINDS = Object.keys(DELIVERABLE) as DeliverableKind[];

export function deliverableLabel(kind: DeliverableKind, count = 1) {
  const [one, many] = DELIVERABLE[kind];
  return t(count === 1 ? one : many);
}

/** "1 Reel + 2 Stories". */
export function deliverablesSummary(deliverables: Deliverable[]): string {
  return deliverables.map((d) => `${d.count} ${deliverableLabel(d.kind, d.count)}`).join(' + ');
}

export function genderLabel(gender: Gender | null | undefined): string {
  if (gender === 'MALE') return t('Male');
  if (gender === 'FEMALE') return t('Female');
  if (gender === 'OTHER') return t('Other');
  return t('Any gender');
}

export const GENDERS: { value: Gender; label: string }[] = [
  { value: 'FEMALE', label: 'Female' },
  { value: 'MALE', label: 'Male' },
  { value: 'OTHER', label: 'Other' },
];

export function ageRange(min: number | null | undefined, max: number | null | undefined) {
  if (min && max) return `${min}–${max}`;
  if (min) return `${min}+`;
  if (max) return t('up to {{age}}', { age: max });
  return '';
}

export function cityNames(listing: Pick<Listing, 'cityIds' | 'isRemote'>, lookups: CatalogLookups) {
  const names = listing.cityIds.map((id) => lookups.city(id)).filter(Boolean);
  if (listing.isRemote) names.push(t('Remote'));
  return names.join(', ');
}

export function rolePay(role: ListingRole | undefined): string | null {
  if (!role?.payPaise) return null;
  return role.payUnit === 'DAY'
    ? t('{{amount}} / day', { amount: rupeesCompact(role.payPaise) })
    : rupeesCompact(role.payPaise);
}

/** Money label + value for cards. */
export function moneyOf(listing: Listing): { label: string; value: string; full: string } {
  if (listing.type === 'CASTING') {
    const role = listing.roles.find((r) => r.payPaise) ?? listing.roles[0];
    const pay = rolePay(role);
    return {
      label: t('Compensation'),
      value: pay ?? t('To be discussed'),
      full: role?.payPaise
        ? role.payUnit === 'DAY'
          ? t('{{amount}} / day', { amount: rupees(role.payPaise) })
          : rupees(role.payPaise)
        : t('To be discussed'),
    };
  }
  const c = listing.compensation;
  switch (c.type) {
    case 'BARTER':
      return {
        label: t('Value'),
        value: rupeesCompact(c.barterValuePaise),
        full: c.barterValuePaise ? rupees(c.barterValuePaise) : (c.barterDetails ?? t('Barter')),
      };
    case 'AFFILIATE':
      return { label: t('Pay'), value: t('Affiliate'), full: c.affiliateTerms ?? t('Affiliate') };
    case 'REIMBURSEMENT':
      return {
        label: t('Reimbursed up to'),
        value: rupeesCompact(c.reimbursementCapPaise),
        full: rupees(c.reimbursementCapPaise),
      };
    case 'UNPAID':
      return { label: t('Pay'), value: t('Unpaid'), full: t('Unpaid') };
    default:
      return {
        label: t('Budget'),
        value: rupeeRange(c.budgetMinPaise, c.budgetMaxPaise),
        full: rupeeRangeFull(c.budgetMinPaise, c.budgetMaxPaise),
      };
  }
}

export function payTypeLabel(listing: Listing): string {
  const map: Record<string, string> = {
    PAID: 'Paid',
    BARTER: 'Barter',
    AFFILIATE: 'Affiliate',
    REIMBURSEMENT: 'Reimbursement',
    UNPAID: 'Unpaid',
  };
  const type = listing.compensation.type;
  return type ? t(map[type] ?? type) : t('Paid');
}

/** Chips under a feed card title. */
export function cardChips(listing: Listing, lookups: CatalogLookups): string[] {
  const chips: string[] = [];
  if (listing.type === 'COLLAB') {
    if (listing.compensation.type === 'BARTER') chips.push(t('Barter'));
    if (listing.deliverables.length) chips.push(deliverablesSummary(listing.deliverables));
    if (listing.requirements.followerMin)
      chips.push(
        t('{{count}}+ followers', { count: compactCount(listing.requirements.followerMin) })
      );
  } else {
    const role = listing.roles[0];
    if (role) {
      const who = [genderLabel(role.gender), ageRange(role.ageMin, role.ageMax)]
        .filter(Boolean)
        .join(' · ');
      chips.push(who);
    }
    const lang = listing.languageCodes[0];
    if (lang) chips.push(lookups.language(lang));
    if (listing.shoot.start && listing.shoot.end && listing.shoot.start === listing.shoot.end)
      chips.push(t('1 day'));
  }
  const city = cityNames(listing, lookups).split(', ')[0];
  if (city) chips.push(city);
  return chips.filter(Boolean).slice(0, 4);
}

export function companyBadge(listing: Listing): string {
  if (!listing.company.verified) return '';
  return listing.type === 'COLLAB' ? t('Verified brand') : t('Verified producer');
}

/** Small tag on cards: Featured, Casting call, or the first category. */
export function cardTag(listing: Listing, lookups: CatalogLookups): string {
  if (listing.featured.isFeatured) return t('Featured');
  if (listing.type === 'CASTING') return t('Casting call');
  const niche = listing.requirements.nicheCodes[0];
  if (niche) return lookups.niche(niche);
  const category = listing.categoryCodes[0];
  return category ? lookups.category(category) : t('Brand collab');
}
