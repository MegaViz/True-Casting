import { router, type Href } from 'expo-router';
import { useMemo } from 'react';

import { useCatalog } from '@/api/account';
import { useTalentMe } from '@/api/talent';
import type { Catalog } from '@/api/types';

/** Free-text casting skill behind the "Willing to travel" switch (no dedicated API field). */
export const TRAVEL_SKILL = 'Willing to travel';

export type TalentStepId = 'basic' | 'roles' | 'open-to' | 'creator' | 'casting' | 'rates' | 'kyc';

export function talentStepHref(step: TalentStepId, edit = false): Href {
  return { pathname: `/onboarding/talent/${step}`, params: edit ? { edit: '1' } : undefined };
}

/** Fixed hero numbers per step (Figma: 01 basic … 07 ID verification). */
const STEPS: { id: TalentStepId; number: string }[] = [
  { id: 'basic', number: '01' },
  { id: 'roles', number: '02' },
  { id: 'open-to', number: '03' },
  { id: 'creator', number: '04' },
  { id: 'casting', number: '05' },
  { id: 'rates', number: '06' },
  { id: 'kyc', number: '07' },
];

/** Creator / casting tracks of the chosen categories (same rule as the API). */
export function tracksFor(categoryCodes: string[], catalog: Catalog | undefined) {
  const tracks = { creator: false, casting: false };
  for (const code of categoryCodes) {
    const track = catalog?.categories.find((c) => c.code === code)?.track;
    if (track === 'CREATOR' || track === 'BOTH') tracks.creator = true;
    if (track === 'CASTING' || track === 'BOTH') tracks.casting = true;
  }
  return tracks;
}

export function stepsFor(tracks: { creator: boolean; casting: boolean }) {
  return STEPS.filter(
    (s) => (s.id !== 'creator' || tracks.creator) && (s.id !== 'casting' || tracks.casting)
  );
}

/** Position of a step in the member's flow and navigation to the next one. */
export function useTalentStep(id: TalentStepId, override?: string[]) {
  const catalog = useCatalog();
  const me = useTalentMe();
  const categories = override ?? me.data?.categoryCodes;
  const steps = useMemo(
    () => stepsFor(tracksFor(categories ?? [], catalog.data)),
    [catalog.data, categories]
  );
  const index = Math.max(
    0,
    steps.findIndex((s) => s.id === id)
  );
  const number = STEPS.find((s) => s.id === id)?.number ?? '01';

  const next = (categoryOverride?: string[]) => {
    const list = categoryOverride ? stepsFor(tracksFor(categoryOverride, catalog.data)) : steps;
    const position = list.findIndex((s) => s.id === id);
    const following = list[position + 1];
    if (following) router.push(talentStepHref(following.id));
    else router.replace('/home');
  };

  return { index, count: steps.length, number, next, profile: me, catalog };
}
