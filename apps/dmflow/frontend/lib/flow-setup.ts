import type { FlowDefinition } from "./flow-definition";
import { routerIssues } from "@dmflow/flow-core";
export function flowSetupIssues(definition: FlowDefinition): string[] {
  const issues: string[] = [];
  for (const node of definition.nodes) {
    const label = String(node.label ?? node.id);
    if (node.type === "router") issues.push(...routerIssues(node).map(issue => `${label}: ${issue}`));
    if (node.type === "webhook" && !node.url) issues.push(`${label}: configure a URL do webhook.`);
    if (node.type === "capture" && !node.field) issues.push(`${label}: escolha o campo para salvar a resposta.`);
    if (node.type === "capture" && node.validation === "options" && !(node.choices as string[] | undefined)?.length) issues.push(`${label}: configure as opções aceitas.`);
    if (["image", "audio", "video"].includes(node.type) && !node.assetId && !node.url) issues.push(`${label}: selecione o arquivo de mídia.`);
    for (const option of node.options ?? []) if (!option.next && !option.url && !option.trackedLinkId && !option.followProfile) issues.push(`${label}: configure o destino do botão ${option.label}.`);
  }
  return issues;
}
