export type Theme = "light" | "dark" | "system";
export function resolveTheme(theme: Theme, prefersDark: boolean) { return theme === "system" ? (prefersDark ? "dark" : "light") : theme; }
export const themeBootstrap = `(function(){try{var t=localStorage.getItem('dmflow_theme');var r=t==='light'?'light':t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):'dark';document.documentElement.classList.toggle('dark',r==='dark');document.documentElement.setAttribute('data-imobos-theme',r);document.documentElement.style.colorScheme=r}catch(e){}})();`;
