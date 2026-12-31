/**
 * Declarações de ferramentas, aliases e subrotas reais do assistente Mobo (imobOS Neural).
 * Arquivo puro (sem imports com alias @/) para compatibilidade direta com Next.js e node --test.
 */

export type NeuralSuiteNavId =
  | "studio"
  | "ads"
  | "dmflow"
  | "klead"
  | "oferta-ativa"
  | "connections"
  | "settings";

export const NEURAL_FUNCTION_DECLARATIONS = [
  {
    name: "abrir_modulo",
    description:
      "Destaca e abre em nova aba um módulo e seção específica da suíte imobOS (inclusive para tarefas como criar fluxos de DM, configurar gatilhos, revisar regras ou abrir o inbox).",
    parameters: {
      type: "OBJECT",
      properties: {
        modulo: {
          type: "STRING",
          enum: ["crm", "studio", "ads", "dmflow", "oferta-ativa", "core"],
          description: "Identificador do módulo alvo.",
        },
        secao: {
          type: "STRING",
          enum: [
            "inicio",
            "inbox",
            "leads",
            "instancias",
            "roleta",
            "supervisao",
            "anuncios",
            "campanhas",
            "chat",
            "regras",
            "contas_anuncio",
            "cerebro",
            "fluxos",
            "gatilhos",
            "contatos",
            "integracoes",
            "links",
            "atendimento",
            "instagram",
            "radar",
            "gdrive",
            "conexoes",
            "configuracoes",
            "fontes_de_dados",
          ],
          description: "Seção solicitada dentro do módulo.",
        },
      },
      required: ["modulo", "secao"],
    },
  },
  {
    name: "consultar_leads_novos",
    description:
      "Consulta ao vivo no CRM (KLEAD) quantos leads novos chegaram hoje e nas últimas horas, distribuição por origem/coluna e alertas de leads aguardando atribuição.",
    parameters: {
      type: "OBJECT",
      properties: {
        horas: {
          type: "INTEGER",
          description: "Janela em horas para listar leads novos (padrão 24, máx 168).",
        },
        instancia: {
          type: "STRING",
          description: "Opcional: ID da instância do CRM para filtrar.",
        },
      },
    },
  },
  {
    name: "consultar_desempenho_anuncios",
    description:
      "Consulta ao vivo os anúncios Meta Ads ativos via CRM para identificar qual anúncio está com melhor desempenho (menor CPL / mais leads) e quais estão gastando sem retorno.",
    parameters: {
      type: "OBJECT",
      properties: {
        periodo: {
          type: "STRING",
          enum: ["today", "yesterday", "last_7d", "last_30d"],
          description: "Período de análise (padrão last_7d).",
        },
        instancia: {
          type: "STRING",
          description: "Opcional: ID da instância do CRM.",
        },
      },
    },
  },
  {
    name: "consultar_publicacoes_conteudo",
    description:
      "Consulta ao vivo no Studio (Instagram/Zernio e Radar/Cron) se os conteúdos de manhã, tarde e noite já foram postados ou agendados hoje, além do status do cron job.",
    parameters: {
      type: "OBJECT",
      properties: {
        turno: {
          type: "STRING",
          enum: ["todos", "manha", "tarde", "noite"],
          description: "Turno do dia para destacar (padrão todos).",
        },
        sincronizar: {
          type: "BOOLEAN",
          description: "Se verdadeiro, sincroniza status com o Zernio antes de responder (padrão true).",
        },
      },
    },
  },
  {
    name: "consultar_briefing_executivo",
    description:
      "Coleta de uma só vez leads novos, melhor anúncio Meta Ads, status das publicações de hoje e alertas proativos prioritários de toda a suíte.",
    parameters: {
      type: "OBJECT",
      properties: {
        periodo_anuncios: {
          type: "STRING",
          enum: ["today", "last_7d", "last_30d"],
          description: "Período para o ranking de anúncios (padrão last_7d).",
        },
      },
    },
  },
  {
    name: "consultar_status_suite",
    description: "Verifica em tempo real quais módulos da suíte imobOS estão online ou offline.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "consultar_fonte_dados",
    description:
      "Registra uma consulta a uma fonte de dados ou KPI e informa a disponibilidade real no ambiente atual.",
    parameters: {
      type: "OBJECT",
      properties: {
        modulo: {
          type: "STRING",
          enum: ["crm", "ads", "dmflow", "oferta-ativa", "core"],
          description: "Módulo dono da fonte de dados.",
        },
        alvo: {
          type: "STRING",
          description:
            "Descrição curta da fonte de dados ou KPI solicitado (ex.: CTR, CPL, ROAS, leads, inbox, fluxos).",
        },
      },
      required: ["modulo", "alvo"],
    },
  },
  {
    name: "registrar_aprendizado",
    description:
      "Salva na memória permanente do Mobo uma preferência, correção de postura/estilo, regra ou detalhe operacional ensinado pelo usuário para uso contínuo nas próximas conversas.",
    parameters: {
      type: "OBJECT",
      properties: {
        fato: {
          type: "STRING",
          description: "Resumo claro e curto (1 frase) do que deve ser lembrado.",
        },
        categoria: {
          type: "STRING",
          enum: ["preferencia", "operacao", "estilo", "equipe", "regra"],
          description: "Categoria do aprendizado.",
        },
      },
      required: ["fato", "categoria"],
    },
  },
  {
    name: "remover_aprendizado",
    description:
      "Remove da memória permanente do Mobo um aprendizado anterior quando o usuário pedir para esquecer ou substituir.",
    parameters: {
      type: "OBJECT",
      properties: {
        termo: {
          type: "STRING",
          description: "Palavra-chave curta que identifica o aprendizado a remover.",
        },
      },
      required: ["termo"],
    },
  },
];

