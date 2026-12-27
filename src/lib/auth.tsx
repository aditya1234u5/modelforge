import { DEMO } from './demo';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ServerHealth, SessionUser } from '@/types';
import { api, setAccessToken } from './api';
import { supabase } from './supabase';

interface AuthValue {
  ready: boolean;
  user: SessionUser | null;
  mode: 'cloud' | 'local' | 'unknown';
  health: ServerHealth | null;
  healthError: string | null;
  cloudMessages: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshHealth: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

const LOCAL_USER: SessionUser = { id: 'local-user', email: null, mode: 'local' };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [mode, setMode] = useState<'cloud' | 'local' | 'unknown'>('unknown');
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [cloudMessages, setCloudMessages] = useState<string | null>(null);
  const mounted = useRef(true);

  const loadHealth = useCallback(async () => {
    if (DEMO) {
      setMode('local');
      setUser(LOCAL_USER);
      setReady(true);
      return null;
    }
    try {
      const payload = await api.health();
      if (!mounted.current) return payload;
      setHealth(payload);
      setHealthError(null);
      setMode(payload.mode);
      if (payload.mode === 'local') {
        setUser(LOCAL_USER);
        setAccessToken(null);
        setReady(true);
      }
      return payload;
    } catch (error) {
      if (mounted.current) {
        setHealthError(error instanceof Error ? error.message : 'The API is unreachable.');
        setReady(true);
      }
      return null;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void (async () => {
      const payload = await loadHealth();
      if (!payload || payload.mode === 'local') return;

      if (!supabase) {
        setCloudMessages(
          'The API is configured for Supabase, but VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing. Add them to .env and restart Vite.',
        );
        setReady(true);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!mounted.current) return;
      const session = data.session;
      setAccessToken(session?.access_token ?? null);
      setUser(session?.user ? { id: session.user.id, email: session.user.email ?? null, mode: 'cloud' } : null);
      setReady(true);
    })();

    return () => {
      mounted.current = false;
    };
  }, [loadHealth]);

  useEffect(() => {
    if (!supabase || mode !== 'cloud') return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccessToken(session?.access_token ?? null);
      setUser(session?.user ? { id: session.user.id, email: session.user.email ?? null, mode: 'cloud' } : null);
    });
    return () => data.subscription.unsubscribe();
  }, [mode]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured in the browser bundle.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    setAccessToken(data.session?.access_token ?? null);
    setUser(data.user ? { id: data.user.id, email: data.user.email ?? null, mode: 'cloud' } : null);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured in the browser bundle.');
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
    const needsConfirmation = !data.session;
    if (data.session) {
      setAccessToken(data.session.access_token);
      setUser({ id: data.user!.id, email: data.user!.email ?? null, mode: 'cloud' });
    }
    return { needsConfirmation };
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setAccessToken(null);
    setUser(mode === 'local' ? LOCAL_USER : null);
  }, [mode]);

  const value = useMemo<AuthValue>(
    () => ({
      ready,
      user,
      mode,
      health,
      healthError,
      cloudMessages,
      signIn,
      signUp,
      signOut,
      refreshHealth: async () => {
        await loadHealth();
      },
    }),
    [ready, user, mode, health, healthError, cloudMessages, signIn, signUp, signOut, loadHealth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}
