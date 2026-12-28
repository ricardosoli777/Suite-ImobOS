import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  requireStaffApi: vi.fn(),
  rows: new Map<string, { sealed: string; last4: string }>(),
  tellAgent: vi.fn(),
  readAgentProvider: vi.fn(),
  readAgentLogin: vi.fn(),
  checkCodex: vi.fn(),
  readCodex: vi.fn(),
  log: vi.fn(),
  provider: vi.fn(),
}));
vi.mock('@madison/core/logger', () => ({ logger: { info: h.log, warn: h.log, error: h.log } }));
vi.mock('@/libs/auth', () => ({ requireStaffApi: h.requireStaffApi }));
vi.mock('@madison/core/db', () => ({ getDb: () => ({}) }));
vi.mock('@madison/core/madison/repositories/secrets.repository', () => ({
  findSecret: async (_db: unknown, { name }: { name: string }) => h.rows.get(name) ?? null,
  putSecret: async (_db: unknown, { name, sealed, last4 }: { name: string; sealed: string; last4: string }) =>
    void h.rows.set(name, { sealed, last4 }),
  deleteSecret: async (_db: unknown, { name }: { name: string }) => void h.rows.delete(name),
}));
vi.mock('@madison/core/madison/services/agent-client', () => ({
  tellAgentModelChoiceChanged: h.tellAgent,
  readAgentProvider: h.readAgentProvider,
  readAgentLogin: h.readAgentLogin,
  checkAgentCodexLogin: h.checkCodex,
  readAgentCodexSignIn: h.readCodex,
}));
// The real services, without the rest of the index.
vi.mock('@madison/core/madison', async () => ({
  ...(await import('@madison/core/madison/providers/catalog')),
  ...(await import('@madison/core/madison/secrets/anthropic-key')),
  ...(await import('@madison/core/madison/secrets/provider-key')),
  ...(await import('@madison/core/madison/setup/change-provider')),
  ...(await import('@madison/core/madison/services/agent-client')),
}));

import { GET as CHOICE_FOR_AGENT } from '../../internal/madison/model-choice/route';
import { GET as KEY_FOR_AGENT } from '../../internal/madison/provider-key/[name]/route';
import { POST as CHECK_CODEX } from '../model/codex-login/route';
import { DELETE as DELETE_KEY, PUT as PUT_KEY } from '../model/keys/[name]/route';
import { GET as CATALOG_GET } from '../model/catalog/route';
import { GET, PUT } from '../model/route';

