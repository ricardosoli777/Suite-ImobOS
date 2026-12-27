import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import TriggersPage from "../frontend/app/(dashboard)/triggers/page";
function render(type: string, keyword: string | null) {
 const client = new QueryClient();
 client.setQueryData(["triggers"], [{ id: "test", type, keyword, postId: "post-123", active: false, hitCount: 0, flow: { name: "Teste" } }]);
 return renderToStaticMarkup(<QueryClientProvider client={client}><TriggersPage /></QueryClientProvider>);
}
describe("palavra-chave na lista de automações", () => {
 it.each(["comment", "dm_keyword"])("exibe a palavra salva e edição para %s", type => {
  const html = render(type, "QUERO");
  expect(html).toContain("Palavra-chave: QUERO");
  expect(html).toContain("Editar palavra-chave");
  if (type === "comment") expect(html).toContain("post-123");
 });
 it("explica quando o comentário não tem filtro", () => {
  expect(render("comment", null)).toContain("Qualquer comentário (sem palavra-chave)");
 });
});
