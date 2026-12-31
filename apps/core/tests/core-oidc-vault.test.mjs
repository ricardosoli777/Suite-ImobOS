import test from "node:test";
import assert from "node:assert/strict";
import { createSign, generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  bindCoreIdentity,
  clearSavedGeminiApiKey,
  clearZodMemories,
  consumeOidcAuthState,
  createCoreSession,
  createOidcAuthState,
  getNeuralPublicConfig,
  getSavedGeminiApiKey,
  getValidCoreSession,
  getWhatsappBriefingConfig,
  getWhatsappBriefingPhone,
  listZodMemories,
  maskApiKey,
  removeZodMemory,
  resolveBoundCoreIdentity,
  revokeCoreSessionsBySubject,
  saveNeuralConfig,
  saveWhatsappBriefingConfig,
  saveZodMemory,
  signVaultCookie,
  verifyVaultCookie,
} from "../lib/core-vault.ts";
import {
  BACKCHANNEL_LOGOUT_EVENT,
  generatePkcePair,
  verifyOidcJwt,
} from "../lib/oidc-crypto.ts";

function withTempVault(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "imobos-core-vault-"));
  const prevDir = process.env.CORE_DATA_DIR;
  const prevKey = process.env.CORE_VAULT_KEY;
  process.env.CORE_DATA_DIR = dir;
  process.env.CORE_VAULT_KEY = "unit-test-master-key-32-bytes-ok!!";
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => {
      if (prevDir === undefined) delete process.env.CORE_DATA_DIR;
      else process.env.CORE_DATA_DIR = prevDir;
      if (prevKey === undefined) delete process.env.CORE_VAULT_KEY;
      else process.env.CORE_VAULT_KEY = prevKey;
      fs.rmSync(dir, { recursive: true, force: true });
    });
}

function makeSignedJwt(privateKey, kid, alg, payload) {
  const headerB64 = Buffer.from(JSON.stringify({ alg, typ: "JWT", kid })).toString("base64url");
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signer = createSign("SHA256");
  signer.update(`${headerB64}.${payloadB64}`);
  const sigB64 = signer.sign(privateKey).toString("base64url");
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

test("cofre AES-256-GCM persiste chave Gemini criptografada e voz", async () => {
  await withTempVault((dir) => {
    const sampleKey = "AIzaSyFakeTestKeyForUnitTestsOnly12345678";
    saveNeuralConfig({ apiKey: sampleKey, voice: "Charon" });

    const rawFile = fs.readFileSync(path.join(dir, "core-vault.json"), "utf8");
    assert.equal(rawFile.includes(sampleKey), false, "Chave não pode aparecer em texto claro no disco");

    const pub = getNeuralPublicConfig();
    assert.equal(pub.hasSavedKey, true);
    assert.equal(pub.maskedKey, maskApiKey(sampleKey));
    assert.equal(pub.voice, "Charon");
    assert.equal(getSavedGeminiApiKey(), sampleKey);

    clearSavedGeminiApiKey();
    const afterClear = getNeuralPublicConfig();
    assert.equal(afterClear.hasSavedKey, false);
    assert.equal(afterClear.voice, "Charon");
    assert.equal(getSavedGeminiApiKey(), "");
  });
});

test("vínculo (iss, sub) deny-by-default, state uso único e backchannel logout", async () => {
  await withTempVault(() => {
    const issuer = "https://auth.imobos.win/realms/imobos";
    const sub = "user-sub-001";
    const email = "owner@imobos.win";

    // Sem vínculo explícito -> negado (zero auto-link por e-mail)
    assert.equal(resolveBoundCoreIdentity(issuer, sub), null);

    const binding = bindCoreIdentity({
      issuer,
      subject: sub,
      email,
      name: "Ricardo",
      role: "superadmin",
      verified: true,
    });
    assert.equal(resolveBoundCoreIdentity(issuer, sub)?.email, email);
    assert.equal(resolveBoundCoreIdentity(issuer, "outro-sub"), null);

    // State OIDC e HMAC cookie
    const { state, nonce, codeVerifier } = createOidcAuthState();
    const signedState = signVaultCookie(state, "oidc-state");
    assert.equal(verifyVaultCookie(signedState, "oidc-state"), state);
    assert.equal(verifyVaultCookie(`${state}.tampered`, "oidc-state"), null);

    const pkce = generatePkcePair(codeVerifier);
    assert.ok(pkce.codeChallenge.length > 20);

    const consumed = consumeOidcAuthState(state);
    assert.equal(consumed?.nonce, nonce);
    assert.equal(consumed?.codeVerifier, codeVerifier);
    // Replay bloqueado
    assert.equal(consumeOidcAuthState(state), null);

    // Sessão válida + revogação por Backchannel Logout
    const session = createCoreSession(binding);
    assert.equal(getValidCoreSession(session.signedCookie)?.email, email);
    const revokedCount = revokeCoreSessionsBySubject(issuer, sub);
    assert.equal(revokedCount, 1);
    assert.equal(getValidCoreSession(session.signedCookie), null);
  });
});

test("validação OIDC JWT (RS256, nonce, alg=none, issuer, audience e logout_token)", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", use: "sig", alg: "RS256" };
  const issuer = "https://auth.imobos.win/realms/imobos";
  const aud = "imobos-core";
  const nowSec = Math.floor(Date.now() / 1000);

  const validToken = makeSignedJwt(privateKey, "k1", "RS256", {
    iss: issuer,
    sub: "sub-jwt-1",
    aud,
    iat: nowSec,
    exp: nowSec + 300,
    nonce: "nonce-ok",
  });
  const claims = await verifyOidcJwt(validToken, {
    expectedIssuer: issuer,
    expectedAudience: aud,
    expectedNonce: "nonce-ok",
    staticKeys: [jwk],
    nowSec,
  });
  assert.equal(claims.sub, "sub-jwt-1");

  // Rejeita alg=none
  const noneHdr = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const noneBody = Buffer.from(JSON.stringify({ iss: issuer, sub: "s", aud, exp: nowSec + 300, nonce: "nonce-ok" })).toString("base64url");
  await assert.rejects(
    verifyOidcJwt(`${noneHdr}.${noneBody}.sig`, {
      expectedIssuer: issuer,
      expectedAudience: aud,
      expectedNonce: "nonce-ok",
      staticKeys: [jwk],
      nowSec,
    }),
  );

  // Rejeita nonce divergente
  await assert.rejects(
    verifyOidcJwt(validToken, {
      expectedIssuer: issuer,
      expectedAudience: aud,
      expectedNonce: "nonce-errado",
      staticKeys: [jwk],
      nowSec,
    }),
  );

  // Rejeita audience divergente
  await assert.rejects(
    verifyOidcJwt(validToken, {
      expectedIssuer: issuer,
      expectedAudience: "outro-client",
      expectedNonce: "nonce-ok",
      staticKeys: [jwk],
      nowSec,
    }),
  );

  // Aceita logout_token válido sem nonce
  const logoutTok = makeSignedJwt(privateKey, "k1", "RS256", {
    iss: issuer,
    sub: "sub-jwt-1",
    aud,
    iat: nowSec,
    events: { [BACKCHANNEL_LOGOUT_EVENT]: {} },
  });
  const logoutClaims = await verifyOidcJwt(logoutTok, {
    expectedIssuer: issuer,
    expectedAudience: aud,
    isLogoutToken: true,
    staticKeys: [jwk],
    nowSec,
  });
  assert.equal(logoutClaims.sub, "sub-jwt-1");
});

