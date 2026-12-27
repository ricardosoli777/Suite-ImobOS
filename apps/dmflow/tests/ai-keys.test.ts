import { indexedDB } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readAIKey, saveAIKey } from "../frontend/lib/ai-keys";
const storage = new Map<string, string>();
function session(user: string, workspace: string) {
  storage.set("dmflow_token", `header.${Buffer.from(JSON.stringify({ sub: user })).toString("base64url")}.signature`);
  storage.set("dmflow_workspace_id", workspace);
}
beforeEach(() => { storage.clear(); vi.stubGlobal("indexedDB", indexedDB); vi.stubGlobal("window", {}); vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) }); session("u", "w"); });
afterEach(() => vi.unstubAllGlobals());
describe("chaves IA no IndexedDB", () => {
  it("salva, lê, substitui e remove sem usar localStorage para a chave", async () => {
    await saveAIKey("openai", "key-test-private");
    expect(await readAIKey("openai")).toBe("key-test-private");
    expect([...storage.values()]).not.toContain("key-test-private");
    await saveAIKey("openai", "key-new-private"); expect(await readAIKey("openai")).toBe("key-new-private");
    await saveAIKey("openai", ""); expect(await readAIKey("openai")).toBe("");
  });
  it("separa por provedor, workspace e usuário", async () => {
    await saveAIKey("anthropic", "anthropic-private");
    expect(await readAIKey("gemini")).toBe("");
    session("u", "outro"); expect(await readAIKey("anthropic")).toBe("");
    session("other-user", "w"); expect(await readAIKey("anthropic")).toBe("");
    session("u", "w"); expect(await readAIKey("anthropic")).toBe("anthropic-private");
    await saveAIKey("anthropic", "");
  });
});
