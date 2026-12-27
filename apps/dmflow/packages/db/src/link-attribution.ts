import { createHmac, timingSafeEqual } from "node:crypto";
function sign(body: string): string {
  const key = process.env.META_CREDENTIALS_ENCRYPTION_KEY;
  if (!key) throw new Error("Chave de atribuição indisponível");
  return createHmac("sha256", key).update(`dmflow:link:v1:${body}`).digest("base64url");
}
export function createLinkAttribution(linkId: string, flowRunId: string): string {
  const body = Buffer.from(JSON.stringify({ linkId, flowRunId, expires: Date.now() + 30 * 86400_000 })).toString("base64url");
  return `${body}.${sign(body)}`;
}
export function verifyLinkAttribution(token: string, linkId: string): string | null {
  try {
    if (token.length > 2048) return null;
    const [body, given, extra] = token.split(".");
    if (!body || !given || extra) return null;
    const expected = Buffer.from(sign(body)); const received = Buffer.from(given);
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
    const claims = JSON.parse(Buffer.from(body, "base64url").toString());
    return claims.linkId === linkId && typeof claims.flowRunId === "string" && Number.isFinite(claims.expires) && claims.expires > Date.now() ? claims.flowRunId : null;
  } catch { return null; }
}
