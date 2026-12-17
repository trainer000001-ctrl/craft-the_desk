import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  densityProfiles,
  semanticThemes,
  type CraftDensityMode,
  type CraftThemeMode,
  type DensityProfile,
  type SemanticColorTokens,
} from './index';

const THEME_STORAGE_KEY = 'craft_theme_v1';
const DENSITY_STORAGE_KEY = 'craft_density_v1';

interface CraftThemeContextValue {
  theme: CraftThemeMode;
  setTheme: (next: CraftThemeMode) => void;
  toggleTheme: () => void;
  density: CraftDensityMode;
  setDensity: (next: CraftDensityMode) => void;
  reducedMotion: boolean;
  setReducedMotion: (next: boolean) => void;
  tokens: SemanticColorTokens;
  densityProfile: DensityProfile;
}

const CraftThemeContext = createContext<CraftThemeContextValue | null>(null);

function readStoredTheme(): CraftThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'light' ? 'light' : 'dark';
}

function readStoredDensity(): CraftDensityMode {
  if (typeof window === 'undefined') return 'comfortable';
  const stored = window.localStorage.getItem(DENSITY_STORAGE_KEY);
  if (stored === 'compact' || stored === 'spacious' || stored === 'comfortable') {
    return stored;
  }
  return 'comfortable';
}

export function CraftThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<CraftThemeMode>(readStoredTheme);
  const [density, setDensityState] = useState<CraftDensityMode>(readStoredDensity);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = density;
    window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
  }, [density]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reducedMotion ? 'true' : 'false';
  }, [reducedMotion]);

  const value = useMemo<CraftThemeContextValue>(
    () => ({
      theme,
      setTheme: setThemeState,
      toggleTheme: () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark')),
      density,
      setDensity: setDensityState,
      reducedMotion,
      setReducedMotion,
      tokens: semanticThemes[theme],
      densityProfile: densityProfiles[density],
    }),
    [theme, density, reducedMotion]
  );

  return <CraftThemeContext.Provider value={value}>{children}</CraftThemeContext.Provider>;
}

export function useCraftTheme(): CraftThemeContextValue {
  const ctx = useContext(CraftThemeContext);
  if (!ctx) {
    throw new Error('useCraftTheme must be used inside CraftThemeProvider');
  }
  return ctx;
}
