#!/usr/bin/env node
/**
 * Gerador determinístico das exportações v0.2 do Design System imobOS.
 * Fonte canônica: packages/design-system/tokens.json (somente leitura).
 * Zero dependências externas — usa apenas módulos nativos do Node.js.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = dirname(__dirname);
const tokensPath = join(pkgRoot, "tokens.json");
const adaptersDir = join(pkgRoot, "adapters");

const rawTokensBuf = readFileSync(tokensPath);
const sourceSha256 = createHash("sha256").update(rawTokensBuf).digest("hex");
const tokens = JSON.parse(rawTokensBuf.toString("utf8"));

const VERSION = String(tokens.version);
const EXPECTED_NAV_ORDER = [
  "overview",
  "studio",
  "ads",
  "dmflow",
  "klead",
  "oferta-ativa",
  "connections",
  "settings",
];

if (
  !Array.isArray(tokens.navigation) ||
  tokens.navigation.length !== EXPECTED_NAV_ORDER.length ||
  tokens.navigation.some((id, idx) => id !== EXPECTED_NAV_ORDER[idx])
) {
  throw new Error(
    `Ordem de navegação em tokens.json divergiu do esperado: ${JSON.stringify(tokens.navigation)}`
  );
}

/** Converte `#RRGGBB` para tripleta HSL no formato `"H S% L%"` (Tailwind/shadcn). */
function hexToHslTriplet(hex) {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Cor hexadecimal inválida: ${hex}`);
  }
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  const hDeg = Number((h * 360).toFixed(1));
  const sPct = Number((s * 100).toFixed(1));
  const lPct = Number((l * 100).toFixed(1));
  return `${hDeg} ${sPct}% ${lPct}%`;
}

function headerCss(title) {
  return [
    "/*",
    ` * imobOS Design System — ${title}`,
    ` * Versão canônica: ${VERSION}`,
    ` * Fonte: tokens.json (SHA-256: ${sourceSha256})`,
    " * Arquivo gerado por `node scripts/build-tokens.mjs`. Não edite manualmente.",
    " */",
    "",
  ].join("\n");
}

function headerJs(title) {
  return [
    "/*",
    ` * imobOS Design System — ${title}`,
    ` * Versão canônica: ${VERSION}`,
    ` * Fonte: tokens.json (SHA-256: ${sourceSha256})`,
    " * Arquivo gerado por `node scripts/build-tokens.mjs`. Não edite manualmente.",
    " */",
    "",
  ].join("\n");
}

function writeLf(filePath, content) {
  const normalized = content.replace(/\r\n/g, "\n").replace(/\n*$/, "\n");
  writeFileSync(filePath, normalized, "utf8");
}

const light = tokens.theme.light;
const dark = tokens.theme.dark;
const accents = tokens.moduleAccent;
const spacing = tokens.spacing;
const radius = tokens.radius;

const hsl = {
  light: Object.fromEntries(Object.entries(light).map(([k, v]) => [k, hexToHslTriplet(v)])),
  dark: Object.fromEntries(Object.entries(dark).map(([k, v]) => [k, hexToHslTriplet(v)])),
  moduleAccent: Object.fromEntries(
    Object.entries(accents).map(([k, v]) => [k, hexToHslTriplet(v)])
  ),
};

const NAV_META = {
  overview: {
    id: "overview",
    label: "Visão geral",
    description: "Painel central da suíte imobOS",
    module: "core",
    subdomain: null,
    path: "/",
    accentKey: null,
    accent: null,
    category: "core",
  },
  studio: {
    id: "studio",
    label: "Conteúdo",
    description: "Estúdio criativo de vídeo, cortes e artes",
    module: "studio",
    subdomain: "studio",
    path: "/",
    accentKey: "studio",
    accent: accents.studio,
    category: "module",
  },
  ads: {
    id: "ads",
    label: "Anúncios",
    description: "Análise, KPIs e gestão de campanhas (Madison)",
    module: "madison",
    subdomain: "ads",
    path: "/",
    accentKey: "ads",
    accent: accents.ads,
    category: "module",
  },
  dmflow: {
    id: "dmflow",
    label: "Automação",
    description: "Fluxos, gatilhos e atendimento automatizado",
    module: "dmflow",
    subdomain: "dmflow",
    path: "/",
    accentKey: "dmflow",
    accent: accents.dmflow,
    category: "module",
  },
  klead: {
    id: "klead",
    label: "CRM",
    description: "Inbox, funil, roleta e atendimento SDR",
    module: "klead",
    subdomain: "crm",
    path: "/",
    accentKey: "klead",
    accent: accents.klead,
    category: "module",
  },
  "oferta-ativa": {
    id: "oferta-ativa",
    label: "Prospecção",
    description: "Discagem e atendimento telefônico ativo",
    module: "oferta-ativa",
    subdomain: "oferta",
    path: "/",
    accentKey: "ofertaAtiva",
    accent: accents.ofertaAtiva,
    category: "module",
  },
  connections: {
    id: "connections",
    label: "Conexões",
    description: "Referências de integrações e provedores autorizados",
    module: "core",
    subdomain: null,
    path: "/connections",
    accentKey: null,
    accent: null,
    category: "system",
  },
  settings: {
    id: "settings",
    label: "Configurações",
    description: "Preferências da suíte, tema e administração",
    module: "core",
    subdomain: null,
    path: "/settings",
    accentKey: null,
    accent: null,
    category: "system",
  },
};

const SUITE_ROOT_DOMAIN = "imobos.win";

const navigationItems = tokens.navigation.map((id, index) => {
  const meta = NAV_META[id];
  const url = meta.subdomain
    ? `https://${meta.subdomain}.${SUITE_ROOT_DOMAIN}${meta.path}`
    : `https://${SUITE_ROOT_DOMAIN}${meta.path}`;
  return {
    order: index + 1,
    ...meta,
    url,
  };
});

