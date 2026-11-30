'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type AuthUser = { id: string; email: string; role: string; name: string; mustChangePassword?: boolean };
type BrowserSession = { accessToken: string; expiresIn: number; user: AuthUser };
type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';
type AuthContextValue = {
  status: AuthStatus;
  session: BrowserSession | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const API_BASE = process.env.NEXT_PUBLIC_GRACEFLOW_API_URL ?? 'http://localhost:4000/api';
const DEMO_MODE = process.env.NEXT_PUBLIC_GRACEFLOW_DEMO_MODE === 'true'
  && process.env.NODE_ENV !== 'production';
const AuthContext = createContext<AuthContextValue | null>(null);

async function getSessionFromResponse(response: Response): Promise<BrowserSession | null> {
  if (!response.ok) return null;
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object') return null;
  const data = payload as Partial<BrowserSession>;
  if (typeof data.accessToken !== 'string' || typeof data.expiresIn !== 'number' || !data.user) return null;
  return data as BrowserSession;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<BrowserSession | null>(null);
  const refreshInterval = useRef<number | null>(null);

  const rotateSession = useCallback(async (): Promise<BrowserSession | null> => {
    try {
      if (DEMO_MODE) {
        const response = await fetch('/api/demo/auth', { credentials: 'include' });
        return await getSessionFromResponse(response);
      }
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      return await getSessionFromResponse(response);
    } catch {
      return null;
    }
  }, []);

  const restoreSession = useCallback(async () => {
    const restored = await rotateSession();
    if (!restored) {
      setSession(null);
      setStatus('unauthenticated');
      return;
    }
    setSession(restored);
    setStatus('authenticated');
  }, [rotateSession]);

  useEffect(() => {
    const restoreTimer = window.setTimeout(() => void restoreSession(), 0);
    refreshInterval.current = window.setInterval(async () => {
      const refreshed = await rotateSession();
      if (!refreshed) {
        setSession(null);
        setStatus('unauthenticated');
        return;
      }
      setSession(refreshed);
      setStatus('authenticated');
    }, 10 * 60 * 1000);
    return () => {
      window.clearTimeout(restoreTimer);
      if (refreshInterval.current !== null) window.clearInterval(refreshInterval.current);
    };
  }, [restoreSession, rotateSession]);

  async function login(email: string, password: string) {
    if (DEMO_MODE) {
      const response = await fetch('/api/demo/auth', {
        method: 'POST',
        credentials: 'include',
      });
      const result = await getSessionFromResponse(response);
      if (!result) throw new Error('Demo workspace could not be opened.');
      setSession(result);
      setStatus('authenticated');
      return;
    }

    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const result = await getSessionFromResponse(response);
    if (!result) throw new Error('Email or password is incorrect.');
    setSession(result);
    setStatus('authenticated');
  }

  async function logout() {
    if (DEMO_MODE) {
      await fetch('/api/demo/auth', { method: 'DELETE', credentials: 'include' });
      setSession(null);
      setStatus('unauthenticated');
      return;
    }
    const accessToken = session?.accessToken;
    if (accessToken) {
      try {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          credentials: 'include',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      } catch {
        // Clear local state even if the API is temporarily unavailable.
      }
    }
    if (refreshInterval.current) clearInterval(refreshInterval.current);
    setSession(null);
    setStatus('unauthenticated');
  }

  return <AuthContext.Provider value={{ status, session, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
