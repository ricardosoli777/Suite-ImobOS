"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

type Issue = { kind: "logic" | "media" | "configuration" | "resource"; message: string; nodeId?: string; label?: string };
export type Readiness = { logicValid: boolean; ready: boolean; checkedNodes: number; issues: Issue[] };

export function FlowReview({ flowId, dirty, approved, onSelect }: { flowId: string; dirty: boolean; approved?: boolean; onSelect: (id: string) => void }) {
  const report = useQuery({ queryKey: ["flow-readiness", flowId], queryFn: () => api.get<Readiness>(`/flows/${flowId}/readiness`) });
  if (dirty) return <p role="status" className="text-xs text-muted-foreground">Você alterou o fluxo. Salve para atualizar a validação e conferir as pendências.</p>;
  if (report.isLoading) return <p role="status" className="text-xs">Conferindo lógica, caminhos e recursos…</p>;
  if (report.isError) return <div role="alert" className="text-xs text-danger">Não foi possível validar o fluxo. <Button size="sm" variant="ghost" onClick={() => void report.refetch()}>Tentar novamente</Button></div>;
  if (!report.data) return null;
  const { logicValid, ready, checkedNodes, issues } = report.data;
  const media = issues.filter(issue => issue.kind === "media");
  const urls = issues.filter(issue => issue.kind === "configuration");
  const blockers = issues.filter(issue => issue.kind === "logic" || issue.kind === "resource");
  return <div className="mt-2 flex flex-col gap-2 text-xs" role="status">
    <p className={logicValid ? "text-success" : "text-danger"}>{logicValid ? `Lógica e caminhos validados · ${checkedNodes} blocos` : "A lógica do fluxo precisa de ajustes"}</p>
    {media.length > 0 && <div><p className="font-medium">Adicionar mídia depois da construção ({media.length})</p><ul className="list-inside list-disc">{media.map((issue, i) => <li key={i}><button type="button" className="text-primary underline" onClick={() => issue.nodeId && onSelect(issue.nodeId)}>{issue.label || issue.nodeId}: Adicionar mídia</button></li>)}</ul><p>Você pode salvar o rascunho agora. Adicione os arquivos quando estiverem disponíveis.</p></div>}
    {urls.length > 0 && <div><p className="font-medium">URLs que você pode adicionar depois ({urls.length})</p><ul className="list-inside list-disc">{urls.map((issue, i) => <li key={i}><button type="button" className="text-primary underline" onClick={() => issue.nodeId && onSelect(issue.nodeId)}>{issue.label || issue.nodeId}: configurar URL</button></li>)}</ul><p>Salve como rascunho agora. Complete as URLs quando estiverem disponíveis.</p></div>}
    {blockers.length > 0 && <ul className="list-inside list-disc text-danger">{blockers.map((issue, i) => <li key={i}>{issue.message}</li>)}</ul>}
    {ready && <p className="text-success">{approved ? "Fluxo salvo e aprovado." : "Sem pendências técnicas. Confira o conteúdo, renomeie se precisar e salve."}</p>}
    <p className="text-muted-foreground">Validação sem enviar mensagens. Use Simular para experimentar as respostas.</p>
  </div>;
}
