/**
 * Authentication context — passwordless OTP via the official Supabase Auth SDK.
 *
 *  - Email OTP:  supabase.auth.signInWithOtp({ email })  +  verifyOtp({ type: 'email' })
 *  - Phone OTP:  supabase.auth.signInWithOtp({ phone })  +  verifyOtp({ type: 'sms' })
 *    (requires an SMS provider configured in Supabase; SMS is NOT free)
 *
 * The session is persisted and restored by supabase-js (localStorage, synced across tabs).
 * The user's role comes from the database `profiles` row — never from user_metadata,
 * never from the email address and never from localStorage.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { User } from '../types/property';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export type AuthErrorCode =
  | 'invalid_or_expired'
  | 'rate_limited'
  | 'network'
  | 'provider_not_configured'
  | 'user_not_found'
  | 'disabled'
  | 'unknown';

export class AuthFlowError extends Error {
  code: AuthErrorCode;
  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'AuthFlowError';
  }
}

function classifyAuthError(err: unknown): AuthFlowError {
  const e = err as { message?: string; status?: number; name?: string; code?: string } | null;
  const msg = (e?.message ?? '').toLowerCase();
  const code = (e?.code ?? '').toLowerCase();

  if (e?.name === 'AuthRetryableFetchError' || msg.includes('failed to fetch') || msg.includes('network')) {
    return new AuthFlowError('network', 'Network problem. Check your connection and try again.');
  }
  if (e?.status === 429 || msg.includes('rate limit') || msg.includes('too many') || code.includes('rate_limit')) {
    return new AuthFlowError('rate_limited', 'Too many attempts. Please wait a minute before trying again.');
  }
  if (msg.includes('sms') || msg.includes('phone provider') || msg.includes('unsupported phone') || code === 'sms_send_failed') {
    return new AuthFlowError(
      'provider_not_configured',
      'Phone OTP is not available right now (SMS provider not configured). Please use Email OTP.'
    );
  }
  if (msg.includes('signups not allowed') || msg.includes('user not found') || code === 'otp_disabled') {
    return new AuthFlowError('user_not_found', 'No account found for this address.');
  }
  if (msg.includes('banned') || msg.includes('user is banned')) {
    return new AuthFlowError('disabled', 'This account has been disabled. Contact support.');
  }
  if (msg.includes('expired') || msg.includes('invalid') || code === 'otp_expired') {
    // Supabase returns one message for both cases ("Token has expired or is invalid").
    return new AuthFlowError('invalid_or_expired', 'That code is incorrect or has expired. Check it or request a new one.');
  }
  return new AuthFlowError('unknown', (e?.message as string) || 'Something went wrong. Please try again.');
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  /** True until the stored session (and profile) have been restored on first load. */
  loading: boolean;
  isAuthenticated: boolean;
  /** Role verified from the database profile. Server-side RLS enforces it independently. */
  isAdmin: boolean;
  sendEmailOtp: (email: string, opts?: { createUser?: boolean }) => Promise<void>;
  verifyEmailOtp: (email: string, token: string) => Promise<void>;
  sendPhoneOtp: (phoneE164: string, opts?: { createUser?: boolean }) => Promise<void>;
  verifyPhoneOtp: (phoneE164: string, token: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (data: { name?: string; phone?: string }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEFAULT_PHOTO = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80';

function toUser(row: Record<string, any>, session: Session): User {
  return {
    id: row.id,
    name: row.name || 'Member',
    email: row.email || session.user.email || '',
    phone: row.phone || session.user.phone || '',
    photo: row.photo || DEFAULT_PHOTO,
    role: row.role ?? 'buyer',
    favorites: [],
    createdAt: row.created_at ?? session.user.created_at,
    isActive: row.is_active !== false,
    emailVerified: Boolean(session.user.email_confirmed_at),
    phoneVerified: Boolean(session.user.phone_confirmed_at),
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const loadedFor = useRef<string | null>(null);

  // 1) Restore the stored session and follow auth changes (also fires for other tabs).
  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setSessionReady(true);
      setProfileReady(true);
      return;
    }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setSessionReady(true);
    });
    // Callback must stay synchronous: never await supabase calls inside it.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setSessionReady(true);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // 2) Load (or create) the profile whenever the signed-in user changes.
  const loadProfile = useCallback(async (s: Session) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    if (error) throw error;
    let row = data as Record<string, any> | null;
    if (!row) {
      // Trigger normally creates it; create/retrieve defensively (role is forced to 'buyer' by RLS).
      const ins = await supabase
        .from('profiles')
        .insert({
          id: s.user.id,
          email: s.user.email ?? null,
          phone: s.user.phone || null,
          name: (s.user.email ?? '').split('@')[0] || 'Member',
          role: 'buyer',
        })
        .select('*')
        .maybeSingle();
      if (ins.error) throw ins.error;
      row = ins.data as Record<string, any> | null;
    }
    if (!row) throw new Error('Profile could not be loaded.');
    // If an admin created an agent record for this confirmed email, link it (sets role = 'agent').
    if ((row.role === 'buyer' || row.role === 'seller') && s.user.email) {
      const { data: linked, error: linkError } = await supabase.rpc('link_agent_account');
      if (linkError) {
        console.warn('Agent link check skipped', linkError.message);
      } else if (linked === true) {
        const again = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
        if (again.data) row = again.data as Record<string, any>;
      }
    }
    if (row.is_active === false) {
      await supabase.auth.signOut();
      throw new AuthFlowError('disabled', 'This account has been disabled. Contact support.');
    }
    setUser(toUser(row, s));
  }, []);

  useEffect(() => {
    if (!sessionReady) return;
    if (!session) {
      loadedFor.current = null;
      setUser(null);
      setProfileReady(true);
      return;
    }
    if (loadedFor.current === session.user.id) {
      setProfileReady(true);
      return;
    }
    loadedFor.current = session.user.id;
    setProfileReady(false);
    loadProfile(session)
      .catch((e) => {
        console.error('Failed to load profile', e);
        // Keep the user signed in with a minimal, non-privileged identity.
        setUser(
          toUser(
            { id: session.user.id, role: 'buyer', created_at: session.user.created_at },
            session
          )
        );
      })
      .finally(() => setProfileReady(true));
  }, [session, sessionReady, loadProfile]);

  const sendEmailOtp = useCallback(async (email: string, opts?: { createUser?: boolean }) => {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { shouldCreateUser: opts?.createUser ?? true },
      });
      if (error) throw error;
    } catch (e) {
      throw classifyAuthError(e);
    }
  }, []);

  const verifyEmailOtp = useCallback(async (email: string, token: string) => {
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: token.trim(),
        type: 'email',
      });
      if (error) throw error;
    } catch (e) {
      throw classifyAuthError(e);
    }
  }, []);

  const sendPhoneOtp = useCallback(async (phone: string, opts?: { createUser?: boolean }) => {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone,
        options: { shouldCreateUser: opts?.createUser ?? true, channel: 'sms' },
      });
      if (error) throw error;
    } catch (e) {
      throw classifyAuthError(e);
    }
  }, []);

  const verifyPhoneOtp = useCallback(async (phone: string, token: string) => {
    try {
      const { error } = await supabase.auth.verifyOtp({ phone, token: token.trim(), type: 'sms' });
      if (error) throw error;
    } catch (e) {
      throw classifyAuthError(e);
    }
  }, []);

  const signOut = useCallback(async () => {
    // scope 'local' ends this browser's session; the auth listener clears state.
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw classifyAuthError(error);
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async (data: { name?: string; phone?: string }) => {
      if (!session) throw new Error('Please sign in again.');
      const patch: Record<string, string> = {};
      if (data.name !== undefined) patch.name = data.name.trim();
      if (data.phone !== undefined) patch.phone = data.phone.trim();
      // Only name/phone are updatable by users (column grants + trigger); role is never sent.
      const { data: rows, error } = await supabase.from('profiles').update(patch).eq('id', session.user.id).select('*');
      if (error) throw error;
      if (!rows || rows.length === 0) throw new Error('Profile was not saved.');
      setUser(toUser(rows[0], session));
    },
    [session]
  );

  const refreshProfile = useCallback(async () => {
    if (session) await loadProfile(session);
  }, [session, loadProfile]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      session,
      loading: !sessionReady || !profileReady,
      isAuthenticated: Boolean(session && user),
      isAdmin: user?.role === 'admin' && user?.isActive !== false,
      sendEmailOtp,
      verifyEmailOtp,
      sendPhoneOtp,
      verifyPhoneOtp,
      signOut,
      updateProfile,
      refreshProfile,
    }),
    [user, session, sessionReady, profileReady, sendEmailOtp, verifyEmailOtp, sendPhoneOtp, verifyPhoneOtp, signOut, updateProfile, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
