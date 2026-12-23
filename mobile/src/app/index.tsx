import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth';

/** Sends everyone to their start screen. */
export default function Index() {
  const { school, session, kind } = useAuth();
  if (!session) return <Redirect href={school ? '/sign-in' : '/school'} />;
  if (session.mustChangePassword) return <Redirect href="/change-password" />;
  return <Redirect href={kind === 'parent' ? '/home' : '/staff'} />;
}
