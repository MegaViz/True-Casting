import { Redirect } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { disclosureVersion, googleSignIn, otp, useCatalog, useGoogleConfig } from '@/api/account';
import { errorMessage } from '@/api/errors';
import type { AccountType } from '@/api/types';
import { getDeviceId } from '@/auth/device';
import { ArrowRight, Briefcase, User } from '@/components/icons';
import {
  AppText,
  FadeInView,
  Header,
  InlineError,
  ScalePressable,
  Screen,
  ScrollBody,
} from '@/components/ui';
import { finishFirstFactor } from '@/features/auth/services/firstFactor';
import { useAuthFlow } from '@/features/auth/flow';
import { freshGoogleToken, googleClientId, requestGoogleToken } from '@/auth/google';
import { toE164Phone } from '@/lib/phone';
import { colors, fonts, radius } from '@/theme';

/**
 * Figma "Choose your role": shown after the code is entered for a new number.
 * Tapping a card creates the account with that role (PRD §4.1 / §4.3).
 */
export default function RoleChoice() {
  const { t } = useTranslation();
  const flow = useAuthFlow();
  const catalog = useCatalog();
  const googleConfig = useGoogleConfig();
  const [busy, setBusy] = useState<AccountType | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!(flow.pendingGoogle && flow.consented) && !(flow.pendingCode && flow.phone)) {
    return <Redirect href="/sign-up" />;
  }

  const choose = async (accountType: AccountType) => {
    setBusy(accountType);
    setError(null);
    try {
      const details = {
        deviceId: await getDeviceId(),
        accountType,
        consents: {
          termsVersion: String(disclosureVersion(catalog.data, 'TERMS')),
          privacyVersion: String(disclosureVersion(catalog.data, 'PRIVACY')),
        },
      };
      let payload;
      if (flow.pendingGoogle) {
        const clientId = googleClientId(googleConfig.data);
        const token =
          freshGoogleToken(flow.pendingGoogle) ??
          (clientId && (await requestGoogleToken(clientId)));
        if (!token) return;
        payload = await googleSignIn({ ...details, idToken: token });
      } else {
        payload = await otp.verify({
          ...details,
          phone: toE164Phone(flow.phone, flow.country),
          code: flow.pendingCode ?? '',
          intent: 'SIGNUP',
        });
      }
      // A known number or Google account may land here with two-factor on: that is a challenge, not a session.
      const outcome = await finishFirstFactor(payload);
      if (outcome === 'session') flow.reset();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const cards: {
    type: AccountType;
    title: string;
    body: string;
    note: string;
    icon: typeof User;
    tint: string;
    color: string;
  }[] = [
    {
      type: 'TALENT',
      title: t('Cast or influencer'),
      body: t('Creators, actors, models, dancers, anchors, voice artists and crew'),
      note: t('Free to join and apply'),
      icon: User,
      tint: colors.primarySoft,
      color: colors.primary,
    },
    {
      type: 'COMPANY',
      title: t('Company or casting agency'),
      body: t('Brands, agencies, production houses and casting directors'),
      note: t('Post, shortlist and connect'),
      icon: Briefcase,
      tint: colors.spotlightSoft,
      color: colors.spotlightInk,
    },
  ];

  return (
    <Screen>
      <Header back />
      <ScrollBody contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 10 }}>
        <FadeInView distance={10}>
          <AppText variant="eyebrow">{t('Choose your role')}</AppText>
          <AppText style={styles.title}>{t('How will you use True Casting?')}</AppText>
          <AppText style={styles.sub}>
            {t('Your role controls verification and the tools available in your workspace.')}
          </AppText>
        </FadeInView>
        <View style={{ gap: 16, marginTop: 28 }}>
          {cards.map((c, idx) => (
            <FadeInView key={c.type} delay={80 + idx * 70} distance={12}>
              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel={c.title}
                disabled={busy !== null}
                onPress={() => void choose(c.type)}
                scaleTo={0.98}
                style={[
                  styles.card,
                  busy === c.type && { opacity: 0.65, borderColor: colors.primary },
                ]}>
                <View style={[styles.icon, { backgroundColor: c.tint }]}>
                  <c.icon size={22} color={c.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText style={styles.cardTitle}>{c.title}</AppText>
                  <AppText style={styles.cardBody}>{c.body}</AppText>
                  <AppText style={[styles.cardNote, { color: c.color }]}>{c.note}</AppText>
                </View>
                <View style={styles.arrowPill}>
                  <ArrowRight size={17} color={colors.textSecondary} />
                </View>
              </ScalePressable>
            </FadeInView>
          ))}
        </View>
        <InlineError message={error} />
        <AppText align="center" style={styles.footer}>
          {t('Admin accounts are provisioned separately.')}
        </AppText>
      </ScrollBody>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.5,
    color: colors.ink,
    marginTop: 8,
  },
  sub: { color: colors.textSecondary, fontSize: 14.5, lineHeight: 21, marginTop: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: fonts.displaySemi, fontSize: 17.5, letterSpacing: -0.2 },
  cardBody: { fontSize: 13.5, lineHeight: 19, color: colors.textSecondary, marginTop: 4 },
  cardNote: { fontSize: 12.5, fontFamily: fonts.semibold, marginTop: 8 },
  arrowPill: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.beigeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { color: colors.textMuted, fontSize: 13, marginTop: 28 },
});
