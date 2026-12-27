import { afterEach, describe, expect, it, vi } from "vitest";
import { createLinkAttribution, verifyLinkAttribution } from "../link-attribution";
const original = process.env.META_CREDENTIALS_ENCRYPTION_KEY;
afterEach(() => { vi.useRealTimers(); if (original === undefined) delete process.env.META_CREDENTIALS_ENCRYPTION_KEY; else process.env.META_CREDENTIALS_ENCRYPTION_KEY = original; });
describe("atribuição de clique assinada", () => {
  it("vincula execução ao link e rejeita adulteração", () => {
    process.env.META_CREDENTIALS_ENCRYPTION_KEY = "test-key";
    const token = createLinkAttribution("link-1", "run-1");
    expect(verifyLinkAttribution(token, "link-1")).toBe("run-1");
    expect(verifyLinkAttribution(token, "link-2")).toBeNull();
    expect(verifyLinkAttribution(token + "x", "link-1")).toBeNull();
  });
  it("expiração não inventa atribuição", () => {
    process.env.META_CREDENTIALS_ENCRYPTION_KEY = "test-key";
    vi.useFakeTimers(); const token = createLinkAttribution("link-1", "run-1");
    vi.advanceTimersByTime(31 * 86400_000);
    expect(verifyLinkAttribution(token, "link-1")).toBeNull();
  });
});
