import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AutomationCheckResult } from "../frontend/components/automation-check-result";
import { api } from "../frontend/lib/api";

afterEach(() => vi.unstubAllGlobals());

describe("automation check feedback", () => {
  it("keeps a backend diagnostic error readable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Webhook desativado", detail: "Conta de teste" }), { status: 422 })));
    await expect(api.post("/triggers/test/check", {})).rejects.toThrow("Webhook desativado: Conta de teste");
  });
  it("does not show raw proxy HTML as a diagnostic error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>proxy unavailable</html>", { status: 502 })));
    await expect(api.post("/triggers/test/check", {})).rejects.toThrow("HTTP 502");
  });
  it("renders failed checks and never hides webhook errors", () => {
    const html = renderToStaticMarkup(<AutomationCheckResult result={{ ok: false, checkedAt: new Date().toISOString(), deliveryVerified: false,
      checks: [{ id: "connection", label: "Zernio", ok: false, detail: "Webhook desativado" }], message: "Verificação sem envio de mensagens." }} />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Verificação encontrou pendências");
    expect(html).toContain("Webhook desativado");
    expect(html).toContain("Falhou");
  });
  it("distinguishes a successful configuration check from actual message delivery", () => {
    const html = renderToStaticMarkup(<AutomationCheckResult result={{ ok: true, checkedAt: new Date().toISOString(), deliveryVerified: false,
      checks: [{ id: "connection", label: "Zernio", ok: true, detail: "Conta verificada" }], message: "A entrega no Instagram ainda não foi comprovada." }} />);
    expect(html).toContain("Configuração verificada");
    expect(html).toContain("ainda não foi comprovada");
  });
});
