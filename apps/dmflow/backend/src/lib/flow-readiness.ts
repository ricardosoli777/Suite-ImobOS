import { flowDefinitionSchema } from "./flow-validation";
import { executableIssues, resourceIssues, type ResourceClient } from "./flow-service";

export type FlowIssue = { kind: "logic" | "media" | "configuration" | "resource"; message: string; nodeId?: string; label?: string };

// This report is computed from the current definition, never from the model's claims.
export function inspectFlow(value: unknown) {
  const parsed = flowDefinitionSchema.safeParse(value);
  const issues: FlowIssue[] = [];
  if (!parsed.success) {
    issues.push(...parsed.error.issues.map(issue => ({ kind: "logic" as const, message: issue.message })));
  } else {
    for (const message of executableIssues(parsed.data)) {
      const node = parsed.data.nodes.find(node => message.startsWith(`${node.id}: `));
      const kind = message.endsWith("selecione o arquivo de mídia") ? "media"
        : message.endsWith("configure o destino HTTPS do webhook") || message.endsWith("configure a URL do botão depois") ? "configuration" : "logic";
      issues.push({ kind, message, ...(node ? { nodeId: node.id, label: String(node.label || node.id) } : {}) });
    }
  }
  return { logicValid: !issues.some(issue => issue.kind === "logic"), ready: issues.length === 0, issues, checkedNodes: parsed.success ? parsed.data.nodes.length : 0 };
}

export async function checkFlowReadiness(workspaceId: string, value: unknown, client?: ResourceClient) {
  const report = inspectFlow(value);
  const parsed = flowDefinitionSchema.safeParse(value);
  if (parsed.success) {
    report.issues.push(...(await resourceIssues(workspaceId, parsed.data, client)).map(message => ({ kind: "resource" as const, message })));
  }
  return { ...report, ready: report.issues.length === 0 };
}
