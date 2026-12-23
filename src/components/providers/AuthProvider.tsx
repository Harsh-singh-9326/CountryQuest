'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { PlayerSummary } from '../../shared/types';

export interface UserSettingsState {
  id: string;
  username: string;
  avatarUrl: string;
  countryIso2?: string;
  countryIso3?: string;
  countryName?: string;
  flagUrl?: string;
  preferredRegion: string;
  soundEnabled: boolean;
  animationsEnabled: boolean;
}

interface AuthContextValue {
  user: PlayerSummary | null;
  settings: UserSettingsState | null;
  socketToken: string | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  register: (params: {
    email: string;
    username: string;
    password: string;
    avatarUrl?: string;
    countryIso2?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  playAsGuest: (params: {
    displayName: string;
    countryIso2?: string;
    avatarUrl?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const REMEMBER_TOKEN_KEY = 'cc_remember_token';

function readRememberedToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(REMEMBER_TOKEN_KEY) : null;
  } catch {
    return null;
  }
}

function saveRememberedToken(token: unknown) {
  if (typeof token !== 'string' || !token) return;
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(REMEMBER_TOKEN_KEY, token);
  } catch {
    // Ignore storage quota / restricted storage
  }
}

function clearRememberedToken() {
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(REMEMBER_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function safeJson(res: Response): Promise<Record<string, any>> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { error: `Server returned HTTP ${res.status}` };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PlayerSummary | null>(null);
  const [settings, setSettings] = useState<UserSettingsState | null>(null);
  const [socketToken, setSocketToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me?optional', { cache: 'no-store' });
      if (res.status >= 500) return;
      let data = res.ok ? await safeJson(res) : {};

      // If browser cleared the HttpOnly cookie on close, restore seamlessly from localStorage token
      if (!data.user) {
        const storedToken = readRememberedToken();
        if (storedToken) {
          const restoreRes = await fetch('/api/auth/me?optional', {
            cache: 'no-store',
            headers: { Authorization: `Bearer ${storedToken}` },
          });
          if (restoreRes.status >= 500) return;
          if (restoreRes.ok) {
            data = await safeJson(restoreRes);
          }
          if (!data.user) {
            clearRememberedToken();
          }
        }
      }

      if (data.user) {
        saveRememberedToken(data.restoreToken ?? data.socketToken);
        setUser(data.user);
        setSettings(data.settings ?? null);
        setSocketToken(data.socketToken ?? null);
      } else {
        setUser(null);
        setSettings(null);
        setSocketToken(null);
      }
    } catch {
      // Keep the current session through temporary network outages.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password }),
        });
        const data = await safeJson(res);
        if (!res.ok) {
          return { ok: false, error: data.error || `Login failed (${res.status})` };
        }
        saveRememberedToken(data.restoreToken ?? data.socketToken);
        setUser(data.user);
        setSocketToken(data.socketToken);
        await refreshUser();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach Country Clash server' };
      }
    },
    [refreshUser],
  );

  const register = useCallback(
    async (params: {
      email: string;
      username: string;
      password: string;
      avatarUrl?: string;
      countryIso2?: string;
    }) => {
      try {
        const timezone =
          typeof Intl !== 'undefined'
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : undefined;
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...params, timezone }),
        });
        const data = await safeJson(res);
        if (!res.ok) {
          return { ok: false, error: data.error || `Registration failed (${res.status})` };
        }
        saveRememberedToken(data.restoreToken ?? data.socketToken);
        setUser(data.user);
        setSocketToken(data.socketToken);
        await refreshUser();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach Country Clash server' };
      }
    },
    [refreshUser],
  );

  const playAsGuest = useCallback(
    async (params: { displayName: string; countryIso2?: string; avatarUrl?: string }) => {
      try {
        const timezone =
          typeof Intl !== 'undefined'
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : undefined;
        const res = await fetch('/api/auth/guest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...params, timezone }),
        });
        const data = await safeJson(res);
        if (!res.ok) {
          return { ok: false, error: data.error || `Unable to start session (${res.status})` };
        }
        saveRememberedToken(data.restoreToken ?? data.socketToken);
        setUser(data.user);
        setSocketToken(data.socketToken);
        await refreshUser();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach Country Clash server' };
      }
    },
    [refreshUser],
  );

  const logout = useCallback(async () => {
    clearRememberedToken();
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setSettings(null);
    setSocketToken(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        socketToken,
        loading,
        refreshUser,
        login,
        register,
        playAsGuest,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
