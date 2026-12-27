// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AIFlowCreator } from "../frontend/components/flow-editor/ai-flow-creator";

const mocks = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), post: vi.fn(), get: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("../frontend/lib/ai-keys", () => ({ aiKeyScope: () => "test:workspace", readAIKey: mocks.read, saveAIKey: mocks.save }));
vi.mock("../frontend/lib/api", () => ({ api: { post: mocks.post, get: mocks.get } }));

// Translators detach React's text nodes and replace them with <font> elements.
function translate(element: Element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Node[] = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (!node.textContent?.trim()) continue;
    const font = document.createElement("font"); font.textContent = node.textContent;
    node.parentNode!.replaceChild(font, node);
  }
}
describe("IA com tradução automática modificando o DOM", () => {
  let host: HTMLDivElement, root: Root, client: QueryClient;
  beforeEach(() => {
    vi.clearAllMocks(); sessionStorage.clear();
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });
  afterEach(async () => { await act(async () => root.unmount()); client.clear(); host.remove(); });
  async function mount() { await act(async () => root.render(<QueryClientProvider client={client}><AIFlowCreator /></QueryClientProvider>)); }
  async function click(text: string) {
    const button = [...host.querySelectorAll("button")].find(b => b.textContent === text)!;
    expect(button).toBeTruthy(); await act(async () => button.click());
  }
  it("permite remover chave depois de tradução sem removeChild", async () => {
    mocks.read.mockResolvedValue("test-key"); mocks.save.mockResolvedValue(undefined);
    await mount(); await click("Criar com IA");
    expect(host.textContent).toContain("Chave de API (salva neste navegador)");
    translate(host);
    await click("Remover chave");
    expect(host.textContent).toContain("Chave removida deste navegador.");
    expect(host.textContent).not.toContain("(salva neste navegador)");
  });
  it("retoma a solicitação existente e mostra a pergunta sem gerar outra", async () => {
    sessionStorage.setItem("dmflow-generation:test:workspace", "existing-job");
    mocks.get.mockResolvedValue({ id: "existing-job", phase: "failed", error: "Qual é a URL da landing page que deseja enviar?" });
    mocks.read.mockResolvedValue("");
    await mount();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Qual é a URL");
    expect(mocks.post).not.toHaveBeenCalled();
    translate(host); await click("Nova solicitação");
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });
  it("troca de em andamento para falha após tradução sem quebrar a tela", async () => {
    sessionStorage.setItem("dmflow-generation:test:workspace", "existing-job");
    let finish!: (value: unknown) => void;
    mocks.get.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    mocks.read.mockResolvedValue("");
    await mount();
    expect(host.textContent).toContain("Criar com IA · em andamento");
    translate(host);
    await act(async () => finish({ id: "existing-job", phase: "failed", error: "Informe a URL da landing page." }));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Informe a URL da landing page.");
    expect(host.textContent).not.toContain("em andamento");
    expect(mocks.post).not.toHaveBeenCalled();
  });
});
