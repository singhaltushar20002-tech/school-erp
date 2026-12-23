import { router } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '@/lib/auth';

/**
 * Sends everyone to their start screen. The stack falls back here whenever
 * the sign-in state changes; the redirect waits a tick so the screens that
 * just became available are registered first.
 */
export default function Index() {
  const { school, session, kind } = useAuth();
  const href = !session
    ? school
      ? '/sign-in'
      : '/school'
    : session.mustChangePassword
      ? '/change-password'
      : kind === 'parent'
        ? '/home'
        : '/staff';

  useEffect(() => {
    const id = setTimeout(() => router.replace(href), 0);
    return () => clearTimeout(id);
  }, [href]);

  return null;
}
