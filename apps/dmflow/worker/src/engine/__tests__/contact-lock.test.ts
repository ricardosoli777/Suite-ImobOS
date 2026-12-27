import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ execute: vi.fn(), query: vi.fn(), transaction: vi.fn() }));
vi.mock("@dmflow/db", () => ({ getLockPrisma: () => ({ $transaction: mocks.transaction }) }));
import { assertContactLock, withContactLock } from "../contact-lock";
beforeEach(() => { vi.clearAllMocks(); mocks.execute.mockResolvedValue(0); mocks.query.mockResolvedValue([]); mocks.transaction.mockImplementation(async (work: any) => work({ $executeRaw: mocks.execute, $queryRaw: mocks.query })); });
describe("seção protegida por contato", () => {
  it("só executa callback após adquirir lock no pool dedicado", async () => {
    const work = vi.fn(async () => { assertContactLock(); return "ok"; });
    expect(await withContactLock("account-1", "sender-1", work)).toBe("ok");
    expect(mocks.query.mock.invocationCallOrder[0]).toBeLessThan(work.mock.invocationCallOrder[0]);
    expect(mocks.query.mock.calls[0][1]).toBe("dmflow:account-1:sender-1");
  });
  it("falha na aquisição não inicia efeito", async () => {
    mocks.query.mockRejectedValueOnce(new Error("lock timeout"));
    const work = vi.fn(async () => {});
    await expect(withContactLock("account-1", "sender-1", work)).rejects.toThrow("lock timeout");
    expect(work).not.toHaveBeenCalled();
  });
});
