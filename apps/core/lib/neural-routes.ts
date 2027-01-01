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
            "youtube",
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
      "Coleta o relatório completo do dia ou de um turno específico (manhã, tarde ou noite): tudo o que está programado, feito, enviado e recebido em CRM, Meta Ads, Instagram, YouTube, Radar & Cron e Google Drive.",
    parameters: {
      type: "OBJECT",
      properties: {
        turno: {
          type: "STRING",
          enum: ["todos", "manha", "tarde", "noite"],
          description: "Turno solicitado (todos = relatório completo de hoje).",
        },
        periodo_anuncios: {
          type: "STRING",
          enum: ["today", "last_7d", "last_30d"],
          description: "Período para o ranking de anúncios (padrão last_7d).",
        },
      },
    },
  },
  {
    name: "consultar_youtube",
    description:
      "Consulta ao vivo o status do canal YouTube conectado no Studio: inscritos, views dos últimos 7 dias, uploads na fila e cota da API.",
    parameters: { type: "OBJECT", properties: {} },
  },
  {
    name: "criar_criativo_studio",
    description:
      "Gera roteiro + legenda autoral em pt-BR no Studio, enfileira a renderização (Reel/Short ou Carrossel) e deixa pronto para Instagram + backup no Drive (e opcionalmente YouTube Shorts).",
    parameters: {
      type: "OBJECT",
      properties: {
        tema: { type: "STRING", description: "Tema ou ideia principal do criativo." },
        formato: { type: "STRING", enum: ["video", "carrossel"], description: "Formato da peça (padrão video)." },
        estilo: { type: "STRING", description: "Opcional: nome ou ID de um estilo da Fábrica de Criativos." },
        objetivo: { type: "STRING", description: "Opcional: objetivo da peça." },
        chamada: { type: "STRING", description: "Opcional: CTA final." },
        youtube_shorts: { type: "BOOLEAN", description: "Se verdadeiro, também prepara upload no YouTube Shorts quando o vídeo terminar." },
      },
      required: ["tema"],
    },
  },
  {
    name: "gerenciar_radar_studio",
    description:
      "Controla o Radar & Cron do Studio: checar status, disparar 1 ciclo agora, pausar, retomar, adicionar fonte/pauta ou ligar/desligar auto-upload no YouTube Shorts.",
    parameters: {
      type: "OBJECT",
      properties: {
        acao: {
          type: "STRING",
          enum: ["status", "rodar_agora", "pausar", "retomar", "adicionar_fonte", "configurar_youtube_auto"],
        },
        tipo: {
          type: "STRING",
          enum: ["youtube-canal", "youtube-busca", "instagram-perfil", "link-publico", "pauta"],
          description: "Para acao=adicionar_fonte.",
        },
        valor: { type: "STRING", description: "Handle, busca, link ou texto da pauta (para acao=adicionar_fonte)." },
        rotulo: { type: "STRING", description: "Nome curto opcional da fonte." },
        ativo: { type: "BOOLEAN", description: "Para acao=configurar_youtube_auto." },
      },
      required: ["acao"],
    },
  },
  {
    name: "aprovar_ou_agendar_post",
    description:
      "Lista pendências do Instagram/YouTube ou aprova/agenda/publica um item específico. Exige confirmado=true após confirmação verbal explícita do senhor.",
    parameters: {
      type: "OBJECT",
      properties: {
        acao: {
          type: "STRING",
          enum: ["listar_pendentes", "aprovar_instagram", "publicar_instagram_agora", "enfileirar_youtube"],
        },
        id: { type: "STRING", description: "ID do rascunho/upload pendente." },
        agendadoPara: { type: "STRING", description: "Opcional: data/hora ISO local para agendar." },
        publicacao: { type: "STRING", enum: ["privado", "naoListado", "publico", "agendar"] },
        confirmado: { type: "BOOLEAN", description: "Somente true depois que o usuário confirmar explicitamente." },
      },
      required: ["acao"],
    },
  },
  {
    name: "criar_rascunho_fluxo_dmflow",
    description:
      "Cria um fluxo de DM em modo RASCUNHO (state=draft, sem ativar nem criar trigger) no DMFlow para o usuário revisar em /flows.",
    parameters: {
      type: "OBJECT",
      properties: {
        nome: { type: "STRING", description: "Nome do fluxo no DMFlow." },
        palavra_chave: { type: "STRING", description: "Palavra-chave sugerida (apenas anotada no rascunho)." },
        mensagem_abertura: { type: "STRING", description: "Primeira mensagem enviada no Direct." },
        pergunta_qualificacao: { type: "STRING", description: "Opcional: pergunta de qualificação do lead." },
        campo_captura: { type: "STRING", description: "Opcional: nome do campo sem espaços (ex.: orcamento, bairro)." },
        mensagem_final: { type: "STRING", description: "Opcional: mensagem final de encaminhamento." },
        link_url: { type: "STRING", description: "Opcional: URL HTTPS para botão." },
      },
      required: ["nome", "mensagem_abertura"],
    },
  },
  {
    name: "propor_acao_madison",
    description:
      "Cria uma proposta de ajuste/pausa de anúncio na fila de aprovação humana do Madison (permissionMode=default). Nunca altera campanhas ou verba diretamente.",
    parameters: {
      type: "OBJECT",
      properties: {
        titulo: { type: "STRING", description: "Título curto da proposta." },
        acao_sugerida: { type: "STRING", description: "Ação recomendada para o Madison auditar." },
        justificativa: { type: "STRING", description: "Base/motivo em números reais." },
        conta_ou_campanha: { type: "STRING", description: "Opcional: nome da conta ou campanha." },
        prioridade: { type: "STRING", enum: ["alta", "media", "baixa"] },
      },
      required: ["titulo", "acao_sugerida", "justificativa"],
    },
  },
  {
    name: "enviar_resumo_whatsapp",
    description:
      "Envia o relatório executivo atual para o WhatsApp cadastrado do senhor em Configurações. Use somente quando o senhor pedir ou confirmar explicitamente.",
    parameters: {
      type: "OBJECT",
      properties: {
        turno: { type: "STRING", enum: ["todos", "manha", "tarde", "noite"] },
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
    youtube: "#youtube",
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
  youtube: "YouTube",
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
      return "Atalho de Fluxos do DMFlow destacado na barra (o navegador bloqueou a nova aba). Clique no atalho para abrir /flows, onde ficam Criar com IA, Novo fluxo e Templates; se o senhor pediu para criar um rascunho de fluxo, você pode usar criar_rascunho_fluxo_dmflow para salvar em modo draft lá dentro para revisão humana.";
    }
    return "Atalho destacado na barra. Caso o navegador bloqueie pop-ups, clique no atalho para abrir em nova aba.";
  }

  if (modKey === "dmflow" && secKey === "fluxos") {
    return "Tela de Fluxos do DMFlow (/flows) aberta em nova aba. Se o senhor pediu para criar um rascunho de fluxo, você pode usar criar_rascunho_fluxo_dmflow para salvar em modo draft lá dentro para revisão humana.";
  }

  if (modKey === "ads" || modKey === "madison") {
    return "Módulo Anúncios (Madison) aberto em nova aba. Qualquer alteração de campanha, orçamento ou regra exige aprovação humana na tela do módulo.";
  }

  return "Módulo aberto em uma nova aba.";
}
