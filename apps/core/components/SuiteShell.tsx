"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  DEFAULT_SUITE_ROOT_DOMAIN,
  DESIGN_SYSTEM_VERSION,
  filterNavigationByRole,
  type SuiteRole,
} from "@/lib/module-registry";
import { resolveClientModuleHref, useIsLocalhost } from "@/lib/module-links";
import { CommandPalette, type ThemePref } from "@/components/CommandPalette";
import {
  BrandLogoIcon,
  CloseIcon,
  GlobeIcon,
  MenuIcon,
  ModuleNavIcon,
  MonitorIcon,
  MoonIcon,
  SearchIcon,
  ShieldIcon,
  SidebarToggleIcon,
  SunIcon,
} from "@/components/SuiteIcons";

const ROLE_LABELS: Record<SuiteRole, string> = {
  superadmin: "Superadmin",
  admin: "Admin",
  manager: "Gerente",
  agent: "Agente",
};

const VALID_ROLES = Object.keys(ROLE_LABELS) as SuiteRole[];

function isSuiteRole(value: unknown): value is SuiteRole {
  return typeof value === "string" && VALID_ROLES.includes(value as SuiteRole);
}

const THEME_OPTIONS: { value: ThemePref; label: string }[] = [
  { value: "dark", label: "Escuro" },
  { value: "light", label: "Claro" },
  { value: "system", label: "Sistema" },
];

const ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: "Visão geral",
    subtitle: "Central operacional · acesso direto aos módulos",
  },
  "/connections": {
    title: "Conexões",
    subtitle: "Integrações e provedores homologados da suíte",
  },
  "/settings": {
    title: "Configurações",
    subtitle: "Diagnóstico, preferências e garantias técnicas",
  },
};

