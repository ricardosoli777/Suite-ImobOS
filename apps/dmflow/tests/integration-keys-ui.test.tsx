// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn(), role: "OWNER" }));
vi.mock("@/lib/api", () => ({ api: mocks, getCurrentWorkspaceId: () => "w1", getWorkspaces: () => [{ id: "w1", role: mocks.role }] }));
import { IntegrationKeys } from "../frontend/components/integration-keys";

it("emite somente no envio, oculta segredo e confirma revogação", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mocks.role = "OWNER";
  mocks.get.mockResolvedValue([{ id: "k1", name: "Publicador", revokedAt: null }]);
  mocks.post.mockResolvedValue({ id: "k1", token: "dmf_test_secret" });
  mocks.delete.mockResolvedValue(undefined);
  const host = document.createElement("div"), root = createRoot(host);
  const click = async (text: string) => { await act(async () => Array.from(host.querySelectorAll("button")).find(b => b.textContent === text)!.click()); };
  try {
    await act(async () => root.render(<IntegrationKeys base="https://example.test" />));
    expect(mocks.post).not.toHaveBeenCalled();
    await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(host.querySelector('input[value="dmf_test_secret"]')).not.toBeNull();
    expect(localStorage.length).toBe(0);
    await click("Já guardei, ocultar chave");
    expect(host.textContent).not.toContain("dmf_test_secret");
    await click("Revogar"); expect(mocks.delete).not.toHaveBeenCalled();
    await click("Confirmar revogação"); expect(mocks.delete).toHaveBeenCalledWith("/integration-keys/k1");
  } finally { await act(async () => root.unmount()); }
});

it("não consulta nem oferece emissão para membro sem permissão", async () => {
  mocks.role = "MEMBER"; mocks.get.mockClear();
  const host = document.createElement("div"), root = createRoot(host);
  try {
    await act(async () => root.render(<IntegrationKeys base="https://example.test" />));
    expect(mocks.get).not.toHaveBeenCalled(); expect(host.querySelector("form")).toBeNull();
  } finally { await act(async () => root.unmount()); }
});
