import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ counts: vi.fn(), workers: vi.fn() }));
vi.mock("../queue", () => ({ instagramEventsQueue: { getJobCounts: mocks.counts, getWorkers: mocks.workers } }));
import { checkEventQueue } from "../queue-health";

beforeEach(() => { vi.useFakeTimers(); mocks.counts.mockReset(); mocks.workers.mockReset(); });
afterEach(() => vi.useRealTimers());

describe("event queue diagnostics", () => {
  it("limits Redis waits and returns an actionable failure", async () => {
    mocks.counts.mockReturnValue(new Promise(() => {}));
    mocks.workers.mockResolvedValue([]);
    const result = checkEventQueue();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await result).toMatchObject({ connected: false, workerCount: 0, error: expect.any(String) });
    expect(vi.getTimerCount()).toBe(0);
  });
  it("cleans up the timeout after a successful check", async () => {
    mocks.counts.mockResolvedValue({ waiting: 0 });
    mocks.workers.mockResolvedValue([{ id: "worker-1" }]);
    expect(await checkEventQueue()).toEqual({ connected: true, workerCount: 1, counts: { waiting: 0 } });
    expect(vi.getTimerCount()).toBe(0);
  });
});
