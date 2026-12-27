import Fastify from "fastify";
import cors from "@fastify/cors";
import { expect, it } from "vitest";
import { corsOptions } from "../cors-options";

it.each(["DELETE", "PUT", "PATCH"])("autoriza preflight %s do painel com autenticação e workspace", async method => {
  const app = Fastify();
  await app.register(cors, corsOptions);
  try {
    const response = await app.inject({ method: "OPTIONS", url: "/contacts/test", headers: {
      origin: "https://dmflow.arkitekt.space",
      "access-control-request-method": method,
      "access-control-request-headers": "authorization,content-type,x-workspace-id",
    } });
    expect(response.statusCode).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe("https://dmflow.arkitekt.space");
    expect(String(response.headers["access-control-allow-methods"]).split(",").map(value => value.trim())).toContain(method);
    expect(response.headers["access-control-allow-headers"]).toContain("x-workspace-id");
  } finally { await app.close(); }
});
