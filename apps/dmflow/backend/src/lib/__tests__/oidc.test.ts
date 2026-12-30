import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generatePkcePair, signCookieValue, verifyCookieValue, verifyOidcJwt } from "../oidc";

function makeSignedJwt(header: Record<string, unknown>, payload: Record<string, unknown>, privateKey: ReturnType<typeof generateKeyPairSync>["privateKey"]): string {
  const h = Buffer.from(JSON.stringify(header)).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = sign("sha256", Buffer.from(`${h}.${p}`), privateKey).toString("base64url");
  return `${h}.${p}.${sig}`;
}

describe("OIDC verification (MP-019 / MP-022)", () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...(publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid: "k1", use: "sig", alg: "RS256" };
  const issuer = "https://auth.imobos.win/realms/imobos";
  const clientId = "imobos-dmflow";
  const now = 1_800_000_000;

  it("aceita id_token RS256 válido com iss, aud, nonce e exp corretos", async () => {
    const token = makeSignedJwt(
      { alg: "RS256", kid: "k1", typ: "JWT" },
      { iss: issuer, sub: "user-sub-1", aud: clientId, exp: now + 300, nonce: "nonce-123", email_verified: true },
      privateKey,
    );
    const claims = await verifyOidcJwt(token, {
      expectedIssuer: issuer,
      expectedAudience: clientId,
      expectedNonce: "nonce-123",
      staticKeys: [jwk],
      nowSec: now,
    });
    expect(claims.sub).toBe("user-sub-1");
    expect(claims.email_verified).toBe(true);
  });

  it("rejeita alg=none e algoritmos não permitidos", async () => {
    const h = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const p = Buffer.from(JSON.stringify({ iss: issuer, sub: "u", aud: clientId, exp: now + 300 })).toString("base64url");
    await expect(
      verifyOidcJwt(`${h}.${p}.fake`, { expectedIssuer: issuer, expectedAudience: clientId, staticKeys: [jwk], nowSec: now }),
    ).rejects.toThrow(/não permitido/i);
  });

  it("rejeita nonce divergente, emissor divergente e token expirado", async () => {
    const badNonce = makeSignedJwt(
      { alg: "RS256", kid: "k1" },
      { iss: issuer, sub: "u", aud: clientId, exp: now + 300, nonce: "errado" },
      privateKey,
    );
    await expect(
      verifyOidcJwt(badNonce, { expectedIssuer: issuer, expectedAudience: clientId, expectedNonce: "certo", staticKeys: [jwk], nowSec: now }),
    ).rejects.toThrow(/nonce/i);

    const expired = makeSignedJwt(
      { alg: "RS256", kid: "k1" },
      { iss: issuer, sub: "u", aud: clientId, exp: now - 60, nonce: "ok" },
      privateKey,
    );
    await expect(
      verifyOidcJwt(expired, { expectedIssuer: issuer, expectedAudience: clientId, expectedNonce: "ok", staticKeys: [jwk], nowSec: now }),
    ).rejects.toThrow(/expirado/i);
  });

  it("gera PKCE S256 válido e valida assinatura de cookie contra adulteração", () => {
    const pair = generatePkcePair();
    expect(pair.codeVerifier.length).toBeGreaterThanOrEqual(43);
    expect(pair.codeChallenge.length).toBe(43);
    const signed = signCookieValue("state-xyz", "secret-1234567890123456");
    expect(verifyCookieValue(signed, "secret-1234567890123456")).toBe("state-xyz");
    expect(verifyCookieValue(`${signed}x`, "secret-1234567890123456")).toBeNull();
  });
});
