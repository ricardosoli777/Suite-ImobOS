import { describe, expect, it } from "vitest";
import { isPublicAddress, postWebhook } from "../safe-webhook";
describe("destinos HTTP", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "::ffff:127.0.0.1", "fc00::1", "fe80::1"])("bloqueia endereço privado %s", (ip) => expect(isPublicAddress(ip)).toBe(false));
  it("aceita endereço global", () => expect(isPublicAddress("8.8.8.8")).toBe(true));
  it.each(["http://example.com", "https://user:password@example.com", "https://example.com:444", "https://127.0.0.1"])("rejeita destino antes de conectar: %s", async (url) => { await expect(postWebhook(url, {})).rejects.toThrow(); });
});
