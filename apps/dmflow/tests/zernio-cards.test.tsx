import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ZernioConnectionCard } from "../frontend/components/zernio-connection-card";

function render(connected = true, canManage = true, configured = true) {
  return renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ZernioConnectionCard slot="primary" configured={configured} canManage={canManage} refresh={async () => {}} account={configured ? { id: "ig-1", username: "example", connectionMethod: "zernio", connected, checkedAt: "2026-11-01T14:00:00Z", error: connected ? undefined : "Webhook desativado" } : undefined} /></QueryClientProvider>);
}
describe("Zernio-only connection cards", () => {
  it("groups account, status and actions without Meta App configuration", () => {
    const html = render();
    expect(html).toContain("@example");
    expect(html).toContain('aria-label="Instância @example"');
    expect(html).toContain('aria-label="Excluir instância @example"');
    expect(html).toContain("Conectada");
    expect(html).toContain("Testar instância");
    expect(html).toContain("Última verificação");
    expect(html).not.toContain("Meta App");
    expect(html).not.toContain("Page Access Token");
    expect(html).not.toContain('type="password"');
  });
  it("shows a failed connection and a recovery action", () => {
    const html = render(false);
    expect(html).toContain("Atenção");
    expect(html).toContain("Webhook desativado");
    expect(html).toContain("Reconectar");
  });
  it("keeps access management hidden for members", () => {
    const html = render(true, false);
    expect(html).not.toContain("Trocar conta");
    expect(html).not.toContain("Excluir instância");
    expect(html).not.toContain("Gerenciar acesso");
  });
  it("starts a new connection with a single Zernio key form", () => {
    const html = render(false, true, false);
    expect(html).toContain('type="password"');
    expect(html).toContain("Salvar acesso");
    expect(html).not.toContain("App Secret");
  });
});
