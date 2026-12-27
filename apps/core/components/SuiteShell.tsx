"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  DEFAULT_SUITE_ROOT_DOMAIN,
  filterNavigationByRole,
  resolveModuleUrl,
  type SuiteRole,
} from "@/lib/module-registry";

type ThemePref = "light" | "dark" | "system";

const ROLE_LABELS: Record<SuiteRole, string> = {
  superadmin: "Superadmin",
  admin: "Admin",
  manager: "Gerente",
  agent: "Agente",
};

const THEME_LABELS: Record<ThemePref, string> = {
  light: "Claro",
  dark: "Escuro",
  system: "Sistema",
};

export function SuiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [role, setRole] = useState<SuiteRole>("superadmin");
  const [theme, setTheme] = useState<ThemePref>("light");

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem("imobos_theme") as ThemePref | null;
      if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") {
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-imobos-theme", savedTheme);
        document.documentElement.classList.toggle("dark", savedTheme === "dark");
      }
    } catch {
      /* localStorage pode estar indisponível em modo restrito */
    }
  }, []);

  function applyTheme(next: ThemePref) {
    setTheme(next);
    document.documentElement.setAttribute("data-imobos-theme", next);
    const isDark =
      next === "dark" ||
      (next === "system" &&
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", isDark);
    try {
      window.localStorage.setItem("imobos_theme", next);
    } catch {
      /* ignorar erro de escrita local */
    }
  }

  const navItems = filterNavigationByRole(role);

  return (
    <>
      <a href="#conteudo-principal" className="imobos-skip-link">
        Pular para o conteúdo principal
      </a>
      <div className="imobos-shell">
        <aside className="imobos-sidebar" aria-label="Menu oficial da suíte imobOS">
          <div className="imobos-brand">
            <strong>imobOS</strong>
            <span>Domínio raiz: {DEFAULT_SUITE_ROOT_DOMAIN}</span>
          </div>

          <nav className="imobos-nav" aria-label="Módulos e áreas da suíte">
            {navItems.map((item) => {
              const style = item.accent
                ? ({ "--imobos-item-accent": item.accent } as CSSProperties)
                : undefined;
              if (item.subdomain) {
                const href = resolveModuleUrl(item, DEFAULT_SUITE_ROOT_DOMAIN);
                return (
                  <a
                    key={item.id}
                    href={href}
                    className="imobos-nav-item"
                    style={style}
                    rel="noreferrer"
                    title={`Abrir ${item.label} em ${href}`}
                  >
                    <span className="imobos-dot" aria-hidden="true" />
                    <span>{item.label}</span>
                  </a>
                );
              }
              const active = pathname === item.path;
              return (
                <Link
                  key={item.id}
                  href={item.path}
                  className="imobos-nav-item"
                  aria-current={active ? "page" : undefined}
                >
                  <span className="imobos-dot" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="imobos-card imobos-sidebar-note">
            <p className="imobos-muted">
              <strong>Prévia de perfil (RBAC):</strong>
            </p>
            <select
              aria-label="Selecionar perfil de prévia RBAC"
              className="imobos-select"
              value={role}
              onChange={(e) => setRole(e.target.value as SuiteRole)}
            >
              {(Object.keys(ROLE_LABELS) as SuiteRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <p className="imobos-muted">
              Prévia visual de navegação. A autorização real ocorre via OIDC e em cada módulo.
            </p>
          </div>
        </aside>

        <div className="imobos-main">
          <header className="imobos-header">
            <div>
              <strong>Painel da suíte imobOS</strong>
              <span className="imobos-muted" style={{ display: "block" }}>
                Navegação direta por subdomínios · sem iframes permanentes
              </span>
            </div>
            <div className="imobos-header-actions" role="group" aria-label="Preferência de tema">
              {(["light", "dark", "system"] as ThemePref[]).map((pref) => (
                <button
                  key={pref}
                  type="button"
                  className={`imobos-btn ${theme === pref ? "imobos-btn-primary" : ""}`}
                  aria-pressed={theme === pref}
                  onClick={() => applyTheme(pref)}
                >
                  {THEME_LABELS[pref]}
                </button>
              ))}
            </div>
          </header>

          <main id="conteudo-principal" className="imobos-content">
            {children}
          </main>
        </div>
      </div>
    </>
  );
}
