import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { LucideIcon } from '@/components/icons';
import { Wordmark } from '@/components/brand/Logo';
import { AppText, FadeInView, Footer, Screen, ScrollBody } from '@/components/ui';
import { colors, fonts, gradients, radius } from '@/theme';

/** Full-screen notice: force update, maintenance, deletion scheduled, unsupported account. */
export function SystemMessage({
  icon: Icon,
  title,
  body,
  children,
  footer,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Screen>
      <ScrollBody contentContainerStyle={styles.body}>
        <Wordmark size={21} />
        <FadeInView distance={14} style={styles.cardWrap}>
          <LinearGradient
            colors={gradients.velvetCrimson}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.card}>
            <View style={styles.ring} />
            <View style={styles.icon}>
              <Icon size={22} color="#FFF" strokeWidth={2} />
            </View>
            <AppText style={styles.title}>{title}</AppText>
            <AppText style={styles.text}>{body}</AppText>
            {children}
          </LinearGradient>
        </FadeInView>
      </ScrollBody>
      {footer ? <Footer>{footer}</Footer> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, alignItems: 'center', paddingTop: 36 },
  cardWrap: { marginTop: 28, alignSelf: 'stretch', borderRadius: radius.xl },
  card: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  ring: {
    position: 'absolute',
    right: -40,
    top: -48,
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 20,
    borderColor: 'rgba(215,38,61,0.16)',
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.primary,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#F7F3EF',
    fontFamily: fonts.displayBold,
    fontSize: 23,
    lineHeight: 28,
    marginTop: 16,
    letterSpacing: -0.4,
  },
  text: { color: colors.textOnDarkMuted, fontSize: 14.5, lineHeight: 21, marginTop: 8 },
});
