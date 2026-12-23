import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Button, ErrorLine, Field, Screen, T, errorText } from '@/components/ui';
import { space } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useAuth, type School } from '@/lib/auth';

/** Step 1: which school. The code is the school's web address name (its slug). */
export default function SchoolScreen() {
  const { t } = useI18n();
  const { chooseSchool } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const slug = code.trim().toLowerCase();
    if (!slug) return;
    setBusy(true);
    setError(null);
    try {
      const school = await api<School>('/public/organizations/by-slug', {
        auth: false,
        query: { slug },
      });
      await chooseSchool({ slug: school.slug, name: school.name });
      router.replace('/sign-in');
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404
          ? t.school.notFound
          : errorText(err, t.common.error, t.common.offline),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ gap: space.sm, marginTop: space.xxl }}>
          <T variant="title">{t.school.title}</T>
          <T variant="muted">{t.school.subtitle}</T>
        </View>
        <Field
          label={t.school.label}
          placeholder={t.school.placeholder}
          value={code}
          onChangeText={setCode}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <ErrorLine text={error} />
        <Button label={t.common.continue} onPress={submit} loading={busy} disabled={!code.trim()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
