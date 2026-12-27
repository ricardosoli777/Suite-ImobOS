// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { UsageGuide } from "../frontend/components/ui/usage-guide";
it("explica simulação no mouse e teclado, preservando clique e acessibilidade", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<><UsageGuide /><button title="Simular">Simular</button></>));
    const button = host.querySelector("button")!;
    await act(async () => button.dispatchEvent(new Event("pointerover", { bubbles: true })));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain("sem enviar mensagens reais");
    expect(button.getAttribute("aria-describedby")).toBeTruthy();
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    expect(button.title).toBe("Simular");
    await act(async () => button.focus());
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull();
    await act(async () => button.click());
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  } finally { await act(async () => root.unmount()); host.remove(); }
});
