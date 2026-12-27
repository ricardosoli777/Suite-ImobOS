// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { indexedDB } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AIFlowCreator } from "../frontend/components/flow-editor/ai-flow-creator";
import { readAIKey, saveAIKey } from "../frontend/lib/ai-keys";
const post = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../frontend/lib/api", async original => ({ ...await original<typeof import("../frontend/lib/api")>(), api: { post } }));
let host: HTMLDivElement, root: Root, client: QueryClient;
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("indexedDB", indexedDB);
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear(); sessionStorage.clear();
  localStorage.setItem("dmflow_token", `header.${btoa(JSON.stringify({ sub: "key-ui-user" }))}.signature`);
  localStorage.setItem("dmflow_workspace_id", "workspace");
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(async () => {
  await act(async () => root.unmount()); client.clear(); host.remove();
  await Promise.all(["openai", "anthropic", "gemini"].map(provider => saveAIKey(provider as any, "")));
  vi.unstubAllGlobals();
});
async function mount() {
  await act(async () => { root.render(<QueryClientProvider client={client}><AIFlowCreator /></QueryClientProvider>); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); });
}
async function click(label: string) {
  const button = [...host.querySelectorAll("button")].find(button => button.textContent === label)!;
  expect(button).toBeTruthy();
  await act(async () => { button.click(); await new Promise(resolve => setTimeout(resolve, 30)); });
}
it("detecta chave existente e mostra ícone sem reexibir o segredo", async () => {
  await saveAIKey("gemini", "gemini-private-key");
  await mount();
  expect(host.querySelector('[aria-label="Chave de IA salva neste navegador"]')).toBeTruthy();
  await click("Criar com IA");
  expect(host.querySelector("select")?.value).toBe("gemini");
  expect(host.textContent).toContain("Chave salva neste navegador para Gemini");
  expect(host.innerHTML).not.toContain("gemini-private-key");
});
it("salva sem depender do provedor e conserva chave, provedor e modelo após remontar", async () => {
  await mount(); await click("Criar com IA");
  await act(async () => {
    const select = host.querySelector("select")!; select.value = "anthropic"; select.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 30));
  });
  await act(async () => {
    const input = host.querySelector<HTMLInputElement>('input[type="password"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "anthropic-private-key");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("Salvar chave");
  expect(await readAIKey("anthropic")).toBe("anthropic-private-key");
  expect(post).not.toHaveBeenCalled();
  const model = host.querySelectorAll("select")[1];
  const selectedModel = model.options[1].value;
  await act(async () => { model.value = selectedModel; model.dispatchEvent(new Event("change", { bubbles: true })); });
  await act(async () => root.unmount()); root = createRoot(host);
  await mount(); await click("Criar com IA");
  expect(host.querySelectorAll("select")[0].value).toBe("anthropic");
  expect(host.querySelectorAll("select")[1].value).toBe(selectedModel);
  expect(host.textContent).toContain("Chave salva neste navegador para Anthropic");
  expect(host.querySelector<HTMLInputElement>('input[type="password"]')?.value).toBe("");
});

it("mantem ditado apos pausa e permite revisar antes de gerar", async () => {
  let speech: any;
  class Recognition {
    start = vi.fn();
    stop = vi.fn();
    constructor() { speech = this; }
  }
  (window as any).SpeechRecognition = Recognition;
  await saveAIKey("openai", "test-key");
  post.mockResolvedValue({ id: "job", phase: "generating" });
  await mount(); await click("Criar com IA");
  const mic = host.querySelector<HTMLButtonElement>('[aria-label="Ditado por voz"]')!;
  await act(async () => mic.click());
  await act(async () => {
    speech.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "Pergunte o nome e interesse do cliente" } }] });
    speech.onend();
  });
  expect(speech.start).toHaveBeenCalledTimes(2);
  expect(mic.getAttribute("aria-pressed")).toBe("true");
  expect(post).not.toHaveBeenCalled();
  await act(async () => mic.click());
  expect(speech.stop).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalled();
  await act(async () => {
    speech.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "e depois peca o telefone" } }] });
    speech.onend();
    await new Promise(resolve => setTimeout(resolve, 30));
  });
  expect(post).not.toHaveBeenCalled();
  const description = host.querySelector<HTMLTextAreaElement>('textarea')!;
  expect(description.disabled).toBe(false);
  expect(description.value).toBe("Pergunte o nome e interesse do cliente e depois peca o telefone");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(description, description.value + " e finalize");
    description.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("Construir fluxo");
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith("/flow-ai/generations", expect.objectContaining({ description: "Pergunte o nome e interesse do cliente e depois peca o telefone e finalize" }), expect.anything());
  delete (window as any).SpeechRecognition;
});

it("mostra entradas e envia DM livre como escolha explícita sem conectar gatilho", async () => {
  await saveAIKey("openai", "test-key"); post.mockResolvedValue({ id: "job", phase: "generating" });
  await mount(); await click("Criar com IA");
  expect(host.querySelectorAll('[role="radio"]')).toHaveLength(5);
  await click("DM livre · resposta padrão");
  expect(host.querySelector('[role="radio"][aria-checked="true"]')?.textContent).toBe("DM livre · resposta padrão");
  expect(host.textContent).toContain("não acionaram uma palavra-chave");
  await act(async () => {
    const area = host.querySelector("textarea")!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Responda dúvidas de preço e entrega com opções por interesse");
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("Construir fluxo");
  expect(post).toHaveBeenCalledWith("/flow-ai/generations", expect.objectContaining({ entryMode: "dm_default" }), expect.anything());
  expect(host.querySelector('a[href*="/triggers"]')).toBeNull();
});
