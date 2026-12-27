// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TriggersPage from "../frontend/app/(dashboard)/triggers/page";
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../frontend/lib/api", () => ({ api: mocks }));
let host: HTMLDivElement, root: Root, client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks(); (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState({}, "", "/triggers?flowId=flow");
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); host.remove(); window.history.replaceState({}, "", "/"); });
async function mount(state: string) {
  client.setQueryData(["flows"], [{ id: "flow", name: "Produto", state, generation: { suggestedTrigger: { type: "dm_keyword", keyword: "QUERO" } } }]);
  client.setQueryData(["triggers"], []); client.setQueryData(["instagram-accounts"], []);
  await act(async () => root.render(<QueryClientProvider client={client}><TriggersPage /></QueryClientProvider>));
}
it("seleciona fluxo aprovado e sugestão da IA sem criar ou ativar gatilho", async () => {
  await mount("ready");
  expect([...host.querySelectorAll("select")].some(select => select.value === "flow")).toBe(true);
  expect([...host.querySelectorAll('button[aria-pressed="true"]')].some(button => button.textContent === "DM com palavra-chave")).toBe(true);
  expect([...host.querySelectorAll("input")].some(input => input.value === "QUERO")).toBe(true);
  expect(mocks.post).not.toHaveBeenCalled();
});
it("recusa atalho para rascunho e mantém aprovação pendente", async () => {
  await mount("draft");
  expect([...host.querySelectorAll("select")].some(select => select.value === "flow")).toBe(false);
  expect(host.textContent).toContain("Salvar e aprovar antes de conectar");
  expect(host.querySelector<HTMLOptionElement>('option[value="flow"]')?.disabled).toBe(true);
  expect(mocks.post).not.toHaveBeenCalled();
});
