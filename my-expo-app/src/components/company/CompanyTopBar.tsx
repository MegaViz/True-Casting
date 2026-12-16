import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useMe, useUnreadCount } from '@/api/account';
import { useWallet } from '@/api/company';
import { Wordmark } from '@/components/brand/Logo';
import { Bell, Search, WalletMinimal } from '@/components/icons';
import { AppText, IconButton, PulseDot, ScalePressable } from '@/components/ui';
import { colors, fonts } from '@/theme';

/** Company header: wordmark, credits pill (opens the wallet), optional search, and notification bell. */
export function CompanyTopBar({ search }: { search?: boolean }) {
  const { t } = useTranslation();
  const wallet = useWallet();
  const owner = useMe().data?.companyRole !== 'MEMBER';
  const unread = useUnreadCount();
  return (
    <View style={styles.top}>
      <Wordmark size={19} />
      <View style={styles.right}>
        {owner ? (
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel={t('Credits wallet')}
            onPress={() => router.push('/company/wallet')}
            scaleTo={0.94}
            style={styles.pill}>
            <WalletMinimal size={15} color={colors.primary} />
            <AppText style={styles.pillText}>
              {wallet.data?.balance ?? '—'}{' '}
              <AppText
                style={{ fontSize: 11, color: colors.textSecondary, fontFamily: fonts.medium }}>
                {t('credits')}
              </AppText>
            </AppText>
          </ScalePressable>
        ) : null}
        {search ? (
          <IconButton
            label={t('Search talent')}
            onPress={() => router.navigate('/company/talent')}
            style={styles.iconBtn}>
            <Search size={19} color={colors.text} strokeWidth={1.9} />
          </IconButton>
        ) : null}
        <IconButton
          label={t('Notifications')}
          onPress={() => router.push('/notifications')}
          style={styles.iconBtn}>
          <Bell size={20} color={colors.text} strokeWidth={1.9} />
          {unread.data?.notifications ? (
            <View style={styles.dotWrap}>
              <PulseDot size={8} color={colors.primary} />
            </View>
          ) : null}
        </IconButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: '#F5CBD4',
    flexShrink: 1,
  },
  pillText: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.primary },
  iconBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dotWrap: {
    position: 'absolute',
    top: 7,
    right: 7,
  },
});
