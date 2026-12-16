import { useTranslation } from 'react-i18next';

import { useUpdateMe } from '@/api/account';
import { setRequestLocale } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { type AppLanguage, saveLanguage } from '@/i18n';
import { toast } from '@/state/toast';

/** Switches the UI language immediately and saves it on the server (§R6). */
export function useLanguageSwitch() {
  const { i18n, t } = useTranslation();
  const update = useUpdateMe();
  return {
    current: i18n.language as AppLanguage,
    change: (language: AppLanguage) => {
      saveLanguage(language);
      setRequestLocale(language);
      void i18n.changeLanguage(language);
      // Server-rendered texts (catalog, notifications) follow the new locale.
      void queryClient.invalidateQueries({ queryKey: ['catalog'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      update.mutate(
        { locale: language },
        { onSuccess: () => toast.success(t('Language updated')) }
      );
    },
  };
}