// ── 1. tokens.css ────────────────────────────────────────────────────────────
const tokensCss = `${headerCss("Tokens semânticos canônicos")}
:root,
[data-imobos-theme="light"] {
  color-scheme: light;

  /* Tipografia */
  --imobos-font-sans: ${tokens.typography.fontFamily};

  /* Espaçamento */
  --imobos-space-xs: ${spacing.xs}px;
  --imobos-space-sm: ${spacing.sm}px;
  --imobos-space-md: ${spacing.md}px;
  --imobos-space-lg: ${spacing.lg}px;
  --imobos-space-xl: ${spacing.xl}px;

  /* Raios */
  --imobos-radius-sm: ${radius.sm}px;
  --imobos-radius-md: ${radius.md}px;
  --imobos-radius-lg: ${radius.lg}px;

  /* Acentos secundários de módulo (sempre acompanhados de rótulo/ícone) */
  --imobos-accent-studio: ${accents.studio};
  --imobos-accent-ads: ${accents.ads};
  --imobos-accent-dmflow: ${accents.dmflow};
  --imobos-accent-klead: ${accents.klead};
  --imobos-accent-oferta-ativa: ${accents.ofertaAtiva};

  /* Superfícies e cores semânticas — tema claro */
  --imobos-bg: ${light.background};
  --imobos-surface: ${light.surface};
  --imobos-border: ${light.border};
  --imobos-text: ${light.text};
  --imobos-muted: ${light.muted};
  --imobos-primary: ${light.primary};
  --imobos-on-primary: ${light.onPrimary};

  /* Foco derivado do token primary (sem nova paleta) */
  --imobos-focus-ring: 0 0 0 3px color-mix(in srgb, var(--imobos-primary) 35%, transparent);
}

[data-imobos-theme="dark"],
.dark {
  color-scheme: dark;

  /* Superfícies e cores semânticas — tema escuro */
  --imobos-bg: ${dark.background};
  --imobos-surface: ${dark.surface};
  --imobos-border: ${dark.border};
  --imobos-text: ${dark.text};
  --imobos-muted: ${dark.muted};
  --imobos-primary: ${dark.primary};
  --imobos-on-primary: ${dark.onPrimary};

  --imobos-focus-ring: 0 0 0 3px color-mix(in srgb, var(--imobos-primary) 40%, transparent);
}

@media (prefers-color-scheme: dark) {
  [data-imobos-theme="system"] {
    color-scheme: dark;
    --imobos-bg: ${dark.background};
    --imobos-surface: ${dark.surface};
    --imobos-border: ${dark.border};
    --imobos-text: ${dark.text};
    --imobos-muted: ${dark.muted};
    --imobos-primary: ${dark.primary};
    --imobos-on-primary: ${dark.onPrimary};
    --imobos-focus-ring: 0 0 0 3px color-mix(in srgb, var(--imobos-primary) 40%, transparent);
  }
}

/* Acessibilidade: foco visível consistente por teclado */
:where(a, button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])):focus-visible {
  outline: 2px solid var(--imobos-primary);
  outline-offset: 2px;
}

/* Acessibilidade: respeitar preferência de movimento reduzido */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
`;

