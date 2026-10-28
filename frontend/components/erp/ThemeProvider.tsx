"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const THEME_KEY = "scot-theme";

type ThemeContextValue = {
  dark: boolean;
  setDark: (value: boolean) => void;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDarkState] = useState(false);

  useEffect(() => {
    setDarkState(document.documentElement.classList.contains("dark"));
  }, []);

  const setDark = (value: boolean) => {
    setDarkState(value);
    document.documentElement.classList.toggle("dark", value);
    window.localStorage.setItem(THEME_KEY, value ? "dark" : "light");
  };

  const value = useMemo(
    () => ({ dark, setDark, toggle: () => setDark(!dark) }),
    [dark],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}
