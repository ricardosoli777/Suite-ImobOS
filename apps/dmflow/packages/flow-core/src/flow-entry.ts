export const FLOW_ENTRY_MODES = ["auto", "comment_keyword", "comment_any", "dm_keyword", "dm_default"] as const;
export type FlowEntryMode = typeof FLOW_ENTRY_MODES[number];
export const FLOW_ENTRY_OPTIONS: { value: FlowEntryMode; label: string; hint: string; example: string }[] = [
  { value: "auto", label: "Identificar pela descrição", hint: "Diga como a pessoa começa: comentário no post ou mensagem no Direct. A IA identifica a entrada.", example: "Quem comentar QUERO no meu post deve receber uma apresentação do produto e opções por interesse." },
  { value: "comment_keyword", label: "Comentário com palavra-chave", hint: "Ex.: comentar QUERO no post. A primeira DM será textual e aguardará uma resposta antes dos botões.", example: "Quem comentar QUERO recebe uma abertura convidando a responder SIM. Depois, apresente opções: conhecer o produto ou pedir orçamento." },
  { value: "comment_any", label: "Qualquer comentário", hint: "Qualquer comentário no post escolhido inicia o fluxo. Nenhuma palavra-chave é exigida.", example: "Qualquer comentário recebe uma mensagem agradecendo o interesse e pedindo uma resposta para continuar. Depois mostre as opções do produto." },
  { value: "dm_keyword", label: "DM com palavra-chave", hint: "Ex.: enviar QUERO no Direct. A pessoa já mandou a palavra; responda ao interesse sem pedir para repetir.", example: "Quem enviar ORÇAMENTO no Direct recebe opções por serviço, informa o que precisa e deixa telefone para retorno." },
  { value: "dm_default", label: "DM livre · resposta padrão", hint: "Atende mensagens que não acionaram uma palavra-chave, sem interromper um fluxo em andamento.", example: "Receba quem chamar no Direct. Use a última mensagem para separar preço, entrega e dúvidas, com uma opção padrão para outros assuntos." },
];
