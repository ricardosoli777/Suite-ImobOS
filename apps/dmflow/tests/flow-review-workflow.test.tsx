// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import FlowEditorPage from "../frontend/app/(dashboard)/flows/[id]/page";
import { useFlowEditorStore } from "../frontend/stores/flow-editor.store";

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "flow" }) }));
const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }));
vi.mock("../frontend/lib/api", () => ({ api: mocks }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: any) => <a {...props}>{children}</a> }));
vi.mock("../frontend/components/flow-editor/flow-canvas", () => ({ FlowCanvas: () => null }));
vi.mock("../frontend/components/flow-editor/node-inspector", () => ({ NodeInspector: () => null }));
vi.mock("../frontend/components/flow-editor/node-palette", () => ({ NodePalette: () => null }));
vi.mock("../frontend/components/flow-editor/flow-simulator", () => ({ FlowSimulator: () => null }));
vi.mock("../frontend/components/flow-editor/flow-results", () => ({ FlowResults: () => null }));
vi.mock("../frontend/components/theme-picker", () => ({ ThemePicker: () => null }));
let host: HTMLDivElement, root: Root, client: QueryClient, stored: any;
beforeEach(() => {
  vi.resetAllMocks();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  useFlowEditorStore.setState({ nodes: [], edges: [], selectedNodeId: null });
  stored = { id: "flow", name: "Produto", state: "draft", generation: { summary: "Apresenta o produto", pending: ["Aviso antigo da IA"] }, definition: { start: "photo", nodes: [{ id: "photo", type: "image", label: "Foto do produto", next: "end" }, { id: "end", type: "end" }] } };
  mocks.get.mockImplementation(async (path: string) => path.endsWith("/readiness") ? {
    logicValid: true, ready: !!stored.definition.nodes[0].assetId, checkedNodes: 2,
    issues: stored.definition.nodes[0].assetId ? [] : [{ kind: "media", nodeId: "photo", label: "Foto do produto", message: "photo: selecione o arquivo de mídia" }],
  } : stored);
  mocks.put.mockImplementation(async (_path: string, body: any) => {
    if (body.approve && !body.definition.nodes[0].assetId) throw new Error("photo: selecione o arquivo de mídia");
    stored = { ...stored, ...body, state: body.approve ? "ready" : "draft" };
    return stored;
  });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(["flow", "flow"], stored);
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); host.remove(); });
async function mount() {
  await act(async () => { root.render(<QueryClientProvider client={client}><FlowEditorPage /></QueryClientProvider>); await new Promise(resolve => setTimeout(resolve, 20)); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
}
async function click(label: string) {
  const button = [...host.querySelectorAll("button")].find(button => button.textContent === label);
  expect(button).toBeTruthy();
  await act(async () => { button!.click(); await new Promise(resolve => setTimeout(resolve, 20)); });
}
it("mostra mídia pendente e abre seu bloco sem exibir pendência antiga da IA", async () => {
  await mount();
  expect(host.textContent).toContain("Lógica e caminhos validados");
  expect(host.textContent).not.toContain("Aviso antigo da IA");
  await click("Foto do produto: Adicionar mídia");
  expect(useFlowEditorStore.getState().selectedNodeId).toBe("photo");
  expect(host.querySelector('a[href*="/triggers?"]')).toBeNull();
});
it("salva o rascunho mesmo com mídia pendente", async () => {
  await mount(); await click("Salvar fluxo");
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(mocks.put).toHaveBeenCalledWith("/flows/flow", expect.objectContaining({ approve: false }));
  expect(host.querySelector('a[href*="/triggers?"]')).toBeNull();
});
it("salva a mídia adicionada sem oferecer conexão ao gatilho", async () => {
  await mount();
  await act(async () => useFlowEditorStore.getState().updateNodeData("photo", { assetId: "asset", assetName: "produto.jpg" }));
  await click("Salvar fluxo");
  expect(mocks.put).toHaveBeenCalledWith("/flows/flow", expect.objectContaining({ approve: false, definition: expect.objectContaining({ nodes: expect.arrayContaining([expect.objectContaining({ id: "photo", assetId: "asset" })]) }) }));
  expect(host.querySelector('a[href="/triggers?flowId=flow"]')).toBeNull();
  expect(host.textContent).not.toContain("Adicionar mídia depois");
});
it("mantém alterações feitas enquanto a aprovação estava em andamento como não salvas", async () => {
  await mount();
  await act(async () => useFlowEditorStore.getState().updateNodeData("photo", { assetId: "asset" }));
  let finish!: (value: unknown) => void;
  mocks.put.mockImplementation((_path: string, body: any) => new Promise(resolve => { finish = resolve; stored = { ...stored, ...body, state: "ready" }; }));
  await click("Salvar fluxo");
  await act(async () => useFlowEditorStore.getState().updateNodeData("photo", { assetId: "outro-asset" }));
  await act(async () => { finish(stored); await new Promise(resolve => setTimeout(resolve, 20)); });
  expect(host.textContent).toContain("Alterações não salvas");
  expect(host.querySelector('a[href*="/triggers?"]')).toBeNull();
});
it("recolhe e expande a revisão sem alterar ou salvar o fluxo", async () => {
  await mount();
  const snapshot = JSON.stringify(useFlowEditorStore.getState().nodes);
  const collapse = host.querySelector<HTMLButtonElement>('[aria-label="Recolher revisão do fluxo"]')!;
  expect(collapse).toBeTruthy();
  await act(async () => collapse.click());
  expect(host.textContent).not.toContain("Adicionar mídia depois");
  const expand = host.querySelector<HTMLButtonElement>('[aria-label="Expandir revisão do fluxo"]')!;
  expect(expand.getAttribute("aria-expanded")).toBe("false");
  await act(async () => { expand.click(); await new Promise(resolve => setTimeout(resolve, 20)); });
  expect(host.textContent).toContain("Adicionar mídia depois");
  expect(JSON.stringify(useFlowEditorStore.getState().nodes)).toBe(snapshot);
  expect(mocks.put).not.toHaveBeenCalled();
});
it("arrasta a caixa dentro dos limites do canvas sem salvar o fluxo", async () => {
  await mount();
  const panel = host.querySelector<HTMLElement>('section[aria-label="Revisão e aprovação do fluxo"]')!;
  const canvas = panel.parentElement!;
  Object.defineProperties(canvas, { clientWidth: { value: 500 }, clientHeight: { value: 400 } });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0 } as DOMRect);
  Object.defineProperties(panel, { offsetWidth: { value: 240 }, offsetHeight: { value: 240 } });
  panel.getBoundingClientRect = () => ({ left: 248, top: 12 } as DOMRect);
  const handle = panel.querySelector<HTMLButtonElement>('[aria-label="Mover painel de revisão"]')!;
  handle.setPointerCapture = vi.fn();
  await act(async () => {
    handle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 250, clientY: 20, button: 0 }));
    handle.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 150, clientY: 70 }));
  });
  expect(panel.style.left).toBe("148px"); expect(panel.style.top).toBe("62px");
  await act(async () => {
    handle.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 2000, clientY: 2000 }));
    handle.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
  });
  expect(panel.style.left).toBe("260px"); expect(panel.style.top).toBe("160px");
  expect(mocks.put).not.toHaveBeenCalled();
});
