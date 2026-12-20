import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { useMe } from '@/api/account';
import { useCompanyTeam, useTeamChanges } from '@/api/company';
import { errorMessage, isApiError } from '@/api/errors';
import {
  AppText,
  Button,
  Card,
  Header,
  InlineError,
  LoadingState,
  Screen,
  ScrollBody,
  TextField,
} from '@/components/ui';
import { longDate } from '@/lib/format';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { email as emailRule, personName } from '@truecasting/validation';

export default function CompanyTeam() {
  const { t } = useTranslation();
  const owner = useMe().data?.companyRole === 'OWNER';
  const team = useCompanyTeam();
  const { invite, remove, revoke } = useTeamChanges();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      name: { label: 'Name', required: true, rules: [personName('Name', 120)] },
      email: { label: 'Email', required: true, rules: [emailRule()] },
    },
    { name, email }
  );
  const data = team.data;
  const busy = invite.isPending || remove.isPending || revoke.isPending;

  return (
    <Screen>
      <Header back title={t('Team')} />
      <ScrollBody contentContainerStyle={{ gap: 12 }}>
        {team.isLoading ? <LoadingState /> : null}
        {team.error ? (
          <>
            <InlineError message={errorMessage(team.error)} />
            <Button label={t('Try again')} variant="outline" onPress={() => void team.refetch()} />
          </>
        ) : null}
        {data ? (
          <>
            <AppText>
              {t('{{used}} of {{total}} seats used', {
                used: data.seatsUsed,
                total: data.seatsAllowed,
              })}
            </AppText>
            {data.members.map((member) => (
              <Card key={member.memberId} style={{ gap: 6 }}>
                <AppText variant="title">{member.name || t('Company admin')}</AppText>
                <AppText variant="small">
                  {t(member.role === 'OWNER' ? 'Company admin' : 'Member')}
                  {member.status === 'SEAT_LOCKED' ? ` · ${t('Seat locked')}` : ''}
                </AppText>
                {member.lastActiveAt ? (
                  <AppText variant="small">
                    {t('Last active {{date}}', { date: longDate(member.lastActiveAt) })}
                  </AppText>
                ) : null}
                {owner && member.role === 'MEMBER' ? (
                  <Button
                    label={t('Remove teammate')}
                    variant="outline"
                    disabled={busy}
                    onPress={() =>
                      Alert.alert(t('Remove teammate?'), member.name, [
                        { text: t('Cancel'), style: 'cancel' },
                        {
                          text: t('Remove'),
                          style: 'destructive',
                          onPress: () => {
                            setError(null);
                            remove.mutate(member.memberId, {
                              onError: (e) => setError(errorMessage(e)),
                            });
                          },
                        },
                      ])
                    }
                  />
                ) : null}
              </Card>
            ))}
            {owner ? (
              <>
                {data.invites.map((row) => (
                  <Card key={row.id} style={{ gap: 6 }}>
                    <AppText variant="title">{row.name}</AppText>
                    <AppText variant="small">{row.email}</AppText>
                    <AppText variant="small">
                      {t('Expires {{date}}', { date: longDate(row.expiresAt) })}
                    </AppText>
                    <Button
                      label={t('Revoke invitation')}
                      variant="outline"
                      disabled={busy}
                      onPress={() =>
                        Alert.alert(t('Revoke invitation?'), row.name, [
                          { text: t('Cancel'), style: 'cancel' },
                          {
                            text: t('Revoke invitation'),
                            style: 'destructive',
                            onPress: () => {
                              setError(null);
                              revoke.mutate(row.id, { onError: (e) => setError(errorMessage(e)) });
                            },
                          },
                        ])
                      }
                    />
                  </Card>
                ))}
                {data.seatsUsed + data.invites.length < data.seatsAllowed ? (
                  <View style={{ gap: 10 }}>
                    <TextField
                      label={t('Name')}
                      required
                      {...form.field('name')}
                      value={name}
                      onChangeText={setName}
                      maxLength={120}
                    />
                    <TextField
                      label={t('Email')}
                      required
                      {...form.field('email')}
                      value={email}
                      onChangeText={setEmail}
                      maxLength={254}
                      keyboardType="email-address"
                      autoCapitalize="none"
                    />
                    <Button
                      label={t('Invite teammate')}
                      loading={invite.isPending}
                      disabled={busy}
                      onPress={() => {
                        setError(null);
                        if (!form.validate()) return;
                        invite.mutate(
                          { name: name.trim(), email: email.trim() },
                          {
                            onSuccess: () => {
                              setName('');
                              setEmail('');
                              form.reset();
                            },
                            onError: (e) => {
                              if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
                                setError(errorMessage(e));
                            },
                          }
                        );
                      }}
                    />
                  </View>
                ) : (
                  <AppText variant="small">
                    {t('All seats are in use or reserved by open invites.')}
                  </AppText>
                )}
              </>
            ) : null}
          </>
        ) : null}
        <InlineError message={error} />
      </ScrollBody>
    </Screen>
  );
}
