import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useSelectChild } from '@/features/portal/child-context';
import { useAuth, type AppKind } from '@/lib/auth';
import { registerPhone } from '@/lib/push';

/** The web portal's links (what notifications carry) as app screens. */
export function screenFor(link: string | null | undefined, kind: AppKind): { href: Href; child?: string } {
  const home: Href = kind === 'parent' ? '/home' : '/staff';
  if (!link) return { href: home };
  const [path, query = ''] = link.split('?');
  const child = new URLSearchParams(query).get('child') ?? undefined;
  const parent: Record<string, Href> = {
    '/student/fees': '/fees',
    '/student/homework': '/homework',
    '/student/diary': '/diary',
    '/student/results': '/results',
    '/student/olympiads': '/olympiads',
    '/student/quizzes': '/quizzes',
  };
  if (kind === 'parent' && parent[path]) return { href: parent[path], child };
  if (path.startsWith('/notices')) return { href: kind === 'parent' ? '/notices' : '/staff-notices' };
  const diary = /^\/dashboard\/diary\/([\w-]+)$/.exec(path);
  if (diary && kind === 'staff') return { href: { pathname: '/diary-note/[id]', params: { id: diary[1] } } };
  return { href: home };
}

/** Registers the phone after sign-in and opens tapped notifications. */
export function PushSetup() {
  if (Platform.OS === 'web') return null;
  return <PushNative />;
}

function PushNative() {
  const { session, kind } = useAuth();
  const queryClient = useQueryClient();
  const selectChild = useSelectChild();
  const userId = session && !session.mustChangePassword ? session.user.id : null;
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!userId) return;
    registerPhone().catch((e: unknown) => console.warn('Push registration failed', e));
  }, [userId]);

  // Something new arrived: refresh what is on screen.
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries();
    });
    return () => sub.remove();
  }, [queryClient]);

  const responseId = response?.notification.request.identifier;
  useEffect(() => {
    if (!responseId || !userId || !kind || !response) return;
    const data = response.notification.request.content.data as { link?: string } | undefined;
    const { href, child } = screenFor(data?.link, kind);
    if (child) selectChild(child);
    void queryClient.invalidateQueries();
    // After the first screen settles (a tap can start the app).
    const id = setTimeout(() => router.push(href), 500);
    Notifications.clearLastNotificationResponse();
    return () => clearTimeout(id);
    // Only once per tapped notification.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [responseId, userId, kind]);

  return null;
}
