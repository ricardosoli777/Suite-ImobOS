// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { DeletableEdge } from "../frontend/components/flow-editor/deletable-edge";
import { fromDefinition, toDefinition, type FlowDefinition } from "../frontend/lib/flow-definition";
import { useFlowEditorStore } from "../frontend/stores/flow-editor.store";
vi.mock("reactflow", async original => ({ ...await original<typeof import("reactflow")>(), BaseEdge: () => null, EdgeLabelRenderer: ({ children }: any) => children }));

it.each(["message", "buttons", "condition", "router", "webhook"])("o X remove a conexão de %s e ela não reaparece ao salvar", async type => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const node: any = { id: "start", type, text: "Teste", next: "end" };
  if (type === "buttons") { delete node.next; node.options = [{ label: "Continuar", next: "end" }]; }
  if (type === "condition") { delete node.next; node.thenNext = "end"; node.elseNext = "other"; }
  if (type === "router") { delete node.next; node.routes = [{ id: "route", name: "Rota", next: "end", mode: "and", conditions: [{ field: "x", dataType: "text", operator: "equals", value: "x" }] }]; node.defaultNext = "other"; }
  if (type === "webhook") { delete node.next; node.successNext = "end"; node.errorNext = "other"; }
  const definition: FlowDefinition = { start: "start", nodes: [node, { id: "end", type: "end" }, { id: "other", type: "end" }] };
  useFlowEditorStore.setState(fromDefinition(definition));
  const edge = useFlowEditorStore.getState().edges[0];
  const host = document.createElement("div"), root = createRoot(host); document.body.append(host);
  try {
    await act(async () => root.render(<DeletableEdge {...{ ...edge, sourceX: 0, sourceY: 0, targetX: 100, targetY: 100 } as any} />));
    await act(async () => host.querySelector<HTMLButtonElement>("button")!.click());
    useFlowEditorStore.getState().updateNodeData("start", { label: "Renomeado" });
    const state = useFlowEditorStore.getState();
    const reloaded = fromDefinition(toDefinition(state.nodes, state.edges));
    expect(reloaded.edges.some(item => item.source === edge.source && (item.sourceHandle ?? null) === (edge.sourceHandle ?? null))).toBe(false);
    if (["condition", "router", "webhook"].includes(type)) expect(reloaded.edges.some(item => item.target === "other")).toBe(true);
  } finally { await act(async () => root.unmount()); host.remove(); }
});
