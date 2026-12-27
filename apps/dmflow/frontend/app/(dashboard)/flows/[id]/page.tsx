"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BookmarkPlus, CheckCircle2, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { fromDefinition, serializeFlowDraft, toDefinition, type FlowDefinition } from "@/lib/flow-definition";
import { useFlowEditorStore } from "@/stores/flow-editor.store";
import { Button } from "@/components/ui/button";
import { FlowCanvas } from "@/components/flow-editor/flow-canvas";
import { NodeInspector } from "@/components/flow-editor/node-inspector";
import { NodePalette } from "@/components/flow-editor/node-palette";
import { FlowSimulator } from "@/components/flow-editor/flow-simulator";
import { FlowResults } from "@/components/flow-editor/flow-results";
import { FlowReviewPanel } from "@/components/flow-editor/flow-review-panel";
import { FlowReview } from "@/components/flow-editor/flow-review";
import { ThemePicker } from "@/components/theme-picker";

type FlowRecord = { id: string; name: string; definition: FlowDefinition; state?: string; generation?: { summary?: string; warnings?: string[]; pending?: string[]; suggestedTrigger?: { type: string; keyword?: string; instructions: string } } };

// RF04, RF10 — o grafo desenhado aqui é salvo como o mesmo JSON que o worker
// executa (docs/03-motor-de-fluxos.md). Ver frontend/lib/flow-definition.ts
// pra conversão entre o grafo do canvas (nodes+edges) e esse JSON.
export default function FlowEditorPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { nodes, edges, setNodes, setEdges, selectNode } = useFlowEditorStore();
  const [name, setName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const loadedFlowId = useRef<string | null>(null);
  const dirty = loadedFlowId.current === id && savedSnapshot !== null && serializeFlowDraft(name, nodes, edges) !== savedSnapshot;

  const { data: flow, isLoading, isError } = useQuery({
    queryKey: ["flow", id],
    queryFn: () => api.get<FlowRecord>(`/flows/${id}`),
  });

  useEffect(() => {
    if (!flow || loadedFlowId.current === flow.id) return;
    loadedFlowId.current = flow.id;
    setName(flow.name);
    const { nodes: loadedNodes, edges: loadedEdges } = fromDefinition(flow.definition);
    setNodes(loadedNodes);
    setEdges(loadedEdges);
    setSavedSnapshot(serializeFlowDraft(flow.name, loadedNodes, loadedEdges));
  }, [flow, setNodes, setEdges]);

  useEffect(() => {
    function warnUnsaved(e: BeforeUnloadEvent) {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warnUnsaved);
    return () => window.removeEventListener("beforeunload", warnUnsaved);
  }, [dirty]);

  const save = useMutation({
    mutationFn: async (approve: boolean) => {
      const snapshot = serializeFlowDraft(name, nodes, edges);
      const updated = await api.put<FlowRecord>(`/flows/${id}`, { ...JSON.parse(snapshot), approve });
      return { snapshot, flowId: id, updated };
    },
    onSuccess: ({ snapshot, flowId, updated }) => {
      if (loadedFlowId.current !== flowId) return;
      setSaveError(null);
      // Uma edição feita enquanto o request estava em andamento continua
      // pendente: só o conteúdo efetivamente enviado foi salvo.
      setSavedSnapshot(snapshot);
      queryClient.setQueryData(["flow", flowId], updated);
      queryClient.invalidateQueries({ queryKey: ["flow-readiness", flowId] });
      queryClient.invalidateQueries({ queryKey: ["flows"] });
    },
    onError: (err: unknown) => {
      setSaveError(err instanceof Error ? err.message : "Não foi possível salvar.");
    },
  });

  const saveAsTemplate = useMutation({
    mutationFn: () => {
      const templateName = window.prompt("Nome do template", name.trim() || "Novo template");
      if (!templateName?.trim()) return Promise.resolve(null);
      const description = window.prompt("Descrição curta (opcional)", "") ?? "";
      return api.post("/flow-templates", { name: templateName.trim(), description, definition: toDefinition(nodes, edges) });
    },
    onSuccess: (template) => {
      if (template) queryClient.invalidateQueries({ queryKey: ["flow-templates"] });
    },
  });

  if (isLoading) {
    return <p className="p-8 text-sm text-muted-foreground">Carregando fluxo...</p>;
  }

  if (isError || !flow) {
    return <p className="p-8 text-sm text-danger">Não foi possível carregar este fluxo.</p>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden pb-[env(safe-area-inset-bottom)] md:gap-4 md:pb-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-2 py-2 sm:px-3 md:flex-nowrap md:justify-between md:gap-4 md:px-6 md:py-3">
        <Link href="/flows" className="flex shrink-0 items-center gap-1 rounded px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
          <ArrowLeft size={16} /> Voltar
        </Link>
        <label className="flex min-w-0 flex-1 items-center gap-1 text-xs text-muted-foreground">Nome do fluxo
        <input
          className="min-w-0 flex-1 rounded-[var(--radius)] border border-transparent bg-transparent px-2 py-1 text-base font-semibold outline-none focus:border-border focus:bg-background md:order-none md:text-lg"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Nome do fluxo"
          title="Renomear fluxo: edite o nome e salve"
          placeholder="Nome do fluxo"
        />
        </label>
        <div className="flex w-full flex-wrap items-center gap-1.5 sm:gap-2 md:w-auto md:flex-nowrap md:gap-3">
          <div className="hidden md:block"><ThemePicker /></div>
          <FlowSimulator definition={toDefinition(nodes, edges)} />
          <FlowResults flowId={id} />
          {!dirty && !save.isPending && !saveError && (
            <span className="flex items-center gap-1 text-xs text-success">
              <CheckCircle2 size={14} /> Salvo
            </span>
          )}
          {dirty && !save.isPending && !saveError && (
            <span className="text-xs text-muted-foreground">Alterações não salvas</span>
          )}
          {saveError && (
            <span className="flex items-center gap-1 text-xs text-danger">
              <XCircle size={14} /> {saveError}
            </span>
          )}
          <Button size="sm" onClick={() => save.mutate(false)} disabled={save.isPending || !dirty}>
            {save.isPending ? "Salvando..." : "Salvar"}
          </Button>
          <Button size="sm" className="hidden sm:inline-flex" variant="secondary" onClick={() => saveAsTemplate.mutate()} disabled={saveAsTemplate.isPending}>
            <BookmarkPlus size={14} /> Salvar como template
          </Button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <NodePalette />
        <div className="relative min-h-0 min-w-0 flex-1">
          <FlowCanvas />
          <FlowReviewPanel approved={flow.state !== "draft" && !dirty}>
            {flow.generation?.summary && <p className="mt-1">{flow.generation.summary}</p>}
            {!!flow.generation?.warnings?.length && <ul className="mt-2 list-inside list-disc text-xs">{flow.generation.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
            <FlowReview flowId={id} dirty={dirty} approved={flow.state === "ready"} onSelect={selectNode} />
            {(flow.state === "draft" || dirty) && <Button className="mt-2" size="sm" disabled={save.isPending || !name.trim()} onClick={() => save.mutate(false)}>{save.isPending ? "Salvando…" : "Salvar fluxo"}</Button>}
            {saveError && <p role="alert" className="mt-2 text-xs text-danger">{saveError}</p>}
          </FlowReviewPanel>
        </div>
        <NodeInspector />
      </div>
    </div>
  );
}
