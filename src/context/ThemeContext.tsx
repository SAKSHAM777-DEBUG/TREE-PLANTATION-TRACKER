import React, { createContext, useContext, useEffect, useState } from 'react';

export type AppThemeId = 'forest' | 'botanical' | 'sand' | 'night';

export interface ThemeOption {
  id: AppThemeId;
  label: string;
  description: string;
  swatchBg: string;
  swatchAccent: string;
  isDark: boolean;
}

export const APP_THEMES: ThemeOption[] = [
  {
    id: 'forest',
    label: 'Forest Canopy',
    description: 'Clean evergreen & crisp stone',
    swatchBg: '#f4f6f2',
    swatchAccent: '#184a32',
    isDark: false,
  },
  {
    id: 'botanical',
    label: 'Botanical Teal',
    description: 'Airy mint canvas & deep pine',
    swatchBg: '#f1f6f6',
    swatchAccent: '#0f6b6e',
    isDark: false,
  },
  {
    id: 'sand',
    label: 'Campus Warmth',
    description: 'Warm alabaster & olive slate',
    swatchBg: '#f7f4ee',
    swatchAccent: '#2d5a3f',
    isDark: false,
  },
  {
    id: 'night',
    label: 'Night Canopy',
    description: 'High-contrast botanical dark',
    swatchBg: '#0b1310',
    swatchAccent: '#34d399',
    isDark: true,
  },
];

const THEME_STORAGE_KEY = 'gla_tree_theme_v1';

interface ThemeContextValue {
  theme: AppThemeId;
  setTheme: (next: AppThemeId) => void;
  activeTheme: ThemeOption;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function loadInitialTheme(): AppThemeId {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && APP_THEMES.some((t) => t.id === saved)) {
      return saved as AppThemeId;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'forest';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<AppThemeId>(() => loadInitialTheme());

  const activeTheme =
    APP_THEMES.find((t) => t.id === theme) || APP_THEMES[0];

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (activeTheme.isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme, activeTheme.isDark]);

  const setTheme = (next: AppThemeId) => {
    setThemeState(next);
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, activeTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
