import { beforeEach, expect, it, vi } from "vitest";
const tx = vi.hoisted(() => ({ $executeRaw: vi.fn(), $queryRaw: vi.fn(), workspaceMember: { findFirst: vi.fn(), count: vi.fn(), update: vi.fn(), delete: vi.fn() } }));
vi.mock("../prisma", () => ({ prisma: { $transaction: (callback: any) => callback(tx) } }));
import { changeMembership } from "../membership-service";
beforeEach(() => { vi.clearAllMocks(); tx.workspaceMember.findFirst.mockResolvedValueOnce({ role: "OWNER" }).mockResolvedValueOnce({ id: "m", userId: "u", role: "OWNER" }); });
it("impede rebaixamento do último proprietário", async () => {
  tx.workspaceMember.count.mockResolvedValue(1);
  expect((await changeMembership("w", "u", "m", "ADMIN")).code).toBe(409);
  expect(tx.workspaceMember.update).not.toHaveBeenCalled();
  expect(tx.$queryRaw).toHaveBeenCalledOnce();
});
it("permite rebaixamento com outro proprietário", async () => {
  tx.workspaceMember.count.mockResolvedValue(2);
  expect((await changeMembership("w", "u", "m", "ADMIN")).code).toBe(200);
  expect(tx.workspaceMember.update).toHaveBeenCalledOnce();
});
it("não permite excluir a própria participação", async () => {
  expect((await changeMembership("w", "u", "m", null)).code).toBe(400);
  expect(tx.workspaceMember.delete).not.toHaveBeenCalled();
});
