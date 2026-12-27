import { describe, expect, it, vi } from "vitest";
import { runJobOnce } from "../job-once";
function job() { const value = { data: {} as Record<string, unknown>, updateData: vi.fn(async (data: Record<string, unknown>) => { value.data = data; }) }; return value; }
describe("jobs com efeitos externos", () => {
  it("execução já confirmada não repete efeitos", async () => {
    const value = job(); const work = vi.fn(async () => {});
    await runJobOnce(value as any, work); await runJobOnce(value as any, work);
    expect(work).toHaveBeenCalledTimes(1); expect(value.data.executionState).toBe("completed");
  });
  it("falha depois do início registra incerteza e impede repetição automática", async () => {
    const value = job(); const work = vi.fn(async () => { throw new Error("timeout"); });
    await expect(runJobOnce(value as any, work)).rejects.toThrow("timeout");
    await expect(runJobOnce(value as any, work)).rejects.toThrow("incerto");
    expect(work).toHaveBeenCalledTimes(1); expect(value.data.executionState).toBe("uncertain");
  });
});