// ── 2. metadata.json ─────────────────────────────────────────────────────────
const metadata = {
  schemaVersion: "1.0.0",
  name: "@imobos/design-system",
  version: VERSION,
  rootDomain: SUITE_ROOT_DOMAIN,
  sourceFile: "tokens.json",
  sourceSha256,
  primaryLanguage: "pt-BR",
  generatedBy: "scripts/build-tokens.mjs",
  status: tokens.status,
  tokens: {
    typography: tokens.typography,
    theme: tokens.theme,
    moduleAccent: tokens.moduleAccent,
    spacing: tokens.spacing,
    radius: tokens.radius,
    hsl,
  },
  navigation: navigationItems,
  adapters: [
    { id: "core", file: "adapters/core.css", runtime: "Dashboard raiz (apps/core)" },
    { id: "klead", file: "adapters/klead.css", runtime: "React 19 / Next.js / Tailwind 4 (--wz-*)" },
    { id: "dmflow", file: "adapters/dmflow.css", runtime: "React 18 / Tailwind 3 / Radix (HSL)" },
    { id: "madison", file: "adapters/madison.css", runtime: "Next 16 / tokens product/legacy (HSL)" },
    { id: "studio", file: "adapters/studio.css", runtime: "HTML/CSS estático (chrome sem alterar canvas)" },
    { id: "oferta-ativa", file: "adapters/oferta-ativa.css", runtime: "HTML/CSS estático (sem React, preserva SIP)" },
  ],
};

// ── 3. navigation.js + navigation.d.ts ───────────────────────────────────────
const navigationJs = `${headerJs("Metadados de navegação e tokens (ESM)")}
export const DESIGN_SYSTEM_VERSION = ${JSON.stringify(VERSION)};
export const SUITE_ROOT_DOMAIN = ${JSON.stringify(SUITE_ROOT_DOMAIN)};
export const TOKENS_SOURCE_SHA256 = ${JSON.stringify(sourceSha256)};

export const MODULE_ACCENTS = Object.freeze(${JSON.stringify(accents, null, 2)});

export const THEME_TOKENS = Object.freeze(${JSON.stringify(tokens.theme, null, 2)});

export const NAVIGATION_ITEMS = Object.freeze(${JSON.stringify(navigationItems, null, 2)});
`;

const navigationDts = `${headerJs("Declarações TypeScript de navegação e tokens")}
export declare const DESIGN_SYSTEM_VERSION: "0.2";
export declare const SUITE_ROOT_DOMAIN: "imobos.win";
export declare const TOKENS_SOURCE_SHA256: string;

export interface ImobOSThemeColors {
  readonly background: string;
  readonly surface: string;
  readonly border: string;
  readonly text: string;
  readonly muted: string;
  readonly primary: string;
  readonly onPrimary: string;
}

export interface ImobOSModuleAccents {
  readonly studio: string;
  readonly ads: string;
  readonly dmflow: string;
  readonly klead: string;
  readonly ofertaAtiva: string;
}

export type ImobOSNavigationId =
  | "overview"
  | "studio"
  | "ads"
  | "dmflow"
  | "klead"
  | "oferta-ativa"
  | "connections"
  | "settings";

export interface ImobOSNavigationItem {
  readonly order: number;
  readonly id: ImobOSNavigationId;
  readonly label: string;
  readonly description: string;
  readonly module: string;
  readonly subdomain: string | null;
  readonly path: string;
  readonly url: string;
  readonly accentKey: keyof ImobOSModuleAccents | null;
  readonly accent: string | null;
  readonly category: "core" | "module" | "system";
}

export declare const MODULE_ACCENTS: Readonly<ImobOSModuleAccents>;
export declare const THEME_TOKENS: Readonly<{
  readonly dark: Readonly<ImobOSThemeColors>;
  readonly light: Readonly<ImobOSThemeColors>;
}>;
export declare const NAVIGATION_ITEMS: ReadonlyArray<Readonly<ImobOSNavigationItem>>;
`;

// ── 4. Adaptadores opt-in por aplicativo ─────────────────────────────────────
mkdirSync(adaptersDir, { recursive: true });

const adapterKlead = `${headerCss("Adaptador opt-in para KLEAD (--wz-* / Tailwind 4)")}
html[data-imobos-adapter="klead"] {
  --imobos-module-accent: var(--imobos-accent-klead);
  --wz-bg: var(--imobos-bg);
  --wz-surface: var(--imobos-surface);
  --wz-surface2: var(--imobos-border);
  --wz-border: var(--imobos-border);
  --wz-text: var(--imobos-text);
  --wz-text2: var(--imobos-muted);
  --wz-green: var(--imobos-primary);
  --background: var(--imobos-bg);
  --foreground: var(--imobos-text);
}
`;

