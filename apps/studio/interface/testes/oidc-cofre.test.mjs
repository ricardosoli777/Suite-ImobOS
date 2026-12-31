import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { criarCofre } from '../youtube/cofre.mjs';
import { criarOidc, verifyRs256JwtSync } from '../oidc.mjs';

function b64u(input) {
  return Buffer.from(input).toString('base64url');
}

function makeRsaKeypair(kid = 'test-rsa-1') {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' };
  return { publicKey, privateKey, jwk };
}

function signJwt(header, payload, privateKey) {
  const h = b64u(JSON.stringify(header));
  const p = b64u(JSON.stringify(payload));
  const signingInput = Buffer.from(`${h}.${p}`, 'ascii');
  if (header.alg !== 'RS256') {
    return `${h}.${p}.${b64u('ignored')}`;
  }
  const sig = crypto.sign('RSA-SHA256', signingInput, privateKey);
  return `${h}.${p}.${b64u(sig)}`;
}

test('cofre AES-256-GCM faz round-trip, rejeita chave/entropia errada e adulteracao', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imobos-cofre-'));
  const arq = path.join(dir, 'cofre.dat');
  try {
    const c1 = criarCofre({ arquivo: arq, area: 'Teste', entropia: 'ent-a', chaveMestra: 'chave-mestra-forte-01' });
    await c1.gravar('gemini', 'valor-secreto-xyz');
    assert.equal(await c1.ler('gemini'), 'valor-secreto-xyz');

    // Outra instancia com mesma chave e entropia le o valor
    const c2 = criarCofre({ arquivo: arq, area: 'Teste', entropia: 'ent-a', chaveMestra: 'chave-mestra-forte-01' });
    assert.equal(await c2.ler('gemini'), 'valor-secreto-xyz');

    // Chave errada falha fechado
    const cWrongKey = criarCofre({ arquivo: arq, area: 'Teste', entropia: 'ent-a', chaveMestra: 'outra-chave-errada' });
    await assert.rejects(() => cWrongKey.ler('gemini'));

    // Entropia errada falha fechado
    const cWrongEnt = criarCofre({ arquivo: arq, area: 'Teste', entropia: 'ent-b', chaveMestra: 'chave-mestra-forte-01' });
    await assert.rejects(() => cWrongEnt.ler('gemini'));

    // Payload adulterado falha fechado (GCM authTag)
    const raw = fs.readFileSync(arq);
    raw[raw.length - 1] ^= 0xff;
    fs.writeFileSync(arq, raw);
    const cTampered = criarCofre({ arquivo: arq, area: 'Teste', entropia: 'ent-a', chaveMestra: 'chave-mestra-forte-01' });
    await assert.rejects(() => cTampered.ler('gemini'));

    // apagar + zerar
    await c1.apagar('gemini');
    assert.equal(await c1.ler('gemini'), null);
    await c1.zerar();
    assert.equal(fs.existsSync(arq), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('verifyRs256JwtSync aceita RS256 valido e rejeita alg invalido, chave errada e claims invalidas', () => {
  const k1 = makeRsaKeypair('kid-1');
  const k2 = makeRsaKeypair('kid-2');
  const issuer = 'https://auth.imobos.win/realms/imobos';
  const clientId = 'imobos-studio';
  const nowSec = Math.floor(Date.now() / 1000);
  const jwks = new Map([['kid-1', k1.jwk]]);
  const header = { alg: 'RS256', typ: 'JWT', kid: 'kid-1' };
  const payload = {
    iss: issuer,
    sub: 'sub-ricardo-1',
    aud: clientId,
    exp: nowSec + 300,
    nbf: nowSec - 10,
    nonce: 'nonce-ok',
  };

  const valid = signJwt(header, payload, k1.privateKey);
  const claims = verifyRs256JwtSync(valid, {
    expectedIssuer: issuer,
    expectedClientId: clientId,
    expectedNonce: 'nonce-ok',
    jwksByKid: jwks,
    nowSec,
  });
  assert.equal(claims.sub, 'sub-ricardo-1');

  for (const alg of ['none', 'HS256']) {
    const bad = signJwt({ ...header, alg }, payload, k1.privateKey);
    assert.throws(() => verifyRs256JwtSync(bad, { expectedIssuer: issuer, expectedClientId: clientId, jwksByKid: jwks, nowSec }));
  }

  const wrongKey = signJwt(header, payload, k2.privateKey);
  assert.throws(() => verifyRs256JwtSync(wrongKey, { expectedIssuer: issuer, expectedClientId: clientId, jwksByKid: jwks, nowSec }));

  const parts = valid.split('.');
  const tampered = `${parts[0]}.${b64u(JSON.stringify({ ...payload, sub: 'evil' }))}.${parts[2]}`;
  assert.throws(() => verifyRs256JwtSync(tampered, { expectedIssuer: issuer, expectedClientId: clientId, jwksByKid: jwks, nowSec }));

  for (const [p, expectedNonce] of [
    [{ ...payload, exp: nowSec - 120 }, 'nonce-ok'],
    [{ ...payload, iss: 'https://evil.example/realms/imobos' }, 'nonce-ok'],
    [{ ...payload, aud: 'outro-client' }, 'nonce-ok'],
    [{ ...payload, nonce: 'nonce-errado' }, 'nonce-ok'],
  ]) {
    const tok = signJwt(header, p, k1.privateKey);
    assert.throws(() => verifyRs256JwtSync(tok, { expectedIssuer: issuer, expectedClientId: clientId, expectedNonce, jwksByKid: jwks, nowSec }));
  }
});

test('criarOidc: PKCE uso unico, fail-closed (iss,sub), sessao hash e backchannel logout', async () => {
  const k1 = makeRsaKeypair('studio-kid-1');
  const issuer = 'https://auth.imobos.win/realms/imobos';
  const clientId = 'imobos-studio';

  const fakeFetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/.well-known/openid-configuration')) {
      return new Response(JSON.stringify({
        authorization_endpoint: `${issuer}/protocol/openid-connect/auth`,
        token_endpoint: `${issuer}/protocol/openid-connect/token`,
        jwks_uri: `${issuer}/protocol/openid-connect/certs`,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (u.endsWith('/protocol/openid-connect/certs')) {
      return new Response(JSON.stringify({ keys: [k1.jwk] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`URL inesperada: ${u}`);
  };

  const oidc = criarOidc({
    dbPath: ':memory:',
    fetchImpl: fakeFetch,
    getConfig: () => ({
      enabled: true,
      issuer,
      internalIssuer: issuer,
      clientId,
      clientSecret: 'test-secret',
      redirectUri: 'https://studio.imobos.win/auth/oidc/callback',
      postLogoutUri: 'https://studio.imobos.win/',
      clockSkewSec: 30,
    }),
  });

  try {
    assert.equal(oidc.isConfigured(), true);
    const req = await oidc.createAuthRequest();
    const u = new URL(req.authUrl);
    assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
    const saved1 = oidc.consumeAuthState(req.state);
    assert.equal(saved1.nonce, req.nonce);
    // replay bloqueado
    assert.equal(oidc.consumeAuthState(req.state), null);

    // fail-closed: sem vinculo retorna null
    assert.equal(oidc.resolveIdentity(issuer, 'sub-nao-vinculado'), null);

    // vinculo explicito
    oidc.bindIdentity({ iss: issuer, sub: 'sub-ricardo', role: 'admin', email: 'suporte@ricardosoares.ia.br', name: 'Ricardo' });
    const id = oidc.resolveIdentity(issuer, 'sub-ricardo');
    assert.equal(id.role, 'admin');

    // sessao
    const { token } = oidc.createSession(id);
    const loaded = oidc.getSession(token);
    assert.equal(loaded.sub, 'sub-ricardo');
    assert.equal(oidc.getSession('token-invalido'), null);

    // backchannel logout token valido revoga sessao
    const nowSec = Math.floor(Date.now() / 1000);
    const logoutTok = signJwt(
      { alg: 'RS256', typ: 'JWT', kid: 'studio-kid-1' },
      {
        iss: issuer,
        sub: 'sub-ricardo',
        aud: clientId,
        iat: nowSec,
        exp: nowSec + 120,
        events: { 'http://schemas.openid.net/event/backchannel-logout': {} },
      },
      k1.privateKey,
    );
    const verifiedLogout = await oidc.verifyLogoutToken(logoutTok, nowSec);
    assert.equal(verifiedLogout.sub, 'sub-ricardo');
    assert.equal(oidc.destroySessionsByIdentity(verifiedLogout.iss, verifiedLogout.sub), 1);
    assert.equal(oidc.getSession(token), null);

    // logout_token com nonce deve ser rejeitado
    const badLogout = signJwt(
      { alg: 'RS256', typ: 'JWT', kid: 'studio-kid-1' },
      {
        iss: issuer,
        sub: 'sub-ricardo',
        aud: clientId,
        nonce: 'proibido',
        iat: nowSec,
        exp: nowSec + 120,
        events: { 'http://schemas.openid.net/event/backchannel-logout': {} },
      },
      k1.privateKey,
    );
    await assert.rejects(() => oidc.verifyLogoutToken(badLogout, nowSec));
  } finally {
    oidc.close();
  }
});
