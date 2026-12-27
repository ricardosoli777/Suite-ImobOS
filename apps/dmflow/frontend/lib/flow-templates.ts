import type { FlowDefinition } from "./flow-definition";

export type FlowTemplate = { id: string; name: string; description: string; definition: FlowDefinition };

const pos = (x: number, y: number) => ({ x, y });

export const FLOW_TEMPLATES: FlowTemplate[] = [
  {
    id: "follow-gate-comments", name: "Follow Gate — Comentários",
    description: "Comentário → primeira DM textual → resposta → verificação de seguidor → conteúdo. Personalize a entrega e configure o gatilho.",
    definition: { start: "opening", nodes: [
      { id: "opening", type: "message", label: "Primeira DM: aguardar resposta", text: "Oi! Recebi seu comentário. Responda SIM aqui na conversa para continuar.", next: "follow", position: pos(80, 100) },
      { id: "follow", type: "buttons", label: "Verificar se segue", text: "Siga nosso perfil e depois toque em Já sigo para continuar.", options: [{ label: "Quero seguir", followProfile: true }, { label: "Já sigo", followGate: true, next: "content" }], position: pos(420, 100) },
      { id: "content", type: "message", label: "Conteúdo liberado — personalize", text: "Verificação concluída! Seu acesso foi liberado. Personalize esta mensagem com o conteúdo prometido.", next: "end", position: pos(760, 100) },
      { id: "end", type: "end", label: "Fim", position: pos(1100, 100) },
    ] },
  },
  {
    id: "blank",
    name: "Fluxo em branco",
    description: "Comece com um node de fim válido.",
    definition: { nodes: [{ id: "end", type: "end", label: "Fim do fluxo", position: pos(300, 180) }], start: "end" },
  },
  {
    id: "link",
    name: "Entregar link",
    description: "Comentário → primeira DM textual → resposta → link. Configure o link rastreado e o gatilho antes de ativar.",
    definition: {
      start: "welcome",
      nodes: [
        { id: "welcome", type: "message", label: "Abertura por comentário", text: "Oi, {{first_name}}! Responda SIM aqui para receber o link.", next: "link", position: pos(80, 180) },
        { id: "link", type: "buttons", label: "Link", text: "Toque no botão para abrir:", options: [{ label: "Abrir link", trackedLinkId: "" }], next: "end", position: pos(360, 180) },
        { id: "end", type: "end", label: "Fim do fluxo", position: pos(650, 180) },
      ],
    },
  },
  {
    id: "coupon",
    name: "Entregar cupom",
    description: "Envia um cupom e marca o contato para segmentação.",
    definition: {
      start: "coupon",
      nodes: [
        { id: "coupon", type: "message", label: "Cupom", text: "{{first_name}}, seu cupom é BEMVINDO10!", next: "tag", position: pos(80, 180) },
        { id: "tag", type: "tag", label: "Tag cupom", tag: "recebeu-cupom", next: "end", position: pos(370, 180) },
        { id: "end", type: "end", label: "Fim do fluxo", position: pos(640, 180) },
      ],
    },
  },
  {
    id: "follow-gate",
    name: "Link com follow gate",
    description: "Comentário → DM textual → resposta → verificação de seguidor. Configure o link e o gatilho antes de ativar.",
    definition: {
      start: "opening",
      nodes: [
        { id: "opening", type: "message", label: "Primeira DM sem botões", text: "Oi! Responda SIM para continuar.", next: "ask-follow", position: pos(0, 20) },
        { id: "ask-follow", type: "buttons", label: "Verificar seguidor", text: "Para receber o conteúdo, siga nosso perfil e depois toque em Já sigo.", options: [{ label: "Quero seguir", followProfile: true }, { label: "Já sigo", next: "deliver", followGate: true }], position: pos(80, 180) },
        { id: "deliver", type: "buttons", label: "Liberar link", text: "Pronto! Aqui está:", options: [{ label: "Abrir link", trackedLinkId: "" }], next: "end", position: pos(390, 180) },
        { id: "end", type: "end", label: "Fim do fluxo", position: pos(680, 180) },
      ],
    },
  },
  {
    id: "qualification", name: "DM: qualificação e orçamento",
    description: "Captura e-mail, orçamento e região, valida e marca qualificado. Configure a palavra-chave de DM e personalize as perguntas.",
    definition: { start: "email", nodes: [
      { id: "email", type: "capture", label: "E-mail", prompt: "Qual seu e-mail?", field: "email", validation: "email", next: "budget", position: pos(80, 100) },
      { id: "budget", type: "capture", label: "Orçamento", prompt: "Qual seu orçamento aproximado em reais?", field: "budget", validation: "currency", next: "region", position: pos(360, 100) },
      { id: "region", type: "capture", label: "Região", prompt: "Qual região você procura?", field: "region", next: "tag", position: pos(640, 100) },
      { id: "tag", type: "tag", label: "Qualificado", tag: "qualificado", next: "summary", position: pos(920, 100) },
      { id: "summary", type: "message", label: "Confirmar dados", text: "Obrigado! Registrei seu interesse em {{region}} com orçamento de R$ {{budget}}.", next: "end", position: pos(1200, 100) },
      { id: "end", type: "end", label: "Fim", position: pos(1480, 100) },
    ] },
  },
  {
    id: "appointment", name: "Agendamento",
    description: "DM com link de agendamento. Configure o link rastreado da agenda e o gatilho de DM.",
    definition: { start: "agenda", nodes: [
      { id: "agenda", type: "buttons", label: "Abrir agenda", text: "Escolha o melhor horário na nossa agenda:", options: [{ label: "Agendar", trackedLinkId: "" }], next: "end", position: pos(80, 100) },
      { id: "end", type: "end", label: "Fim", position: pos(400, 100) },
    ] },
  },
  {
    id: "handoff", name: "Transferir ao humano",
    description: "Avisa o contato e pausa a automação. Configure o gatilho de DM e organize quem acompanha a Inbox.",
    definition: { start: "notice", nodes: [
      { id: "notice", type: "message", label: "Aviso de atendimento", text: "Vou encaminhar sua conversa para nossa equipe. Aguarde o atendimento por aqui.", next: "handoff", position: pos(80, 100) },
      { id: "handoff", type: "end", label: "Pausar para humano", handoff: true, position: pos(400, 100) },
    ] },
  },
];

export function isStarterTemplate(template: { name: string }): boolean {
  return template.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "") === "followgatecomentarios";
}

// Keep an existing workspace copy intact, but present it in the starter category.
export function starterTemplates(saved: FlowTemplate[]): FlowTemplate[] {
  const existing = saved.find(isStarterTemplate);
  return FLOW_TEMPLATES.map(template => template.id === "follow-gate-comments" && existing ? { ...existing, id: template.id } : template);
}
