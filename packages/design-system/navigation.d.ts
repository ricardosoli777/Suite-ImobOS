/*
 * imobOS Design System — Declarações TypeScript de navegação e tokens
 * Versão canônica: 0.2
 * Fonte: tokens.json (SHA-256: c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da)
 * Arquivo gerado por `node scripts/build-tokens.mjs`. Não edite manualmente.
 */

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