const adapterDmflow = `${headerCss("Adaptador opt-in para DMFlow (HSL / Tailwind 3 / React 18)")}
html[data-imobos-adapter="dmflow"],
html[data-imobos-adapter="dmflow"][data-imobos-theme="light"] {
  --imobos-module-accent: var(--imobos-accent-dmflow);
  --background: ${hsl.light.background};
  --foreground: ${hsl.light.text};
  --card: ${hsl.light.surface};
  --card-foreground: ${hsl.light.text};
  --border: ${hsl.light.border};
  --muted: ${hsl.light.surface};
  --muted-foreground: ${hsl.light.muted};
  --primary: ${hsl.light.primary};
  --primary-foreground: ${hsl.light.onPrimary};
  --radius: ${radius.lg}px;
}

html.dark[data-imobos-adapter="dmflow"],
html[data-imobos-adapter="dmflow"][data-imobos-theme="dark"] {
  --background: ${hsl.dark.background};
  --foreground: ${hsl.dark.text};
  --card: ${hsl.dark.surface};
  --card-foreground: ${hsl.dark.text};
  --border: ${hsl.dark.border};
  --muted: ${hsl.dark.surface};
  --muted-foreground: ${hsl.dark.muted};
  --primary: ${hsl.dark.primary};
  --primary-foreground: ${hsl.dark.onPrimary};
}
`;

const adapterMadison = `${headerCss("Adaptador opt-in para Madison (HSL / seletor product-legacy)")}
@layer base {
  html[data-imobos-adapter="madison"],
  html[data-imobos-adapter="madison"][data-imobos-theme="light"] {
    --imobos-module-accent: var(--imobos-accent-ads);
    --background: ${hsl.light.background};
    --foreground: ${hsl.light.text};
    --card: ${hsl.light.surface};
    --card-foreground: ${hsl.light.text};
    --popover: ${hsl.light.surface};
    --popover-foreground: ${hsl.light.text};
    --border: ${hsl.light.border};
    --input: ${hsl.light.border};
    --muted-foreground: ${hsl.light.muted};
    --primary: ${hsl.light.primary};
    --primary-foreground: ${hsl.light.onPrimary};
    --ring: ${hsl.light.primary};
    --sidebar-background: ${hsl.light.surface};
    --sidebar-foreground: ${hsl.light.text};
    --sidebar-border: ${hsl.light.border};
    --sidebar-ring: ${hsl.light.primary};
    --radius: ${radius.md}px;
  }

  html.dark[data-imobos-adapter="madison"],
  html[data-imobos-adapter="madison"][data-imobos-theme="dark"] {
    --background: ${hsl.dark.background};
    --foreground: ${hsl.dark.text};
    --card: ${hsl.dark.surface};
    --card-foreground: ${hsl.dark.text};
    --popover: ${hsl.dark.surface};
    --popover-foreground: ${hsl.dark.text};
    --border: ${hsl.dark.border};
    --input: ${hsl.dark.border};
    --muted-foreground: ${hsl.dark.muted};
    --primary: ${hsl.dark.primary};
    --primary-foreground: ${hsl.dark.onPrimary};
    --ring: ${hsl.dark.primary};
    --sidebar-background: ${hsl.dark.surface};
    --sidebar-foreground: ${hsl.dark.text};
    --sidebar-border: ${hsl.dark.border};
    --sidebar-ring: ${hsl.dark.primary};
  }
}
`;

const adapterStudio = `${headerCss("Adaptador opt-in para Studio (interface/chrome sem alterar canvas/WebGL)")}
html[data-imobos-adapter="studio"] {
  --imobos-module-accent: var(--imobos-accent-studio);
  --fundo: var(--imobos-bg);
  --painel: var(--imobos-surface);
  --painel-2: var(--imobos-surface);
  --linha: var(--imobos-border);
  --texto: var(--imobos-text);
  --texto-2: var(--imobos-muted);
  --texto-3: var(--imobos-muted);
  --verde: var(--imobos-primary);
  --verde-2: var(--imobos-primary);
  --canto-p: var(--imobos-radius-md);
  --canto-m: var(--imobos-radius-lg);
}

html[data-imobos-adapter="studio"] body {
  background: var(--imobos-bg);
  color: var(--imobos-text);
}

html[data-imobos-adapter="studio"] .lateral {
  background: var(--imobos-surface);
  border-right-color: var(--imobos-border);
}
`;

