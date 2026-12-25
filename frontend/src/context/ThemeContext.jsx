import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'ecotrack_theme';
const VALID_MODES = ['light', 'dark', 'system'];

const getSystemPrefersDark = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-color-scheme: dark)').matches;

const getInitialMode = () => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (VALID_MODES.includes(stored)) return stored;
  } catch {
    // Ignore storage errors
  }
  return 'system';
};

const applyThemeToDom = (mode) => {
  const isDark = mode === 'dark' || (mode === 'system' && getSystemPrefersDark());
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.dataset.theme = isDark ? 'dark' : 'light';
  return isDark ? 'dark' : 'light';
};

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(getInitialMode);
  const [resolvedTheme, setResolvedTheme] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light'
  );

  const setThemeMode = useCallback((nextMode) => {
    if (!VALID_MODES.includes(nextMode)) return;
    setThemeModeState(nextMode);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage errors
    }
    setResolvedTheme(applyThemeToDom(nextMode));
  }, []);

  useEffect(() => {
    setResolvedTheme(applyThemeToDom(themeMode));

    if (themeMode !== 'system' || !window.matchMedia) {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      setResolvedTheme(applyThemeToDom('system'));
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [themeMode]);

  return (
    <ThemeContext.Provider value={{ themeMode, resolvedTheme, setThemeMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return { themeMode: 'system', resolvedTheme: 'light', setThemeMode: () => {} };
  }
  return ctx;
}
