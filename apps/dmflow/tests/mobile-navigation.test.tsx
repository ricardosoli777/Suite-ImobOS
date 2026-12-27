// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { SidebarNav } from "../frontend/components/layout/sidebar-nav";
vi.mock("next/navigation", () => ({ usePathname: () => "/settings", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: any) => <a {...props}>{children}</a> }));
vi.mock("../frontend/lib/api", () => ({ api: { post: vi.fn() }, getWorkspaces: () => [{ id: "w", name: "Meu workspace" }], getCurrentWorkspaceId: () => "w", clearSession: vi.fn(), setCurrentWorkspaceId: vi.fn() }));
vi.mock("../frontend/components/theme-picker", () => ({ ThemePicker: () => <span>Tema</span> }));
it("mantém quatro atalhos e Mais, com acesso a todas as opções e workspace", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<SidebarNav />));
    const nav = host.querySelector('nav[aria-label="Navegação principal"]')!;
    expect(nav.querySelectorAll("a")).toHaveLength(4);
    const more = nav.querySelector<HTMLButtonElement>("button")!;
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await act(async () => more.click());
    const menu = host.querySelector("#mobile-more")!;
    expect(menu.querySelectorAll("a")).toHaveLength(6);
    expect(menu.querySelector('a[href="/integrations"]')?.textContent).toContain("Integrações");
    expect(menu.querySelector('a[href="/documentation"]')).not.toBeNull();
    expect(menu.textContent).toContain("Configurações");
    expect(menu.textContent).toContain("Meu workspace");
    expect(menu.textContent).toContain("Sair");
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Fechar menu"]')!.click());
    expect(host.querySelector("#mobile-more")).toBeNull();
  } finally { await act(async () => root.unmount()); host.remove(); }
});