// In parts, so that the secret scan does not take a made-up key for a real one.
const OPENAI_KEY = ['sk', 'proj', 'typed-by-a-person-abcdefghijklmnop-wxyz'].join('-');
const CALLBACK = 'callback-token-of-the-agent-service';
const SITE = 'http://127.0.0.1:3000';
const request = (method: string, path: string, { body, origin = SITE }: { body?: unknown; origin?: string } = {}) =>
  new Request(`${SITE}${path}`, {
    method,
    headers: { host: '127.0.0.1:3000', origin },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const segment = (name: string) => ({ params: Promise.resolve({ name }) });
const keyFor = (name: string, token = CALLBACK) =>
  KEY_FOR_AGENT(
    new Request(`http://web:3000/api/internal/madison/provider-key/${name}`, { headers: { authorization: `Bearer ${token}` } }),
    segment(name),
  );
const choiceFor = (token = CALLBACK) =>
  CHOICE_FOR_AGENT(new Request('http://web:3000/api/internal/madison/model-choice', { headers: { authorization: `Bearer ${token}` } }));
const agent = (keysInSettings = { openai: false, gemini: false, endpoint: false }) => ({
  provider: {
    chosen: 'claude',
    chosenFrom: null,
    running: 'claude',
    available: ['claude'],
    model: null,
    modelFrom: null,
    keysInSettings,
  },
  codexLogin: 'missing',
});

beforeEach(() => {
  vi.resetAllMocks();
  h.rows.clear();
  vi.stubEnv('MADISON_AUTH', 'local');
  vi.stubEnv('MADISON_SECRET_KEY', 'ab'.repeat(32));
  vi.stubEnv('MADISON_AGENT_CALLBACK_TOKEN', CALLBACK);
  vi.stubEnv('MADISON_OPENAI_URL', 'http://openai.test');
  vi.stubGlobal('fetch', h.provider);
  h.provider.mockResolvedValue(new Response('{"data":[]}', { status: 200 }));
  h.requireStaffApi.mockResolvedValue({ workspaceId: 'zernio' });
  h.tellAgent.mockResolvedValue(true);
  h.readAgentProvider.mockResolvedValue(agent());
  h.readAgentLogin.mockResolvedValue({ state: 'ok', setup: 'docker', kind: 'api_key', setting: null });
  h.checkCodex.mockResolvedValue('none');
  h.readCodex.mockResolvedValue({ codexLogin: 'none', signInCommand: 'CODEX_HOME=/d/codex codex login --device-auth' });
});
afterEach(() => {
  // Whatever happened: the key is in no log line.
  expect(JSON.stringify(h.log.mock.calls)).not.toContain(OPENAI_KEY);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('the model choice', () => {
  it('is Gemini with its default model at first for new configurations, with what the agent says', async () => {
    const response = await GET();
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect((await response.json()).model).toEqual({
      choice: { provider: 'gemini', model: null, endpointUrl: null },
      stored: false,
      canStore: true,
      keys: {
        openai: { source: 'none', last4: null, canStore: true },
        gemini: { source: 'none', last4: null, canStore: true },
        endpoint: { source: 'none', last4: null, canStore: true },
      },
      agent: agent().provider,
      codexLogin: 'none',
      codexLoginRefused: null,
      codexSignIn: 'CODEX_HOME=/d/codex codex login --device-auth',
      setup: 'docker',
    });
  });

  it('says which access Codex refused: its login, and the key it uses', async () => {
    h.readCodex.mockResolvedValue({ codexLogin: 'refused', signInCommand: 'CODEX_HOME=/d/codex codex login --device-auth' });
    h.readAgentProvider.mockResolvedValue({
      ...agent(),
      codexLogin: 'refused',
      codexLoginRefused: 'chatgpt',
      codexKeyRefused: true,
      codexEndpoint: true,
      codexSendsNoKey: false,
      geminiSendsNoKey: true,
    });
    const model = (await (await GET()).json()).model;
    expect(model.codexSendsNoKey).toBe(false);
    expect(model.geminiSendsNoKey).toBe(true);
    expect([model.codexLogin, model.codexLoginRefused, model.codexKeyRefused, model.codexEndpoint]).toEqual([
      'refused',
      'chatgpt',
      true,
      true,
    ]);
    // A login that is not refused names no refused access, whatever the agent kept.
    h.readCodex.mockResolvedValue({ codexLogin: 'chatgpt', signInCommand: 'CODEX_HOME=/d/codex codex login --device-auth' });
    expect((await (await GET()).json()).model.codexLoginRefused).toBeNull();
  });

  it('is stored, told to the agent, and given to the agent with its callback token only', async () => {
    const response = await PUT(request('PUT', '/api/setup/model', { body: { provider: 'gemini', model: 'gemini-3-pro' } }));
    expect(response.status).toBe(200);
    expect((await response.json()).model.choice).toEqual({ provider: 'gemini', model: 'gemini-3-pro', endpointUrl: null });
    expect(h.tellAgent).toHaveBeenCalledOnce();
    expect(await (await choiceFor()).json()).toEqual({ choice: { provider: 'gemini', model: 'gemini-3-pro', endpointUrl: null } });
    for (const wrong of ['', 'another']) expect((await choiceFor(wrong)).status).toBe(401);
  });

  it('is a change from a page of this Madison only, and of a self-hosted one', async () => {
    expect((await PUT(request('PUT', '/api/setup/model', { body: { provider: 'codex' }, origin: 'https://evil.example' }))).status).toBe(
      403,
    );
    vi.stubEnv('MADISON_AUTH', 'zernio');
    expect((await GET()).status).toBe(404);
    expect((await choiceFor()).status).toBe(404);
    expect(h.rows.size).toBe(0);
  });

  it('works while the agent does not answer', async () => {
    h.readAgentProvider.mockRejectedValue(new Error('down'));
    h.readAgentLogin.mockRejectedValue(new Error('down'));
    h.readCodex.mockRejectedValue(new Error('down'));
    const model = (await (await GET()).json()).model;
    expect(model.agent).toBeNull();
    expect(model.codexSignIn).toBeNull();
    expect(model.setup).toBeNull();
  });
});

describe('a provider key that the owner pastes', () => {
  it('is checked with the provider, stored sealed, and never in an answer; only the last 4 show', async () => {
    const response = await PUT_KEY(request('PUT', '/api/setup/model/keys/openai', { body: { key: OPENAI_KEY } }), segment('openai'));
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(OPENAI_KEY);
    const answer = JSON.parse(text);
    expect(answer.checked).toBe(true);
    expect(answer.model.keys.openai).toEqual({ source: 'stored', last4: 'wxyz', canStore: true });
    expect(JSON.stringify([...h.rows.values()])).not.toContain(OPENAI_KEY);
    const [url, init] = h.provider.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe('http://openai.test/v1/models');
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${OPENAI_KEY}`);
    expect(await (await GET()).text()).not.toContain(OPENAI_KEY);
  });

  it('is given to the agent service with its callback token, and to nobody else', async () => {
    await PUT_KEY(request('PUT', '/api/setup/model/keys/openai', { body: { key: OPENAI_KEY } }), segment('openai'));
    expect(await (await keyFor('openai')).json()).toEqual({ key: OPENAI_KEY });
    expect(await (await keyFor('gemini')).json()).toEqual({ key: null });
    // The endpoint key comes with its address, or not at all.
    expect(await (await keyFor('endpoint')).json()).toEqual({ key: null, url: null });
    for (const wrong of ['', 'another', `${CALLBACK}x`]) expect((await keyFor('openai', wrong)).status).toBe(401);
    expect((await keyFor('anthropic')).status).toBe(400);
    vi.stubEnv('MADISON_AUTH', 'zernio');
    const none = await keyFor('openai');
    expect(none.status).toBe(404);
    // The agent service reads these words.
    expect(await none.text()).toContain('stores no key');
  });

  it('is refused when the provider refuses it, or when the agent has one in .env, and nothing is stored', async () => {
    h.provider.mockResolvedValue(
      Response.json({ error: { message: `Incorrect API key provided: ${OPENAI_KEY}`, code: 'invalid_api_key' } }, { status: 401 }),
    );
    const refused = await PUT_KEY(request('PUT', '/api/setup/model/keys/openai', { body: { key: OPENAI_KEY } }), segment('openai'));
    expect(refused.status).toBe(400);
    expect(await refused.text()).not.toContain(OPENAI_KEY);
    h.readAgentProvider.mockResolvedValue(agent({ openai: true, gemini: false, endpoint: false }));
    const inSettings = await PUT_KEY(request('PUT', '/api/setup/model/keys/openai', { body: { key: OPENAI_KEY } }), segment('openai'));
    expect(inSettings.status).toBe(409);
    expect(h.rows.size).toBe(0);
  });

  it('is removed, and an unknown key name is a 400', async () => {
    await PUT_KEY(request('PUT', '/api/setup/model/keys/openai', { body: { key: OPENAI_KEY } }), segment('openai'));
    const removed = await DELETE_KEY(request('DELETE', '/api/setup/model/keys/openai'), segment('openai'));
    expect((await removed.json()).model.keys.openai.source).toBe('none');
    expect((await DELETE_KEY(request('DELETE', '/api/setup/model/keys/zernio'), segment('zernio'))).status).toBe(400);
  });
});

describe('the Codex login', () => {
  it('is checked by the agent on request, and only its kind comes back', async () => {
    h.checkCodex.mockImplementation(async () => {
      h.readCodex.mockResolvedValue({ codexLogin: 'chatgpt', signInCommand: 'CODEX_HOME=/d/codex codex login --device-auth' });
      return 'chatgpt';
    });
    const response = await CHECK_CODEX(request('POST', '/api/setup/model/codex-login'));
    expect(h.checkCodex).toHaveBeenCalledOnce();
    expect((await response.json()).model.codexLogin).toBe('chatgpt');
    // An agent from before the route GET /codex-login: the state of /health.
    h.checkCodex.mockResolvedValue('api_key');
    h.readCodex.mockRejectedValue(new Error('no such route'));
    h.readAgentProvider.mockResolvedValue({ ...agent(), codexLogin: 'api_key' });
    const older = (await (await CHECK_CODEX(request('POST', '/api/setup/model/codex-login'))).json()).model;
    expect([older.codexLogin, older.codexSignIn]).toEqual(['api_key', null]);
  });
});

describe('the dynamic provider model catalog', () => {
  const catalogReq = (provider: string, refresh = false) =>
    new Request(`${SITE}/api/setup/model/catalog?provider=${provider}${refresh ? '&refresh=1' : ''}`, {
      headers: { host: '127.0.0.1:3000' },
    });

  it('returns missing_key when no key is stored or in env', async () => {
    const response = await CATALOG_GET(catalogReq('gemini', true));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect((await response.json()).catalog).toMatchObject({ provider: 'gemini', status: 'missing_key', models: [] });
  });

  it('returns paginated models (> 5 new ids) without leaking the sealed key', async () => {
    await PUT_KEY(request('PUT', '/api/setup/model/keys/openai', { body: { key: OPENAI_KEY } }), segment('openai'));
    h.provider
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { id: 'gpt-9-a', created: 10 },
            { id: 'gpt-9-b', created: 20 },
            { id: 'gpt-9-c', created: 30 },
          ],
          has_more: true,
          last_id: 'gpt-9-c',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          data: [
            { id: 'gpt-9-d', created: 40 },
            { id: 'gpt-9-e', created: 50 },
            { id: 'gpt-9-f', created: 60 },
          ],
          has_more: false,
        }),
      );
    const response = await CATALOG_GET(catalogReq('codex', true));
    const text = await response.text();
    expect(text).not.toContain(OPENAI_KEY);
    const { catalog } = JSON.parse(text);
    expect(catalog.status).toBe('ok');
    expect(catalog.pagesFetched).toBe(2);
    expect(catalog.models).toHaveLength(6);
    expect(catalog.models[0]).toBe('gpt-9-f');
  });

  it('surfaces 401 and 429 explicitly without silent fallback and enforces self-hosted mode', async () => {
    await PUT_KEY(request('PUT', '/api/setup/model/keys/openai', { body: { key: OPENAI_KEY } }), segment('openai'));
    h.provider.mockResolvedValueOnce(new Response('denied', { status: 401 }));
    expect((await (await CATALOG_GET(catalogReq('codex', true))).json()).catalog.status).toBe('invalid_or_revoked_key');
    h.provider.mockResolvedValueOnce(new Response('quota', { status: 429 }));
    expect((await (await CATALOG_GET(catalogReq('codex', true))).json()).catalog.status).toBe('rate_limited_or_quota_exceeded');
    vi.stubEnv('MADISON_AUTH', 'zernio');
    expect((await CATALOG_GET(catalogReq('gemini', true))).status).toBe(404);
  });
});