const adapterOfertaAtiva = `${headerCss("Adaptador opt-in leve para Oferta Ativa (HTML estático, preserva SIP/WebRTC)")}
html[data-imobos-adapter="oferta-ativa"] {
  --imobos-module-accent: var(--imobos-accent-oferta-ativa);
  --bg: var(--imobos-bg);
  --surface: var(--imobos-surface);
  --border: var(--imobos-border);
  --text: var(--imobos-text);
  --muted: var(--imobos-muted);
  --accent: var(--imobos-primary);
  --radius: var(--imobos-radius-lg);
  --font-sans: var(--imobos-font-sans);
  --focus-ring: var(--imobos-focus-ring);
}
`;

const adapterCore = `${headerCss("Adaptador base da casca do dashboard raiz (apps/core)")}
html[data-imobos-adapter="core"] body {
  margin: 0;
  font-family: var(--imobos-font-sans);
  background: var(--imobos-bg);
  color: var(--imobos-text);
  min-height: 100vh;
}

.imobos-shell {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  min-height: 100vh;
  background: var(--imobos-bg);
  color: var(--imobos-text);
}

.imobos-sidebar {
  display: flex;
  flex-direction: column;
  gap: var(--imobos-space-md);
  padding: var(--imobos-space-lg) var(--imobos-space-md);
  background: var(--imobos-surface);
  border-right: 1px solid var(--imobos-border);
}

.imobos-nav {
  display: flex;
  flex-direction: column;
  gap: var(--imobos-space-xs);
}

.imobos-nav-item {
  display: flex;
  align-items: center;
  gap: var(--imobos-space-sm);
  padding: var(--imobos-space-sm) var(--imobos-space-md);
  border: 1px solid transparent;
  border-radius: var(--imobos-radius-md);
  color: var(--imobos-text);
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
}

.imobos-nav-item:hover {
  border-color: var(--imobos-border);
  background: var(--imobos-bg);
}

.imobos-nav-item[aria-current="page"] {
  background: var(--imobos-primary);
  color: var(--imobos-on-primary);
  border-color: var(--imobos-primary);
}

.imobos-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: 0 0 auto;
  background: var(--imobos-item-accent, var(--imobos-muted));
}

.imobos-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.imobos-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--imobos-space-md);
  padding: var(--imobos-space-md) var(--imobos-space-lg);
  background: var(--imobos-surface);
  border-bottom: 1px solid var(--imobos-border);
}

.imobos-content {
  padding: var(--imobos-space-lg);
  display: flex;
  flex-direction: column;
  gap: var(--imobos-space-lg);
}

.imobos-card {
  background: var(--imobos-surface);
  border: 1px solid var(--imobos-border);
  border-radius: var(--imobos-radius-lg);
  padding: var(--imobos-space-md);
}

.imobos-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--imobos-space-sm);
  padding: var(--imobos-space-sm) var(--imobos-space-md);
  border-radius: var(--imobos-radius-md);
  border: 1px solid var(--imobos-border);
  background: var(--imobos-surface);
  color: var(--imobos-text);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.imobos-btn-primary {
  background: var(--imobos-primary);
  color: var(--imobos-on-primary);
  border-color: var(--imobos-primary);
}

.imobos-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--imobos-space-xs);
  padding: 2px var(--imobos-space-sm);
  border-radius: 999px;
  border: 1px solid var(--imobos-border);
  background: var(--imobos-bg);
  color: var(--imobos-text);
  font-size: 12px;
  font-weight: 600;
}

@media (max-width: 860px) {
  .imobos-shell {
    grid-template-columns: 1fr;
  }

  .imobos-sidebar {
    border-right: none;
    border-bottom: 1px solid var(--imobos-border);
  }
}
`;

writeLf(join(pkgRoot, "tokens.css"), tokensCss);
writeLf(join(pkgRoot, "metadata.json"), JSON.stringify(metadata, null, 2));
writeLf(join(pkgRoot, "navigation.js"), navigationJs);
writeLf(join(pkgRoot, "navigation.d.ts"), navigationDts);
writeLf(join(adaptersDir, "klead.css"), adapterKlead);
writeLf(join(adaptersDir, "dmflow.css"), adapterDmflow);
writeLf(join(adaptersDir, "madison.css"), adapterMadison);
writeLf(join(adaptersDir, "studio.css"), adapterStudio);
writeLf(join(adaptersDir, "oferta-ativa.css"), adapterOfertaAtiva);
writeLf(join(adaptersDir, "core.css"), adapterCore);

console.log(`Design System v${VERSION} gerado com sucesso (SHA-256 fonte: ${sourceSha256}).`);
