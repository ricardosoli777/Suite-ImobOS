"use client";
import { createContext, useContext, useEffect, useState } from "react";

import { resolveTheme, type Theme } from "@/lib/theme";
const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void }>({ theme: "system", setTheme: () => {} });
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setState] = useState<Theme>("dark");
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      let preference: Theme = "dark";
      try { const stored = localStorage.getItem("dmflow_theme"); if (stored === "light" || stored === "dark" || stored === "system") preference = stored; } catch { /* Browser may restrict persistence. */ }
      setState(preference);
      const resolved = resolveTheme(preference, media.matches);
      document.documentElement.classList.toggle("dark", resolved === "dark");
      document.documentElement.setAttribute("data-imobos-theme", resolved);
      document.documentElement.style.colorScheme = resolved;
    };
    sync(); media.addEventListener("change", sync); window.addEventListener("storage", sync); window.addEventListener("dmflow-theme", sync);
    return () => { media.removeEventListener("change", sync); window.removeEventListener("storage", sync); window.removeEventListener("dmflow-theme", sync); };
  }, []);
  const setTheme = (value: Theme) => {
    setState(value);
    const resolved = resolveTheme(value, matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", resolved === "dark");
    document.documentElement.setAttribute("data-imobos-theme", resolved);
    document.documentElement.style.colorScheme = resolved;
    try { localStorage.setItem("dmflow_theme", value); window.dispatchEvent(new Event("dmflow-theme")); } catch { /* Selection still applies in memory. */ }
  };
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}
export function ThemePicker() {
  const { theme, setTheme } = useContext(ThemeContext);
  return <label className="flex items-center gap-2 text-xs text-muted-foreground">Tema
    <select aria-label="Tema de aparência" className="rounded border border-border bg-background p-2 text-foreground" value={theme} onChange={e => setTheme(e.target.value as Theme)}>
      <option value="light">Claro</option><option value="dark">Escuro</option><option value="system">Sistema</option>
    </select>
  </label>;
}
