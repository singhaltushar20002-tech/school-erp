import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, configureApi, type Tokens } from './api';
import { forgetPhone } from './push';
import { KEYS, readJson, writeJson } from './storage';

export interface School {
  slug: string;
  name: string;
}

export interface SessionUser {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  roles: string[];
  isAdmin: boolean;
}

interface StoredSession {
  tokens: Tokens;
  user: SessionUser;
  mustChangePassword: boolean;
}

interface LoginResponse {
  access_token: string;
  refresh_token: string;
  mustChangePassword: boolean;
  user: SessionUser;
}

/** Which app a signed-in user gets: families (portal) or school staff. */
export type AppKind = 'parent' | 'staff';

const PORTAL_ROLES = new Set(['guardian', 'student']);

export function appKind(user: SessionUser): AppKind {
  return !user.isAdmin && user.roles.length > 0 && user.roles.every((r) => PORTAL_ROLES.has(r))
    ? 'parent'
    : 'staff';
}

interface Auth {
  ready: boolean;
  school: School | null;
  session: StoredSession | null;
  kind: AppKind | null;
  chooseSchool: (school: School | null) => Promise<void>;
  signIn: (identifier: string, password: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [school, setSchool] = useState<School | null>(null);
  const [session, setSession] = useState<StoredSession | null>(null);

  const saveSession = useCallback((next: StoredSession | null) => {
    setSession(next);
    configureApi({ tokens: next?.tokens ?? null });
    void writeJson(KEYS.session, next);
  }, []);

  const clearLocal = useCallback(() => {
    saveSession(null);
    queryClient.clear();
  }, [queryClient, saveSession]);

  // Keep the stored session in step with rotated tokens; end it when refresh fails.
  useEffect(() => {
    configureApi({
      onTokens: (tokens) =>
        setSession((prev) => {
          if (!prev) return prev;
          const next = { ...prev, tokens };
          void writeJson(KEYS.session, next);
          return next;
        }),
      onExpired: clearLocal,
    });
  }, [clearLocal]);

  useEffect(() => {
    (async () => {
      const [savedSchool, savedSession] = await Promise.all([
        readJson<School>(KEYS.school),
        readJson<StoredSession>(KEYS.session),
      ]);
      configureApi({ slug: savedSchool?.slug ?? null, tokens: savedSession?.tokens ?? null });
      setSchool(savedSchool);
      setSession(savedSchool ? savedSession : null);
      setReady(true);
    })();
  }, []);

  const chooseSchool = useCallback(
    async (next: School | null) => {
      if (session) clearLocal();
      setSchool(next);
      configureApi({ slug: next?.slug ?? null });
      await writeJson(KEYS.school, next);
    },
    [clearLocal, session],
  );

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      const data = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        auth: false,
        body: { identifier: identifier.trim(), password },
      });
      saveSession({
        tokens: { accessToken: data.access_token, refreshToken: data.refresh_token },
        user: data.user,
        mustChangePassword: data.mustChangePassword === true,
      });
    },
    [saveSession],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      await api('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      if (session) saveSession({ ...session, mustChangePassword: false });
    },
    [saveSession, session],
  );

  const signOut = useCallback(async () => {
    // Stop pushes to this phone while the session still works.
    await forgetPhone();
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // Signing out on the phone must work offline too.
    }
    clearLocal();
  }, [clearLocal]);

  const value = useMemo<Auth>(
    () => ({
      ready,
      school,
      session,
      kind: session ? appKind(session.user) : null,
      chooseSchool,
      signIn,
      changePassword,
      signOut,
    }),
    [ready, school, session, chooseSchool, signIn, changePassword, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth needs AuthProvider');
  return ctx;
}
