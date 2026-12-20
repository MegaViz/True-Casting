import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LucideIcon } from '@/components/icons';
import { Wordmark } from '@/components/brand/Logo';
import { SignOutSheet } from '@/components/system/SignOutSheet';
import {
  AnimatedProgressBar,
  AppText,
  Button,
  Footer,
  Header,
  Screen,
  ScrollBody,
} from '@/components/ui';
import { colors, fonts } from '@/theme';
import { HeroCard } from '@/components/onboarding/HeroCard';

interface Props {
  stepIndex: number; // 0-based position in the current flow
  stepCount: number;
  number: string; // fixed id shown in the hero, "01".."07"
  icon: LucideIcon;
  title: string;
  subtitle: string;
  children: ReactNode;
  ctaLabel?: string;
  ctaDisabled?: boolean;
  ctaLoading?: boolean;
  onContinue: () => void;
  showLogo?: boolean;
  allowSignOut?: boolean;
  onBack?: () => void;
  /** Optional secondary action under the CTA (for example "Skip for now"). */
  secondary?: { label: string; onPress: () => void };
}

/** Shared frame for every "Build your profile" step: animated progress, dark hero card, body and CTA. */
export function OnboardingLayout({
  stepIndex,
  stepCount,
  number,
  icon,
  title,
  subtitle,
  children,
  ctaLabel,
  ctaDisabled,
  ctaLoading,
  onContinue,
  showLogo,
  allowSignOut,
  onBack,
  secondary,
}: Props) {
  const { t } = useTranslation();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const progress = (stepIndex + 1) / stepCount;
  return (
    <Screen>
      <View style={styles.top}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {showLogo ? (
            <View style={{ paddingLeft: 16, height: 50, justifyContent: 'center' }}>
              <Wordmark size={19} />
            </View>
          ) : (
            <Header back onBack={onBack} />
          )}
        </View>
        {allowSignOut ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setConfirmSignOut(true)}
            hitSlop={8}
            style={{ marginRight: 10 }}>
            <AppText style={styles.signOut}>{t('Sign out')}</AppText>
          </Pressable>
        ) : null}
        <View style={styles.stepPill}>
          <AppText style={styles.stepText}>
            {t('STEP {{n}} OF {{count}}', { n: stepIndex + 1, count: stepCount })}
          </AppText>
        </View>
      </View>
      <View
        style={{ paddingHorizontal: 16, marginTop: 6 }}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: stepCount, now: stepIndex + 1 }}>
        <AnimatedProgressBar progress={progress} height={4} />
      </View>
      <ScrollBody contentContainerStyle={{ paddingTop: 12, paddingBottom: 20 }}>
        <HeroCard
          icon={icon}
          eyebrow={t('Build your profile')}
          title={title}
          subtitle={subtitle}
          number={number}
        />
        <View style={{ marginTop: 14 }}>{children}</View>
      </ScrollBody>
      <Footer>
        <Button
          label={ctaLabel ?? t('Continue')}
          arrow
          disabled={ctaDisabled}
          loading={ctaLoading}
          onPress={onContinue}
        />
        {secondary ? (
          <Pressable
            accessibilityRole="button"
            onPress={secondary.onPress}
            hitSlop={8}
            style={{ alignSelf: 'center', paddingVertical: 4 }}>
            <AppText
              style={{ color: colors.textSecondary, fontFamily: fonts.semibold, fontSize: 13.5 }}>
              {secondary.label}
            </AppText>
          </Pressable>
        ) : null}
      </Footer>
      <SignOutSheet visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 16 },
  signOut: {
    fontFamily: fonts.semibold,
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  stepPill: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stepText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: colors.textSecondary,
  },
});