export function SuiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLocalhost = useIsLocalhost();
  const [role, setRole] = useState<SuiteRole>("superadmin");
  const [theme, setTheme] = useState<ThemePref>("dark");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [authUser, setAuthUser] = useState<{ email: string; name: string; role: string } | null>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (pathname === "/" || pathname === "/login") return;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: { email: string; name: string; role: string } | null;
        };
        if (data.authenticated && data.user) {
          setAuthUser(data.user);
        } else {
          setAuthUser(null);
        }
      })
      .catch(() => {});
  }, [pathname]);

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* segue para /login */
    }
    window.location.href = "/login";
  }, []);

  const applyTheme = useCallback((next: ThemePref) => {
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
  }, []);

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem("imobos_theme") as ThemePref | null;
      if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") {
        applyTheme(savedTheme);
      } else {
        applyTheme("dark");
      }
    } catch {
      /* localStorage pode estar indisponível em modo restrito */
    }
  }, [applyTheme]);

  useEffect(() => {
    try {
      const savedRole = window.localStorage.getItem("imobos_preview_role");
      if (isSuiteRole(savedRole)) {
        setRole(savedRole);
      }
    } catch {
      /* localStorage indisponível */
    }

    function handleRoleChange(e: Event) {
      const detail = (e as CustomEvent<unknown>).detail;
      if (isSuiteRole(detail)) {
        setRole(detail);
      }
    }

    function handleStorage(e: StorageEvent) {
      if (e.key === "imobos_preview_role") {
        setRole(isSuiteRole(e.newValue) ? e.newValue : "superadmin");
      }
    }

    window.addEventListener("imobos:role-change", handleRoleChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("imobos:role-change", handleRoleChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    function handleShortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const navItems = filterNavigationByRole(role);
  const coreItems = navItems.filter((item) => item.category === "core");
  const moduleItems = navItems.filter((item) => item.category === "module");
  const systemItems = navItems.filter((item) => item.category === "system");

  const routeMeta = ROUTE_TITLES[pathname] ?? ROUTE_TITLES["/"];

  if (pathname === "/" || pathname === "/login") {
    return (
      <>
        <a href="#conteudo-principal" className="imobos-skip-link">
          Pular para o conteúdo principal
        </a>
        <main id="conteudo-principal" className="neural-root-main">
          {children}
        </main>
      </>
    );
  }

  return (
    <>
      <a href="#conteudo-principal" className="imobos-skip-link">
        Pular para o conteúdo principal
      </a>

      <div className={`imobos-shell ${collapsed ? "is-collapsed" : ""}`}>
        <aside className="imobos-sidebar" aria-label="Menu oficial da suíte imobOS">
          <div className="imobos-sidebar-top">
            <Link href="/" className="imobos-brand-link" aria-label="imobOS — Visão geral">
              <span className="imobos-brand-mark">
                <BrandLogoIcon />
              </span>
              {!collapsed && (
                <span className="imobos-brand-text">
                  <span className="imobos-brand-row">
                    <strong>imobOS Neural</strong>
                    <span className="imobos-version-pill">v{DESIGN_SYSTEM_VERSION}</span>
                  </span>
                  <span className="imobos-brand-domain">{DEFAULT_SUITE_ROOT_DOMAIN}</span>
                </span>
              )}
            </Link>

            <button
              type="button"
              className="imobos-icon-btn imobos-collapse-btn"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
              title={collapsed ? "Expandir menu" : "Recolher menu"}
            >
              <SidebarToggleIcon width={16} height={16} />
            </button>

            <button
              type="button"
              className="imobos-icon-btn imobos-mobile-menu-btn"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="imobos-primary-nav"
              aria-label={mobileMenuOpen ? "Fechar menu de navegação" : "Abrir menu de navegação"}
            >
              {mobileMenuOpen ? <CloseIcon width={17} height={17} /> : <MenuIcon width={17} height={17} />}
            </button>
          </div>

          <nav
            id="imobos-primary-nav"
            className={`imobos-nav ${mobileMenuOpen ? "is-mobile-open" : ""}`}
            aria-label="Módulos e áreas da suíte"
          >
            {coreItems.length > 0 && (
              <div className="imobos-nav-group">
                {!collapsed && <span className="imobos-nav-group-label">Principal</span>}
                {coreItems.map((item) => {
                  const active = pathname === item.path;
                  return (
                    <Link
                      key={item.id}
                      href={item.path}
                      className="imobos-nav-item"
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <span className="imobos-nav-icon">
                        <ModuleNavIcon id={item.id} width={17} height={17} />
                      </span>
                      {!collapsed && <span className="imobos-nav-label">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            )}

            {moduleItems.length > 0 && (
              <div className="imobos-nav-group">
                {!collapsed && (
                  <span className="imobos-nav-group-label">Operação</span>
                )}
                {moduleItems.map((item) => {
                  const href = resolveClientModuleHref(item, isLocalhost);
                  const stageNum = String(item.order - 1).padStart(2, "0");
                  return (
                    <a
                      key={item.id}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="imobos-nav-item imobos-nav-module"
                      title={`Abrir ${item.label} em nova aba`}
                    >
                      <span className="imobos-nav-icon">
                        <ModuleNavIcon id={item.id} width={17} height={17} />
                      </span>
                      {!collapsed && (
                        <>
                          <span className="imobos-nav-label">{item.label}</span>
                          <span className="imobos-nav-step">{stageNum}</span>
                        </>
                      )}
                    </a>
                  );
                })}
              </div>
            )}

            {systemItems.length > 0 && (
              <div className="imobos-nav-group">
                {!collapsed && <span className="imobos-nav-group-label">Sistema</span>}
                {systemItems.map((item) => {
                  const active = pathname === item.path;
                  return (
                    <Link
                      key={item.id}
                      href={item.path}
                      className="imobos-nav-item"
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <span className="imobos-nav-icon">
                        <ModuleNavIcon id={item.id} width={17} height={17} />
                      </span>
                      {!collapsed && <span className="imobos-nav-label">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            )}
          </nav>

          {!collapsed && (
            <div className="imobos-sidebar-footer">
              {role !== "superadmin" ? (
                <Link href="/settings" className="imobos-role-indicator" title="Alterar prévia de perfil em Configurações">
                  <ShieldIcon width={13} height={13} />
                  <span>Prévia: {ROLE_LABELS[role]}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  className="imobos-sidebar-hint"
                  onClick={() => setCmdOpen(true)}
                  aria-label="Abrir paleta de comandos"
                >
                  <span>Comandos rápidos</span>
                  <kbd className="imobos-kbd">Ctrl K</kbd>
                </button>
              )}
            </div>
          )}
        </aside>

        <div className="imobos-main">
          <header className="imobos-header">
            <div className="imobos-header-left">
              <div className="imobos-breadcrumb">
                <span className="imobos-breadcrumb-root">imobOS Neural</span>
                <span className="imobos-breadcrumb-sep" aria-hidden="true">
                  /
                </span>
                <strong className="imobos-breadcrumb-current">{routeMeta.title}</strong>
              </div>
              <span className="imobos-header-sub">{routeMeta.subtitle}</span>
            </div>

            <div className="imobos-header-right">
              <button
                type="button"
                className="imobos-cmd-trigger"
                onClick={() => setCmdOpen(true)}
                aria-label="Abrir paleta de comandos (Ctrl+K)"
              >
                <SearchIcon width={14} height={14} />
                <span className="imobos-cmd-trigger-text">Buscar na suíte...</span>
                <kbd className="imobos-kbd">Ctrl K</kbd>
              </button>

              <span className="imobos-domain-pill" title="Domínio raiz oficial da suíte">
                <GlobeIcon width={13} height={13} />
                <span className="imobos-mono">{DEFAULT_SUITE_ROOT_DOMAIN}</span>
              </span>

              {authUser && (
                <button
                  type="button"
                  className="imobos-theme-btn"
                  onClick={() => void handleLogout()}
                  title={`Sessão ativa: ${authUser.email} — clicar para sair`}
                >
                  <span className="imobos-mono" style={{ fontSize: "0.72rem" }}>
                    {authUser.email}
                  </span>
                  <span className="imobos-theme-btn-label">Sair</span>
                </button>
              )}

              <div
                className="imobos-theme-segment"
                role="group"
                aria-label="Preferência de tema"
              >
                {THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`imobos-theme-btn ${active ? "is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() => applyTheme(opt.value)}
                      title={`Tema ${opt.label}`}
                    >
                      {opt.value === "dark" ? (
                        <MoonIcon width={14} height={14} />
                      ) : opt.value === "light" ? (
                        <SunIcon width={14} height={14} />
                      ) : (
                        <MonitorIcon width={14} height={14} />
                      )}
                      <span className="imobos-theme-btn-label">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </header>

          <main id="conteudo-principal" className="imobos-content">
            <div className="imobos-content-inner">{children}</div>
          </main>
        </div>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        navItems={navItems}
        onApplyTheme={applyTheme}
      />
    </>
  );
}