test("memória persistente do Zod salva, deduplica, remove e sobrevive entre leituras", async () => {
  await withTempVault(() => {
    const owner = "https://auth.imobos.win/realms/imobos|sub-ricardo";
    assert.deepEqual(listZodMemories(owner), []);

    const first = saveZodMemory(owner, { text: "Chamar Ricardo sempre de senhor.", category: "estilo" });
    assert.equal(first.deduplicated, false);
    assert.equal(first.total, 1);

    const dup = saveZodMemory(owner, { text: "chamar ricardo sempre de senhor.", category: "preferencia" });
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.total, 1);
    assert.equal(dup.entry.category, "preferencia");

    saveZodMemory(owner, { text: "BM ORicaSoares concentra as contas principais.", category: "operacao" });
    assert.equal(listZodMemories(owner).length, 2);

    const rem = removeZodMemory(owner, { term: "ORicaSoares" });
    assert.equal(rem.removed, 1);
    assert.equal(rem.remaining, 1);

    const cleared = clearZodMemories(owner);
    assert.equal(cleared, 1);
    assert.deepEqual(listZodMemories(owner), []);
  });
});

test("whatsappBriefing cifra telefone em AES-256-GCM e expõe apenas máscara", async () => {
  await withTempVault((dir) => {
    const saved = saveWhatsappBriefingConfig({
      enabled: true,
      timeBrt: "07:30",
      phone: "+55 (11) 98765-4321",
      instanceId: "RamonSDR",
    });
    assert.equal(saved.enabled, true);
    assert.equal(saved.timeBrt, "07:30");
    assert.equal(saved.hasPhone, true);
    assert.equal(saved.maskedPhone, "…4321");
    assert.equal(getWhatsappBriefingPhone(), "5511987654321");
    const raw = fs.readFileSync(path.join(dir, "core-vault.json"), "utf8");
    assert.equal(raw.includes("987654321"), false);
    assert.equal(getWhatsappBriefingConfig().maskedPhone, "…4321");
  });
});
