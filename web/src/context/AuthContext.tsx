'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase';
import { clearTokenCache } from '@/lib/api';

const supabase = createClient();

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  loading: true,
  error: null,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading]  = useState(true);
  const [error, setError]      = useState<string | null>(null);
  const didFetch = useRef(false);

  useEffect(() => {
    if (!didFetch.current) {
      didFetch.current = true;
      supabase.auth
        .getSession()
        .then(({ data, error: authError }) => {
          if (authError) {
            setError('Failed to restore your session. Please refresh or log in again.');
          } else {
            setSession(data.session);
          }
        })
        .catch(() => {
          setError('Could not reach the authentication service. Check your connection.');
        })
        .finally(() => setLoading(false));
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setError(null);
      setLoading(false);
      if (!s) clearTokenCache();
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    clearTokenCache();
    try { await supabase.auth.signOut(); } catch { /* session cleared locally regardless */ }
  };

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, loading, error, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
