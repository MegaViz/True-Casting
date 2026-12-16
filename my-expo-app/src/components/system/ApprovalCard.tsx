import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ArrowRight, Clock, ShieldAlert, ShieldCheck } from '@/components/icons';
import { AppText, FadeInView, ScalePressable } from '@/components/ui';
import { colors, fonts, gradients, radius } from '@/theme';

/** Talent KYC status or company verification status from the API. */
export type ApprovalStatus =
  'NOT_SUBMITTED' | 'PENDING' | 'UNDER_REVIEW' | 'REJECTED' | 'APPROVED' | 'VERIFIED';

/**
 * Accounts are approved by an admin after a document review. Until then the
 * member can browse, but talent cannot apply and companies cannot publish or
 * unlock chats; this card says so and links to the upload screen.
 */
export function ApprovalCard({
  kind,
  status,
  reason,
}: {
  kind: 'talent' | 'company';
  status: ApprovalStatus | undefined;
  reason?: string | null;
}) {
  const { t } = useTranslation();
  if (!status || status === 'APPROVED' || status === 'VERIFIED') return null;

  const pending = status === 'PENDING' || status === 'UNDER_REVIEW';
  const rejected = status === 'REJECTED';
  const href =
    kind === 'talent' ? '/onboarding/talent/kyc?edit=1' : '/onboarding/company/verification';
  const unlocks =
    kind === 'talent'
      ? t('You can browse opportunities now and apply once you are approved.')
      : t(
          'You can explore talent and draft listings now. Publishing and chats unlock once you are approved.'
        );

  const title = pending
    ? t('Your profile is under verification')
    : rejected
      ? t('Documents not approved')
      : kind === 'talent'
        ? t('Upload your ID to get approved')
        : t('Upload business proof to get approved');
  const body = pending
    ? // Same wording as the web ApprovalNotice (components/shared/approval-notice.tsx).
      `${t('Our team is reviewing your documents and will contact you within 24 hours.')} ${
        kind === 'talent'
          ? unlocks
          : t(
              'You can explore talent and draft campaigns now — publishing and chats unlock once approved.'
            )
      }`
    : rejected
      ? (reason ?? t('Please upload a clearer document.'))
      : unlocks;
  const Icon = pending ? Clock : rejected ? ShieldAlert : ShieldCheck;
  const iconBg = pending ? colors.spotlightSoft : colors.primarySoft;
  const iconColor = pending ? colors.spotlightInk : colors.primary;

  return (
    <FadeInView distance={8}>
      <ScalePressable
        accessibilityRole={pending ? 'text' : 'button'}
        accessibilityLiveRegion="polite"
        disabled={pending}
        onPress={() => router.push(href)}
        scaleTo={pending ? 1 : 0.985}
        style={styles.wrap}>
        <LinearGradient
          colors={gradients.velvetCrimson}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.card}>
          <View style={styles.ring} />
          <View style={[styles.icon, { backgroundColor: iconBg }]}>
            <Icon size={18} color={iconColor} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText style={styles.title}>{title}</AppText>
            <AppText style={styles.body}>{body}</AppText>
            {pending ? null : (
              <View style={styles.ctaRow}>
                <AppText style={styles.cta}>
                  {rejected ? t('Upload again') : t('Upload now')}
                </AppText>
                <ArrowRight size={14} color={colors.spotlight} strokeWidth={2.2} />
              </View>
            )}
          </View>
        </LinearGradient>
      </ScalePressable>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.xl,
  },
  card: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: 15,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  ring: {
    position: 'absolute',
    right: -36,
    top: -42,
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 16,
    borderColor: 'rgba(242,169,59,0.08)',
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: '#FFF', fontSize: 14.5, fontFamily: fonts.semibold },
  body: { color: colors.textOnDarkMuted, fontSize: 12.5, lineHeight: 18, marginTop: 3 },
  ctaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9 },
  cta: { color: colors.spotlight, fontSize: 13.5, fontFamily: fonts.semibold },
});
