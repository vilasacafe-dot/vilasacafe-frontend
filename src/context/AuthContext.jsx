import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase.js';
import { api } from '../lib/api.js';

const AuthContext = createContext(null);

// ── localStorage helpers (safe — catch blocks protect SSR / private browsing) ─
function getStoredNonce() {
  try { return localStorage.getItem('vilasa_session_nonce') || null; } catch { return null; }
}
function setStoredNonce(nonce) {
  try { if (nonce) localStorage.setItem('vilasa_session_nonce', nonce); } catch {}
}
function clearStoredNonce() {
  try { localStorage.removeItem('vilasa_session_nonce'); } catch {}
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (activeSession) => {
    if (!activeSession) {
      setProfile(null);
      setComplete(false);
      return;
    }
    try {
      const { profile: p, complete: c } = await api.getMe();
      setProfile(p);
      setComplete(c);
    } catch {
      setProfile(null);
      setComplete(false);
    }
  }, []);

  // ── Register this device as the active session ────────────────────────────
  // Called only when a genuinely new SIGNED_IN event fires (OAuth redirect
  // completing). Generating a new nonce on the backend invalidates any
  // previously registered device, enforcing single-device login for customers.
  // Admins receive nonce=null and are exempt from enforcement.
  const registerDeviceSession = useCallback(async () => {
    try {
      const res = await api.registerSession();
      if (res?.nonce) setStoredNonce(res.nonce);
    } catch {
      // Non-critical — if this fails, single-device enforcement simply won't
      // apply for this session. The user can still use the app normally.
    }
  }, []);

  // ── Sign out this device when session is invalidated ──────────────────────
  const signOut = useCallback(async () => {
    clearStoredNonce();
    await supabase.auth.signOut();
    setProfile(null);
    setComplete(false);
  }, []);

  useEffect(() => {
    let mounted = true;

    // Handle sign-out triggered remotely (another device signed in and
    // displaced this session — dispatched by api.js on SESSION_INVALIDATED).
    function handleSessionInvalidated() {
      signOut();
    }
    window.addEventListener('vilasa:session-invalidated', handleSessionInvalidated);

    // Restore existing session on mount.
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });

    // Listen for auth state changes.
    const { data: sub } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!mounted) return;

      // Clear the nonce immediately on sign-out so the next sign-in starts
      // fresh (no stale nonce in localStorage from the previous session).
      if (event === 'SIGNED_OUT') {
        clearStoredNonce();
      }

      setSession(newSession);
      await loadProfile(newSession);

      // On a genuine new sign-in (OAuth redirect completing), register this
      // device as the active session. Only proceed if localStorage has no
      // existing nonce — if there's already one, this device is already
      // registered and we don't want to needlessly displace ourselves.
      if (event === 'SIGNED_IN' && newSession && !getStoredNonce()) {
        await registerDeviceSession();
      }

      setLoading(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
      window.removeEventListener('vilasa:session-invalidated', handleSessionInvalidated);
    };
  }, [loadProfile, registerDeviceSession, signOut]);

  const signInWithGoogle = useCallback(async (redirectPath = '/') => {
    const redirectTo = `${window.location.origin}${redirectPath}`;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
  }, []);

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await loadProfile(data.session);
  }, [loadProfile]);

  const value = {
    session,
    user: session?.user || null,
    profile,
    complete,
    isAuthenticated: Boolean(session),
    isAdmin: profile?.role === 'admin',
    loading,
    signInWithGoogle,
    signOut,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
