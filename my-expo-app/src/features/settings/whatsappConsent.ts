/**
 * WhatsApp messages need a recorded opt-in. Turning on the first WhatsApp
 * preference records it before saving; turning off the last one withdraws it.
 */
import { api } from '@/api/client';
import type { NotificationPreference } from '@/api/types';

const whatsappOn = (items: NotificationPreference[]) =>
  items.some((p) => p.channel === 'WHATSAPP' && p.enabled);

const consent = (granted: boolean) =>
  api.post<unknown>('/me/consents', { kind: 'WHATSAPP_OPT_IN', version: '1', granted });

export async function saveWithWhatsappConsent<T>(
  before: NotificationPreference[],
  next: NotificationPreference[],
  save: (items: NotificationPreference[]) => Promise<T>
): Promise<T> {
  const wasOn = whatsappOn(before);
  const isOn = whatsappOn(next);
  if (isOn && !wasOn) await consent(true);
  if (wasOn && !isOn) await consent(false);
  return save(next);
}
