import { beforeEach, expect, it, vi } from "vitest";
const evalScript = vi.hoisted(() => vi.fn());
vi.mock("../queue", () => ({ connection: { eval: evalScript } }));
import { limitAuthRequest } from "../auth-throttle";
beforeEach(() => vi.clearAllMocks());
it("usa chaves compartilhadas sem e-mail e IP em texto", async () => {
  evalScript.mockResolvedValue(0); await limitAuthRequest("127.0.0.1", "pessoa@example.com");
  expect(evalScript).toHaveBeenCalledOnce();
  expect(JSON.stringify(evalScript.mock.calls[0].slice(2))).not.toMatch(/127\.0\.0\.1|pessoa@example/);
});
it("bloqueia excesso de solicitações", async () => {
  evalScript.mockResolvedValue(1);
  await expect(limitAuthRequest("ip", "e@mail.com")).rejects.toMatchObject({ statusCode: 429 });
});
it("não libera envio quando o Redis falha", async () => {
  evalScript.mockRejectedValue(new Error("Redis offline"));
  await expect(limitAuthRequest("ip", "e@mail.com")).rejects.toMatchObject({ statusCode: 503 });
});
