import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';
import { ChildSelectionProvider } from '@/features/portal/child-context';
import { PushSetup } from '@/features/push-setup';
import { I18nProvider, useI18n } from '@/i18n';
import { AuthProvider, useAuth } from '@/lib/auth';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <AuthProvider>
            <ChildSelectionProvider>
              <StatusBar style="dark" />
              <RootStack />
              <PushSetup />
            </ChildSelectionProvider>
          </AuthProvider>
        </I18nProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

/** Which screens exist depends on who is signed in (see app/index.tsx). */
function RootStack() {
  const { t } = useI18n();
  const { ready, session, kind } = useAuth();

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const signedIn = session !== null;
  const mustChange = session?.mustChangePassword === true;
  const open = signedIn && !mustChange;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="school" />
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && mustChange}>
        <Stack.Screen name="change-password" />
      </Stack.Protected>
      <Stack.Protected guard={open && kind === 'parent'}>
        <Stack.Screen name="(parent)" />
        <Stack.Screen
          name="attendance"
          options={{ headerShown: true, title: t.attendance.title, headerBackTitle: t.tabs.home }}
        />
        <Stack.Screen name="quizzes" options={{ headerShown: true, title: t.quiz.title, headerBackTitle: t.tabs.home }} />
        <Stack.Screen name="quiz/[id]" options={{ headerShown: true, title: t.quiz.title }} />
        <Stack.Screen name="results" options={{ headerShown: true, title: t.results.title, headerBackTitle: t.tabs.home }} />
        <Stack.Screen name="result/[id]" options={{ headerShown: true, title: t.results.title }} />
        <Stack.Screen
          name="timetable"
          options={{ headerShown: true, title: t.timetable.title, headerBackTitle: t.tabs.home }}
        />
        <Stack.Screen
          name="olympiads"
          options={{ headerShown: true, title: t.olympiads.title, headerBackTitle: t.tabs.home }}
        />
      </Stack.Protected>
      <Stack.Protected guard={open && kind === 'staff'}>
        <Stack.Screen name="staff" />
        <Stack.Screen name="roll-call/[sectionId]" options={{ headerShown: true, title: t.roll.title }} />
        <Stack.Screen name="homework-new" options={{ headerShown: true, title: t.setHw.new, presentation: 'modal' }} />
        <Stack.Screen name="homework-item/[id]" options={{ headerShown: true, title: t.staffTabs.homework }} />
        <Stack.Screen name="diary-new" options={{ headerShown: true, title: t.write.new, presentation: 'modal' }} />
        <Stack.Screen name="diary-note/[id]" options={{ headerShown: true, title: t.staffTabs.diary }} />
        <Stack.Screen name="leaves" options={{ headerShown: true, title: t.leaves.title, headerBackTitle: t.staffTabs.more }} />
        <Stack.Screen name="staff-notices" options={{ headerShown: true, title: t.notices.title, headerBackTitle: t.staffTabs.more }} />
        <Stack.Screen name="notice-new" options={{ headerShown: true, title: t.post.new, presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen
          name="settings"
          options={{ headerShown: true, presentation: 'modal', title: t.settings.title }}
        />
      </Stack.Protected>
    </Stack>
  );
}
