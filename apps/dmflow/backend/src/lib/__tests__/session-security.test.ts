import { beforeEach, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ authSession: { findFirst: vi.fn() }, workspaceMember: { findUnique: vi.fn() } }));
vi.mock("../prisma", () => ({ prisma: db }));
import { requireAuth } from "../auth";
import { safeRequestLog } from "../safe-logging";
beforeEach(() => { vi.clearAllMocks(); db.workspaceMember.findUnique.mockResolvedValue({ role: "OWNER" }); });
async function authenticate(user: object) {
  const req: any = { jwtVerify: vi.fn(), user, headers: { "x-workspace-id": "w" } };
  const reply: any = { status: vi.fn().mockReturnThis(), send: vi.fn() };
  await requireAuth(req, reply); return { req, reply };
}
it("rejeita JWT legado sem expiração e sem sessão", async () => {
  const { reply } = await authenticate({ sub: "u" });
  expect(reply.status).toHaveBeenCalledWith(401);
  expect(db.authSession.findFirst).not.toHaveBeenCalled();
});
it("rejeita sessão revogada mesmo com assinatura válida", async () => {
  db.authSession.findFirst.mockResolvedValue(null);
  const { reply } = await authenticate({ sub: "u", jti: "s", exp: 9999999999, purpose: "session" });
  expect(reply.status).toHaveBeenCalledWith(401);
  expect(db.workspaceMember.findUnique).not.toHaveBeenCalled();
});
it("aceita sessão ativa e valida o workspace", async () => {
  db.authSession.findFirst.mockResolvedValue({ id: "s" });
  const { req, reply } = await authenticate({ sub: "u", jti: "s", exp: 9999999999, purpose: "session" });
  expect(reply.send).not.toHaveBeenCalled(); expect(req.role).toBe("OWNER");
  expect(db.authSession.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ userId: "u", revokedAt: null, expiresAt: { gt: expect.any(Date) } }) }));
});
it("remove tokens e estados das URLs dos logs", () => {
  const logged = safeRequestLog({ id: "r", method: "GET", url: "/auth/magic-link/verify?token=fictitious-secret&state=private", headers: { authorization: "secret" } } as any);
  expect(logged.url).toBe("/auth/magic-link/verify"); expect(JSON.stringify(logged)).not.toContain("secret");
});
