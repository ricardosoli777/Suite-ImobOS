/*
 * imobOS Design System — Metadados de navegação e tokens (ESM)
 * Versão canônica: 0.2
 * Fonte: tokens.json (SHA-256: c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da)
 * Arquivo gerado por `node scripts/build-tokens.mjs`. Não edite manualmente.
 */

export const DESIGN_SYSTEM_VERSION = "0.2";
export const SUITE_ROOT_DOMAIN = "imobos.win";
export const TOKENS_SOURCE_SHA256 = "c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da";

export const MODULE_ACCENTS = Object.freeze({
  "studio": "#ec4899",
  "ads": "#f97316",
  "dmflow": "#a855f7",
  "klead": "#3b82f6",
  "ofertaAtiva": "#22c55e"
});

export const THEME_TOKENS = Object.freeze({
  "dark": {
    "background": "#17120f",
    "surface": "#211c19",
    "border": "#3d342f",
    "text": "#faf7f5",
    "muted": "#b8afa8",
    "primary": "#ff9a63",
    "onPrimary": "#17120f"
  },
  "light": {
    "background": "#faf8f6",
    "surface": "#ffffff",
    "border": "#ded8d3",
    "text": "#17120f",
    "muted": "#59524d",
    "primary": "#b7440b",
    "onPrimary": "#ffffff"
  }
});

export const NAVIGATION_ITEMS = Object.freeze([
  {
    "order": 1,
    "id": "overview",
    "label": "Visão geral",
    "description": "Painel central da suíte imobOS",
    "module": "core",
    "subdomain": null,
    "path": "/",
    "accentKey": null,
    "accent": null,
    "category": "core",
    "url": "https://imobos.win/"
  },
  {
    "order": 2,
    "id": "studio",
    "label": "Conteúdo",
    "description": "Estúdio criativo de vídeo, cortes e artes",
    "module": "studio",
    "subdomain": "studio",
    "path": "/",
    "accentKey": "studio",
    "accent": "#ec4899",
    "category": "module",
    "url": "https://studio.imobos.win/"
  },
  {
    "order": 3,
    "id": "ads",
    "label": "Anúncios",
    "description": "Análise, KPIs e gestão de campanhas (Madison)",
    "module": "madison",
    "subdomain": "ads",
    "path": "/",
    "accentKey": "ads",
    "accent": "#f97316",
    "category": "module",
    "url": "https://ads.imobos.win/"
  },
  {
    "order": 4,
    "id": "dmflow",
    "label": "Automação",
    "description": "Fluxos, gatilhos e atendimento automatizado",
    "module": "dmflow",
    "subdomain": "dmflow",
    "path": "/",
    "accentKey": "dmflow",
    "accent": "#a855f7",
    "category": "module",
    "url": "https://dmflow.imobos.win/"
  },
  {
    "order": 5,
    "id": "klead",
    "label": "CRM",
    "description": "Inbox, funil, roleta e atendimento SDR",
    "module": "klead",
    "subdomain": "crm",
    "path": "/",
    "accentKey": "klead",
    "accent": "#3b82f6",
    "category": "module",
    "url": "https://crm.imobos.win/"
  },
  {
    "order": 6,
    "id": "oferta-ativa",
    "label": "Prospecção",
    "description": "Discagem e atendimento telefônico ativo",
    "module": "oferta-ativa",
    "subdomain": "oferta",
    "path": "/",
    "accentKey": "ofertaAtiva",
    "accent": "#22c55e",
    "category": "module",
    "url": "https://oferta.imobos.win/"
  },
  {
    "order": 7,
    "id": "connections",
    "label": "Conexões",
    "description": "Referências de integrações e provedores autorizados",
    "module": "core",
    "subdomain": null,
    "path": "/connections",
    "accentKey": null,
    "accent": null,
    "category": "system",
    "url": "https://imobos.win/connections"
  },
  {
    "order": 8,
    "id": "settings",
    "label": "Configurações",
    "description": "Preferências da suíte, tema e administração",
    "module": "core",
    "subdomain": null,
    "path": "/settings",
    "accentKey": null,
    "accent": null,
    "category": "system",
    "url": "https://imobos.win/settings"
  }
]);
