export type Theme = "light" | "dark" | "system";
export function resolveTheme(theme: Theme, prefersDark: boolean) { return theme === "system" ? (prefersDark ? "dark" : "light") : theme; }
export const themeBootstrap = `(function(){try{var t=localStorage.getItem('dmflow_theme');var d=t==='dark'||((t!=='light')&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light'}catch(e){}})();`;
