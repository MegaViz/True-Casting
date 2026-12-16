import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ChevronLeft } from '@/components/icons';
import { SignOutSheet } from '@/components/system/SignOutSheet';
import {
  AnimatedProgressBar,
  AppText,
  FadeInView,
  Footer,
  IconButton,
  Screen,
  ScrollBody,
} from '@/components/ui';
import { colors, fonts } from '@/theme';

/** Company sign-up frame: animated progress, eyebrow, title, subtitle, body, footer. */
export function CompanyStepFrame({
  step,
  count = 4,
  eyebrow,
  title,
  subtitle,
  allowSignOut,
  onBack,
  children,
  footer,
}: {
  step: number;
  count?: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  allowSignOut?: boolean;
  onBack?: () => void;
  children: ReactNode;
  footer: ReactNode;
}) {
  const { t } = useTranslation();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  return (
    <Screen>
      <View style={styles.top}>
        <View style={styles.topLeft}>
          {onBack ? (
            <IconButton label={t('Go back')} onPress={onBack}>
              <ChevronLeft size={22} color={colors.text} strokeWidth={2} />
            </IconButton>
          ) : null}
          <View style={styles.stepPill}>
            <AppText style={styles.step}>
              {t('STEP {{n}} OF {{count}}', { n: step, count })}
            </AppText>
          </View>
        </View>
        {allowSignOut ? (
          <Pressable accessibilityRole="button" onPress={() => setConfirmSignOut(true)} hitSlop={8}>
            <AppText style={styles.signOut}>{t('Sign out')}</AppText>
          </Pressable>
        ) : null}
      </View>
      <View
        style={{ paddingHorizontal: 16, marginTop: 8 }}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: count, now: step }}>
        <AnimatedProgressBar progress={step / count} height={4} />
      </View>
      <ScrollBody contentContainerStyle={{ paddingTop: 22, paddingBottom: 24 }}>
        <FadeInView distance={8}>
          <AppText variant="eyebrow">{eyebrow}</AppText>
          <AppText style={styles.title}>{title}</AppText>
          <AppText style={styles.sub}>{subtitle}</AppText>
        </FadeInView>
        <View style={{ marginTop: 22, gap: 16 }}>{children}</View>
      </ScrollBody>
      <Footer>{footer}</Footer>
      <SignOutSheet visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  stepPill: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  step: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.2, color: colors.textSecondary },
  signOut: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.textSecondary },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.4,
    color: colors.ink,
    marginTop: 8,
  },
  sub: { color: colors.textSecondary, fontSize: 14.5, lineHeight: 21, marginTop: 8 },
});
