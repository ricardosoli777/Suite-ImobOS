// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ZernioConnectionCard } from "../frontend/components/zernio-connection-card";

const mocks = vi.hoisted(() => ({ remove: vi.fn() }));
vi.mock("../frontend/lib/api", () => ({ api: { delete: mocks.remove } }));
let host: HTMLDivElement, root: Root, client: QueryClient;
const refresh = vi.fn(), onRemoved = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  client = new QueryClient();
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); host.remove(); vi.restoreAllMocks(); });
async function remove(confirmed: boolean) {
  vi.spyOn(window, "confirm").mockReturnValue(confirmed);
  await act(async () => root.render(<QueryClientProvider client={client}><ZernioConnectionCard slot="primary" configured canManage account={{ id: "ig-1", username: "example", connected: true, connectionMethod: "zernio" }} refresh={refresh} onRemoved={onRemoved} /></QueryClientProvider>));
  await act(async () => { host.querySelector<HTMLButtonElement>('button[title="Excluir instância"]')!.click(); });
}
it("keeps the instance when deletion is cancelled", async () => {
  await remove(false);
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(onRemoved).not.toHaveBeenCalled();
});
it("deletes the selected instance and refreshes after confirmation", async () => {
  mocks.remove.mockResolvedValue(undefined);
  await remove(true);
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(mocks.remove).toHaveBeenCalledWith("/instagram-accounts/ig-1");
  expect(onRemoved).toHaveBeenCalledOnce();
});
it("keeps the card and displays a deletion error", async () => {
  mocks.remove.mockRejectedValue(new Error("Webhook indisponível"));
  await remove(true);
  await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toBe("Webhook indisponível"));
  expect(onRemoved).not.toHaveBeenCalled();
  expect(refresh).not.toHaveBeenCalled();
});
