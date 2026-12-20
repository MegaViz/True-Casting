import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ArrowRight, type LucideIcon } from '@/components/icons';
import { AppText, ScalePressable } from '@/components/ui';
import { colors, fonts } from '@/theme';

/** Settings row with tactile press feedback and inset hairline dividers. */
export function SettingsRow({
  icon: Icon,
  title,
  subtitle,
  right,
  onPress,
  first,
  danger,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  first?: boolean;
  danger?: boolean;
}) {
  const body = (
    <View style={styles.rowInner}>
      <View style={[styles.rowIcon, danger && styles.rowIconDanger]}>
        <Icon size={17} color={danger ? colors.primary : colors.ink} strokeWidth={1.8} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText
          style={{
            fontFamily: fonts.semibold,
            fontSize: 14.5,
            color: danger ? colors.primary : colors.ink,
          }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText
            style={{ color: colors.textMuted, fontSize: 12.5, lineHeight: 17, marginTop: 2 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ?? (onPress ? <ArrowRight size={16} color={colors.textMuted} /> : null)}
    </View>
  );

  const divider = !first ? <View style={styles.divider} /> : null;

  if (!onPress) {
    return (
      <View>
        {divider}
        <View style={styles.row}>{body}</View>
      </View>
    );
  }

  return (
    <View>
      {divider}
      <ScalePressable
        onPress={onPress}
        scaleTo={0.99}
        activeOpacity={0.78}
        accessibilityRole="button"
        style={styles.row}>
        {body}
      </ScalePressable>
    </View>
  );
}

export function SettingsGroup({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <View>
      <View style={styles.groupHead}>
        <AppText style={styles.groupTitle} numberOfLines={1}>
          {title}
        </AppText>
        {hint ? (
          <AppText
            style={{ flex: 1, textAlign: 'right', color: colors.textMuted, fontSize: 11.5 }}
            numberOfLines={1}>
            {hint}
          </AppText>
        ) : null}
      </View>
      <View style={styles.group}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 16,
    paddingVertical: 13.5,
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginLeft: 64,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.beigeSoft,
    borderWidth: 1,
    borderColor: 'rgba(22,18,28,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconDanger: {
    backgroundColor: colors.primarySoft,
    borderColor: '#F5CBD4',
  },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  groupTitle: {
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 1.1,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  group: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
});
