import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiClient, setAccessToken, getAccessToken } from '../api/client';
import { User, UserRole, SystemSettings } from '../types';

interface RegisterPayload {
  name: string;
  email: string;
  phone?: string;
  password: string;
}

interface AuthContextValue {
  user: User | null;
  settings: SystemSettings | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  registerAccount: (payload: RegisterPayload) => Promise<{ pendingApproval: boolean }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// Deduplicate initial cookie refresh across React.StrictMode double-mounts
let initialRefreshPromise: Promise<{ user: User | null; accessToken?: string }> | null = null;

function requestInitialRefresh() {
  if (!initialRefreshPromise) {
    initialRefreshPromise = apiClient
      .post('/auth/refresh')
      .then((res) => ({
        user: (res.data?.data?.user as User) || null,
        accessToken: res.data?.data?.accessToken as string | undefined,
      }))
      .finally(() => {
        setTimeout(() => {
          initialRefreshPromise = null;
        }, 1000);
      });
  }
  return initialRefreshPromise;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await apiClient.get('/settings');
      if (res.data?.data) {
        setSettings(res.data.data);
      }
    } catch {
      // Ignore if unauthenticated
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await apiClient.get('/auth/me');
      setUser(res.data.data.user);
      await refreshSettings();
    } catch {
      setUser(null);
      setAccessToken(null);
    } finally {
      setIsLoading(false);
    }
  }, [refreshSettings]);

  useEffect(() => {
    const handleSessionExpired = () => {
      setUser(null);
      setAccessToken(null);
    };
    window.addEventListener('odg:session-expired', handleSessionExpired);
    return () => window.removeEventListener('odg:session-expired', handleSessionExpired);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const token = getAccessToken();
    if (token) {
      refreshProfile();
    } else {
      // Attempt silent cookie refresh (deduplicated for StrictMode)
      requestInitialRefresh()
        .then(async ({ user: refreshedUser, accessToken }) => {
          if (cancelled) return;
          if (accessToken) {
            setAccessToken(accessToken);
          }
          setUser(refreshedUser);
          if (refreshedUser) {
            await refreshSettings();
          }
        })
        .catch(() => {
          if (cancelled) return;
          setUser(null);
          setAccessToken(null);
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [refreshProfile, refreshSettings]);

  const login = async (email: string, password: string) => {
    const res = await apiClient.post('/auth/login', { email, password });
    const { user: loggedInUser, accessToken } = res.data.data;
    setAccessToken(accessToken);
    setUser(loggedInUser);
    await refreshSettings();
  };

  const registerAccount = async (
    payload: RegisterPayload
  ): Promise<{ pendingApproval: boolean }> => {
    const res = await apiClient.post('/auth/register', payload);
    const { user: createdUser, accessToken, pendingApproval } = res.data.data || {};
    if (pendingApproval || !accessToken) {
      return { pendingApproval: true };
    }
    setAccessToken(accessToken);
    setUser(createdUser);
    await refreshSettings();
    return { pendingApproval: false };
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  };

  const hasRole = (...roles: UserRole[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        isLoading,
        isAuthenticated: !!user,
        login,
        registerAccount,
        logout,
        refreshProfile,
        refreshSettings,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