export const MODULE_ID_ALIAS: Record<string, NeuralSuiteNavId | null> = {
  core: null,
  studio: "studio",
  ads: "ads",
  madison: "ads",
  dmflow: "dmflow",
  automacao: "dmflow",
  crm: "klead",
  klead: "klead",
  "oferta-ativa": "oferta-ativa",
  prospeccao: "oferta-ativa",
  connections: "connections",
  conexoes: "connections",
  settings: "settings",
  configuracoes: "settings",
};

export const MODULE_SUBROUTES: Partial<Record<NeuralSuiteNavId, Record<string, string>>> = {
  klead: {
    inicio: "",
    inbox: "crm",
    leads: "crm",
    instancias: "",
    roleta: "roleta",
    supervisao: "supervisao",
    configuracoes: "settings/ai",
    fontes_de_dados: "settings/meta",
  },
  dmflow: {
    inicio: "",
    fluxos: "flows",
    gatilhos: "triggers",
    inbox: "inbox",
    contatos: "contacts",
    integracoes: "integrations",
    links: "links",
    configuracoes: "settings",
    fontes_de_dados: "integrations",
  },
  ads: {
    inicio: "",
    anuncios: "",
    campanhas: "",
    chat: "chat",
    regras: "rules",
    contas_anuncio: "ad-accounts",
    cerebro: "brain",
    configuracoes: "settings",
    fontes_de_dados: "ad-accounts",
  },
  "oferta-ativa": {
    inicio: "",
    atendimento: "atendimento",
  },
  studio: {
    inicio: "",
    instagram: "#instagram",
    radar: "#radar",
    gdrive: "#gdrive",
  },
};

export const SECTION_LABELS: Record<string, string> = {
  inicio: "Início",
  inbox: "Inbox",
  leads: "Leads",
  instancias: "Instâncias",
  roleta: "Roleta",
  supervisao: "Supervisão",
  anuncios: "Anúncios",
  campanhas: "Campanhas",
  chat: "Chat",
  regras: "Regras",
  contas_anuncio: "Contas de anúncio",
  cerebro: "Cérebro",
  fluxos: "Fluxos",
  gatilhos: "Gatilhos",
  contatos: "Contatos",
  integracoes: "Integrações",
  links: "Links",
  atendimento: "Atendimento",
  instagram: "Instagram (Zernio)",
  radar: "Radar & Cron",
  gdrive: "Google Drive",
  conexoes: "Conexões",
  configuracoes: "Configurações",
  fontes_de_dados: "Fontes de dados",
};

export function resolveCoreSectionNav(
  rawMod: string,
  secao: string
): { navId: NeuralSuiteNavId | null; internalPath: string | null } {
  const modKey = rawMod.trim().toLowerCase();
  const secKey = secao.trim().toLowerCase();

  if (modKey === "core" && secKey === "conexoes") {
    return { navId: "connections", internalPath: "/connections" };
  }
  if (modKey === "core" && secKey === "configuracoes") {
    return { navId: "settings", internalPath: "/settings" };
  }

  const navId = MODULE_ID_ALIAS[modKey] ?? null;
  if (navId === "connections") {
    return { navId: "connections", internalPath: "/connections" };
  }
  if (navId === "settings") {
    return { navId: "settings", internalPath: "/settings" };
  }
  return { navId, internalPath: null };
}

export function resolveModuleSubroute(navId: NeuralSuiteNavId | null, secao: string): string {
  if (!navId) return "";
  const secKey = secao.trim().toLowerCase();
  return MODULE_SUBROUTES[navId]?.[secKey] ?? "";
}

export function buildOpenModuleObservation(
  rawMod: string,
  secao: string,
  openedInNewTab: boolean
): string {
  const modKey = rawMod.trim().toLowerCase();
  const secKey = secao.trim().toLowerCase();

  if (!openedInNewTab) {
    if (modKey === "dmflow" && secKey === "fluxos") {
      return "Atalho de Fluxos do DMFlow destacado na barra (o navegador bloqueou a nova aba). Clique no atalho para abrir /flows, onde ficam Criar com IA, Novo fluxo e Templates; o Mobo ainda não cria fluxos diretamente na API do DMFlow.";
    }
    return "Atalho destacado na barra. Caso o navegador bloqueie pop-ups, clique no atalho para abrir em nova aba.";
  }

  if (modKey === "dmflow" && secKey === "fluxos") {
    return "Tela de Fluxos do DMFlow (/flows) aberta em nova aba com Criar com IA, Novo fluxo e Templates. O Mobo ainda não cria fluxos diretamente na API do DMFlow: sugira brevemente o gatilho e a sequência inicial para o usuário concluir na aba aberta.";
  }

  if (modKey === "ads" || modKey === "madison") {
    return "Módulo Anúncios (Madison) aberto em nova aba. Qualquer alteração de campanha, orçamento ou regra exige aprovação humana na tela do módulo.";
  }

  return "Módulo aberto em uma nova aba.";
}
