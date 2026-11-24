import React, { createContext, useContext, useEffect, useState } from 'react';

type ColorSchemeOverride = 'light' | 'dark' | null;

interface ThemeContextValue {
  resolvedScheme: 'light' | 'dark';
  override: ColorSchemeOverride;
  toggleTheme: () => void;
  setSchemeOverride: (scheme: ColorSchemeOverride) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getSystemPreference(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredOverride(): ColorSchemeOverride {
  try {
    const val = localStorage.getItem('color-scheme');
    if (val === 'light' || val === 'dark') return val;
    return null;
  } catch {
    return null;
  }
}

function applySchemeToDOM(override: ColorSchemeOverride, systemPref: 'light' | 'dark') {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', override ?? 'light dark');
  }
  const activeScheme = override ?? systemPref;
  document.documentElement.classList.toggle('dark', activeScheme === 'dark');
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [override, setOverride] = useState<ColorSchemeOverride>(getStoredOverride);
  const [systemPref, setSystemPref] = useState<'light' | 'dark'>(getSystemPreference);

  const resolvedScheme: 'light' | 'dark' = override ?? systemPref;

  useEffect(() => {
    applySchemeToDOM(override, systemPref);
  }, [override, systemPref]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (e: MediaQueryListEvent) => {
      setSystemPref(e.matches ? 'dark' : 'light');
    };
    mediaQuery.addEventListener('change', handleMediaChange);

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setOverride(next);
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const setSchemeOverride = (next: ColorSchemeOverride) => {
    try {
      if (next === null) {
        localStorage.removeItem('color-scheme');
      } else {
        localStorage.setItem('color-scheme', next);
      }
    } catch {
      // Ignore storage errors
    }
    setOverride(next);
  };

  const toggleTheme = () => {
    // Target scheme = opposite of the currently rendered scheme.
    // If target matches current system preference, remove stored override so it reverts to system.
    const currentSystem = getSystemPreference();
    const target: 'light' | 'dark' = resolvedScheme === 'dark' ? 'light' : 'dark';
    if (target === currentSystem) {
      setSchemeOverride(null);
    } else {
      setSchemeOverride(target);
    }
  };

  return (
    <ThemeContext.Provider
      value={{ resolvedScheme, override, toggleTheme, setSchemeOverride }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
