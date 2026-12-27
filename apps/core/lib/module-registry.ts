/**
 * Registro oficial de módulos e navegação do imobOS Core (MP-062).
 * Espelha a ordem canônica de packages/design-system/metadata.json (v0.2).
 * Nunca contém métricas fictícias nem usa iframes permanentes.
 */

export type SuiteRole = "superadmin" | "admin" | "manager" | "agent";

export type SuiteHealthStatus = "unverified";

export type SuiteNavigationId =
  | "overview"
  | "studio"
  | "ads"
  | "dmflow"
  | "klead"
  | "oferta-ativa"
  | "connections"
  | "settings";

export interface SuiteModuleItem {
  readonly order: number;
  readonly id: SuiteNavigationId;
  readonly label: string;
  readonly description: string;
  readonly module: string;
  readonly subdomain: string | null;
  readonly path: string;
  readonly accent: string | null;
  readonly category: "core" | "module" | "system";
  readonly rolesAllowed: readonly SuiteRole[];
  readonly healthStatus: SuiteHealthStatus;
}

export const DESIGN_SYSTEM_VERSION = "0.2";
export const DESIGN_SYSTEM_TOKENS_SHA256 =
  "c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da";

export const DEFAULT_SUITE_ROOT_DOMAIN =
  (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_SUITE_ROOT_DOMAIN?.trim()) ||
  "imobos.local";

export const SUITE_NAVIGATION: readonly SuiteModuleItem[] = Object.freeze([
  {
    order: 1,
    id: "overview",
    label: "Visão geral",
    description: "Painel central da suíte imobOS",
    module: "core",
    subdomain: null,
    path: "/",
    accent: null,
    category: "core",
    rolesAllowed: ["superadmin", "admin", "manager", "agent"],
    healthStatus: "unverified",
  },
  {
    order: 2,
    id: "studio",
    label: "Conteúdo",
    description: "Estúdio criativo de vídeo, cortes e artes",
    module: "studio",
    subdomain: "studio",
    path: "/",
    accent: "#ec4899",
    category: "module",
    rolesAllowed: ["superadmin", "admin", "manager"],
    healthStatus: "unverified",
  },
  {
    order: 3,
    id: "ads",
    label: "Anúncios",
    description: "Análise, KPIs e gestão de campanhas (Madison)",
    module: "madison",
    subdomain: "ads",
    path: "/",
    accent: "#f97316",
    category: "module",
    rolesAllowed: ["superadmin", "admin", "manager"],
    healthStatus: "unverified",
  },
  {
    order: 4,
    id: "dmflow",
    label: "Automação",
    description: "Fluxos, gatilhos e atendimento automatizado",
    module: "dmflow",
    subdomain: "dmflow",
    path: "/",
    accent: "#a855f7",
    category: "module",
    rolesAllowed: ["superadmin", "admin", "manager"],
    healthStatus: "unverified",
  },
  {
    order: 5,
    id: "klead",
    label: "CRM",
    description: "Inbox, funil, roleta e atendimento SDR",
    module: "klead",
    subdomain: "crm",
    path: "/",
    accent: "#3b82f6",
    category: "module",
    rolesAllowed: ["superadmin", "admin", "manager", "agent"],
    healthStatus: "unverified",
  },
  {
    order: 6,
    id: "oferta-ativa",
    label: "Prospecção",
    description: "Discagem e atendimento telefônico ativo",
    module: "oferta-ativa",
    subdomain: "oferta",
    path: "/",
    accent: "#22c55e",
    category: "module",
    rolesAllowed: ["superadmin", "admin", "manager", "agent"],
    healthStatus: "unverified",
  },
  {
    order: 7,
    id: "connections",
    label: "Conexões",
    description: "Referências de integrações e provedores autorizados",
    module: "core",
    subdomain: null,
    path: "/connections",
    accent: null,
    category: "system",
    rolesAllowed: ["superadmin", "admin"],
    healthStatus: "unverified",
  },
  {
    order: 8,
    id: "settings",
    label: "Configurações",
    description: "Preferências da suíte, tema e administração",
    module: "core",
    subdomain: null,
    path: "/settings",
    accent: null,
    category: "system",
    rolesAllowed: ["superadmin", "admin"],
    healthStatus: "unverified",
  },
]);

export const SUITE_MODULES: readonly SuiteModuleItem[] = Object.freeze(
  SUITE_NAVIGATION.filter((item) => item.category === "module")
);

export function normalizeRootDomain(rootDomain: string): string {
  const cleaned = rootDomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return cleaned || "imobos.local";
}

export function resolveModuleUrl(
  item: SuiteModuleItem,
  rootDomain: string = DEFAULT_SUITE_ROOT_DOMAIN
): string {
  if (!item.subdomain) return item.path;
  const domain = normalizeRootDomain(rootDomain);
  const scheme = domain.endsWith(".local") || domain.startsWith("localhost") ? "http" : "https";
  return `${scheme}://${item.subdomain}.${domain}${item.path}`;
}

export function filterNavigationByRole(role: SuiteRole): SuiteModuleItem[] {
  return SUITE_NAVIGATION.filter((item) => item.rolesAllowed.includes(role));
}

export interface SuiteConnectionRef {
  readonly id: string;
  readonly label: string;
  readonly module: string;
  readonly notes: string;
  readonly status: "unverified";
}

export const CONNECTION_REFERENCES: readonly SuiteConnectionRef[] = Object.freeze([
  {
    id: "whatsapp-evolution",
    label: "WhatsApp / Evolution GO",
    module: "CRM (KLEAD)",
    notes: "Canal principal de atendimento. Nenhum segredo armazenado no Core.",
    status: "unverified",
  },
  {
    id: "meta-manual",
    label: "Meta Cloud API (modo manual)",
    module: "CRM (KLEAD)",
    notes: "Configuração manual por página, conta de anúncio, token e CAPI direto.",
    status: "unverified",
  },
  {
    id: "zernio-v2",
    label: "Zernio v2 (Lead Ads e CAPI opcional)",
    module: "CRM (KLEAD)",
    notes: "Webhook assinado Standard Webhooks v1 e transporte CAPI exclusivo por instância.",
    status: "unverified",
  },
  {
    id: "ads-analytics",
    label: "Meta Ads e Google Ads",
    module: "Anúncios (Madison)",
    notes: "Auditoria e visualização consolidada de KPIs e campanhas com aprovação humana.",
    status: "unverified",
  },
  {
    id: "sip-webrtc",
    label: "Telefonia SIP / WebRTC",
    module: "Prospecção (Oferta Ativa)",
    notes: "Operação direta no módulo de telefonia, independente do estado do Core.",
    status: "unverified",
  },
  {
    id: "suite-ai",
    label: "Provedores de IA da suíte",
    module: "Transversal",
    notes: "Credenciais mantidas apenas nos backends autorizados e cofre de segredos.",
    status: "unverified",
  },
]);
