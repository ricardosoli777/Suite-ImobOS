"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CONNECTION_REFERENCES,
  type SuiteModuleItem,
} from "@/lib/module-registry";
import { resolveClientModuleHref, useIsLocalhost } from "@/lib/module-links";
import {
  ArrowRightIcon,
  ModuleNavIcon,
  MonitorIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
} from "@/components/SuiteIcons";

export type ThemePref = "light" | "dark" | "system";

interface CommandEntry {
  id: string;
  group: "Navegação & Módulos" | "Conexões da Suíte" | "Aparência";
  label: string;
  subtitle: string;
  keywords: string;
  external?: boolean;
  navId?: SuiteModuleItem["id"];
  themeValue?: ThemePref;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  navItems: readonly SuiteModuleItem[];
  onApplyTheme: (pref: ThemePref) => void;
}

export function CommandPalette({
  open,
  onClose,
  navItems,
  onApplyTheme,
}: CommandPaletteProps) {
  const router = useRouter();
  const isLocalhost = useIsLocalhost();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo<CommandEntry[]>(() => {
    const navEntries: CommandEntry[] = navItems.map((item) => {
      const href = resolveClientModuleHref(item, isLocalhost);
      return {
        id: `nav-${item.id}`,
        group: "Navegação & Módulos",
        label: item.label,
        subtitle: item.description,
        keywords: `${item.label} ${item.id} ${item.module} ${item.description}`.toLowerCase(),
        external: Boolean(item.subdomain),
        navId: item.id,
        onSelect: () => {
          onClose();
          if (item.subdomain) {
            window.location.assign(href);
          } else {
            router.push(item.path);
          }
        },
      };
    });

    const connEntries: CommandEntry[] = CONNECTION_REFERENCES.map((ref) => ({
      id: `conn-${ref.id}`,
      group: "Conexões da Suíte",
      label: ref.label,
      subtitle: `${ref.module} · ${ref.notes}`,
      keywords: `${ref.label} ${ref.module} ${ref.notes} conexões integração`.toLowerCase(),
      navId: "connections",
      onSelect: () => {
        onClose();
        router.push("/connections");
      },
    }));

    const themeEntries: CommandEntry[] = [
      {
        id: "theme-dark",
        group: "Aparência",
        label: "Ativar tema Escuro",
        subtitle: "Superfícies escuras de precisão (tokens oficiais v0.2)",
        keywords: "tema escuro dark mode noite".toLowerCase(),
        themeValue: "dark",
        onSelect: () => {
          onApplyTheme("dark");
          onClose();
        },
      },
      {
        id: "theme-light",
        group: "Aparência",
        label: "Ativar tema Claro",
        subtitle: "Superfícies claras de alto contraste",
        keywords: "tema claro light mode dia".toLowerCase(),
        themeValue: "light",
        onSelect: () => {
          onApplyTheme("light");
          onClose();
        },
      },
      {
        id: "theme-system",
        group: "Aparência",
        label: "Usar tema do Sistema",
        subtitle: "Sincroniza automaticamente com a preferência do SO",
        keywords: "tema sistema auto preferências".toLowerCase(),
        themeValue: "system",
        onSelect: () => {
          onApplyTheme("system");
          onClose();
        },
      },
    ];

    return [...navEntries, ...connEntries, ...themeEntries];
  }, [isLocalhost, navItems, onApplyTheme, onClose, router]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.keywords.includes(q));
  }, [entries, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  const grouped = filtered.reduce<Record<string, CommandEntry[]>>((acc, item) => {
    (acc[item.group] ||= []).push(item);
    return acc;
  }, {});

  let flatCursor = -1;

  return (
    <div
      className="imobos-cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Paleta de comandos do imobOS"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="imobos-cmd-modal">
        <div className="imobos-cmd-input-row">
          <SearchIcon width={17} height={17} className="imobos-cmd-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="imobos-cmd-input"
            placeholder="Ir para módulo, conexão ou alterar tema..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filtrar comandos da suíte"
          />
          <kbd className="imobos-kbd">ESC</kbd>
        </div>

        <div className="imobos-cmd-list" role="listbox">
          {filtered.length === 0 ? (
            <div className="imobos-cmd-empty">
              Nenhum comando encontrado para <strong>“{query}”</strong>.
            </div>
          ) : (
            Object.entries(grouped).map(([groupName, groupItems]) => (
              <div key={groupName} className="imobos-cmd-group">
                <div className="imobos-cmd-group-title">{groupName}</div>
                {groupItems.map((entry) => {
                  flatCursor += 1;
                  const idx = flatCursor;
                  const isActive = idx === activeIndex;

                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={`imobos-cmd-item ${isActive ? "is-active" : ""}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={entry.onSelect}
                    >
                      <span className="imobos-cmd-item-icon">
                        {entry.navId ? (
                          <ModuleNavIcon id={entry.navId} width={16} height={16} />
                        ) : entry.themeValue === "dark" ? (
                          <MoonIcon width={16} height={16} />
                        ) : entry.themeValue === "light" ? (
                          <SunIcon width={16} height={16} />
                        ) : (
                          <MonitorIcon width={16} height={16} />
                        )}
                      </span>
                      <span className="imobos-cmd-item-body">
                        <span className="imobos-cmd-item-label">{entry.label}</span>
                        <span className="imobos-cmd-item-sub">{entry.subtitle}</span>
                      </span>
                      {entry.external && (
                        <ArrowRightIcon width={14} height={14} className="imobos-cmd-item-arrow" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="imobos-cmd-footer">
          <span>
            <kbd className="imobos-kbd">↑</kbd> <kbd className="imobos-kbd">↓</kbd> navegar
          </span>
          <span>
            <kbd className="imobos-kbd">Enter</kbd> abrir
          </span>
          <span>
            <kbd className="imobos-kbd">Ctrl</kbd>+<kbd className="imobos-kbd">K</kbd> atalho global
          </span>
        </div>
      </div>
    </div>
  );
}
