// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import FlowsPage from "../frontend/app/(dashboard)/flows/page";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
it("apresenta Follow Gate — Comentários apenas em Começar por template, preservando a cópia existente", () => {
  const client = new QueryClient();
  client.setQueryData(["flows"], []);
  const definition = { start: "existing", nodes: [{ id: "existing", type: "message", text: "Conteúdo existente" }] };
  client.setQueryData(["flow-templates"], [{ id: "saved", name: "Follow Gate — Comentários", definition, description: "Descrição existente" }, { id: "personal", name: "Meu orçamento", definition, description: "Pessoal" }]);
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<QueryClientProvider client={client}><FlowsPage /></QueryClientProvider>);
  const sections = [...host.querySelectorAll("section")];
  const starter = sections.find(section => section.querySelector("h2")?.textContent === "Começar por template")!;
  const personal = sections.find(section => section.querySelector("h2")?.textContent === "Meus templates")!;
  expect(starter.textContent).toContain("Follow Gate — Comentários");
  expect(starter.textContent).toContain("Descrição existente");
  expect(personal.textContent).not.toContain("Follow Gate");
  expect(personal.textContent).toContain("Meu orçamento");
  expect(client.getQueryData(["flow-templates"])).toEqual(expect.arrayContaining([expect.objectContaining({ id: "saved", definition })]));
  client.clear();
});
