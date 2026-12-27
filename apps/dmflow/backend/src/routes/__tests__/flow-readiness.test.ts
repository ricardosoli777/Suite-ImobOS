import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  flow: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  mediaAsset: { findFirst: vi.fn() }, webhookCredential: { findFirst: vi.fn() }, trackedLink: { findFirst: vi.fn() },
  instagramAccount: { findFirst: vi.fn() }, zernioConnection: { findUnique: vi.fn() }, postTrigger: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
}));
const status = vi.hoisted(() => vi.fn());
vi.mock("../../lib/prisma", () => ({ prisma: db }));
vi.mock("../../lib/queue", () => ({ instagramEventsQueue: {} }));
vi.mock("../../lib/trigger-diagnostics", () => ({ diagnoseTrigger: vi.fn() }));
vi.mock("../../lib/zernio-status", () => ({ checkZernioAccountStatus: status }));
import { flowRoutes } from "../flows";
import { triggerRoutes } from "../triggers";
import { inspectFlow } from "../../lib/flow-readiness";

const flowId = "00000000-0000-4000-8000-000000000001";
const accountId = "00000000-0000-4000-8000-000000000002";
const assetId = "00000000-0000-4000-8000-000000000003";
const media = { start: "photo", nodes: [{ id: "photo", type: "image", label: "Foto do produto", next: "end" }, { id: "end", type: "end" }] };
const complete = { start: "hello", nodes: [{ id: "hello", type: "message", text: "Olá!", next: "end" }, { id: "end", type: "end" }] };
const record = (definition: unknown, state = "draft") => ({ id: flowId, workspaceId: "w", name: "Produto", definition, state });
beforeEach(() => {
  vi.resetAllMocks();
  db.flow.findUnique.mockResolvedValue(record(media));
  db.flow.findFirst.mockResolvedValue(record(media));
  db.flow.update.mockImplementation(async ({ data }) => ({ ...record(media), ...data }));
  db.mediaAsset.findFirst.mockResolvedValue(null);
  db.instagramAccount.findFirst.mockResolvedValue({ id: accountId, workspaceId: "w" });
  db.zernioConnection.findUnique.mockResolvedValue({ workspaceId: "w" });
  status.mockResolvedValue({ connected: true });
});
async function request(method: "GET" | "PUT" | "POST" | "PATCH", url: string, payload?: object, role = "OWNER") {
  const app = Fastify();
  app.addHook("preHandler", async req => { req.workspaceId = "w"; req.userId = "u"; req.role = role as any; });
  await app.register(flowRoutes); await app.register(triggerRoutes);
  try { return await app.inject({ method, url, payload }); } finally { await app.close(); }
}
describe("revisão, mídia posterior e aprovação", () => {
  it("distingue lógica válida de mídia ainda não adicionada", async () => {
    const response = await request("GET", `/flows/${flowId}/readiness`);
    expect(response.json()).toMatchObject({ logicValid: true, ready: false, checkedNodes: 2, issues: [{ kind: "media", nodeId: "photo", label: "Foto do produto" }] });
  });
  it("permite salvar a mídia pendente como rascunho", async () => {
    const response = await request("PUT", `/flows/${flowId}`, { name: "Produto", definition: media });
    expect(response.statusCode).toBe(200);
    expect(db.flow.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ state: "draft" }) }));
  });
  it("salva estrutura com imagem, áudio, vídeo e URLs ainda ausentes", async () => {
    const definition = { start: "photo", nodes: [
      { id: "photo", type: "image", next: "audio" },
      { id: "audio", type: "audio", next: "video" },
      { id: "video", type: "video", next: "whatsapp" },
      { id: "whatsapp", type: "buttons", text: "Fale conosco", options: [{ label: "WhatsApp", url: "" }], next: "webhook" },
      { id: "webhook", type: "webhook", url: "", next: "end" },
      { id: "end", type: "end" },
    ] };
    const response = await request("PUT", `/flows/${flowId}`, { name: "Completar depois", definition, approve: false });
    expect(response.statusCode).toBe(200);
    expect(db.flow.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ name: "Completar depois", definition, state: "draft" }) }));
  });
  it("não aprova nem altera o fluxo com mídia ausente", async () => {
    expect((await request("PUT", `/flows/${flowId}`, { name: "Produto", definition: media, approve: true })).statusCode).toBe(422);
    expect(db.flow.update).not.toHaveBeenCalled();
  });
  it("salva e aprova a configuração enviada quando todos os recursos existem", async () => {
    db.mediaAsset.findFirst.mockResolvedValue({ id: assetId });
    const definition = { ...media, nodes: [{ ...media.nodes[0], assetId }, media.nodes[1]] };
    const response = await request("PUT", `/flows/${flowId}`, { name: "Revisado", definition, approve: true });
    expect(response.statusCode).toBe(200);
    expect(db.flow.update).toHaveBeenCalledWith({ where: { id: flowId }, data: expect.objectContaining({ name: "Revisado", definition, state: "ready" }) });
    expect(db.mediaAsset.findFirst).toHaveBeenCalledWith({ where: { id: assetId, workspaceId: "w", kind: "image" } });
  });
  it("não aprova uma mídia de outro workspace ou do tipo errado", async () => {
    const definition = { ...media, nodes: [{ ...media.nodes[0], assetId }, media.nodes[1]] };
    expect((await request("PUT", `/flows/${flowId}`, { name: "Revisado", definition, approve: true })).statusCode).toBe(422);
    expect(db.flow.update).not.toHaveBeenCalled();
  });
  it("recalcula as pendências depois que o arquivo é preenchido", async () => {
    db.flow.findFirst.mockResolvedValue(record({ ...media, nodes: [{ ...media.nodes[0], assetId }, media.nodes[1]] }));
    db.mediaAsset.findFirst.mockResolvedValue({ id: assetId });
    expect((await request("GET", `/flows/${flowId}/readiness`)).json()).toMatchObject({ logicValid: true, ready: true, issues: [] });
  });
  it("retira aprovação de um fluxo salvo com mídia removida", async () => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    await request("PUT", `/flows/${flowId}`, { name: "Produto", definition: media });
    expect(db.flow.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ state: "draft" }) }));
  });
  it("salvar fluxo completo deixa pronto para conectar, sem aprovação separada", async () => {
    const response = await request("PUT", `/flows/${flowId}`, { name: "Pronto", definition: complete, approve: false });
    expect(response.statusCode).toBe(200);
    expect(db.flow.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ state: "ready" }) }));
  });
  it("isola workspace e exige permissão de aprovação", async () => {
    db.flow.findFirst.mockResolvedValue(null);
    expect((await request("GET", `/flows/${flowId}/readiness`)).statusCode).toBe(404);
    expect((await request("PUT", `/flows/${flowId}`, { name: "Produto", definition: complete, approve: true }, "MEMBER")).statusCode).toBe(403);
    expect(db.flow.update).not.toHaveBeenCalled();
  });
  it("valida ambos os caminhos, inclusive um ramo que não é o principal", () => {
    const definition = { start: "choice", nodes: [{ id: "choice", type: "condition", field: "interest", equals: "yes", thenNext: "end", elseNext: "broken" }, { id: "end", type: "end" }, { id: "broken", type: "message", next: "end" }] };
    expect(inspectFlow(definition)).toMatchObject({ logicValid: false, ready: false, issues: [expect.objectContaining({ kind: "logic", nodeId: "broken" })] });
  });
  it("botões de link não escondem a ausência de continuação", () => {
    const definition = { start: "button", nodes: [{ id: "button", type: "buttons", text: "Veja", options: [{ label: "Site", url: "https://example.com" }] }] };
    expect(inspectFlow(definition).ready).toBe(false);
  });
});
describe("conferência ao conectar gatilho", () => {
  const trigger = { type: "dm_keyword", keyword: "QUERO", flowId, instagramAccountId: accountId };
  it("cria resposta padrão DM sem palavra-chave", async () => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    db.postTrigger.create.mockResolvedValue({ id: "default" });
    const response = await request("POST", "/triggers", { ...trigger, type: "dm_default", keyword: undefined });
    expect(response.statusCode).toBe(201);
    expect(db.postTrigger.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: "dm_default", keyword: null }) }));
  });
  it.each(["live_comment", "ad_comment"])("cria gatilho %s sem post e sem exigir palavra-chave", async (type) => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    db.postTrigger.create.mockResolvedValue({ id: "special" });
    const response = await request("POST", "/triggers", { ...trigger, type, keyword: undefined });
    expect(response.statusCode).toBe(201);
    expect(db.postTrigger.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type, postId: undefined, keyword: null }) }));
  });
  it("gatilho de Live ou anúncio recusa post fixo e abertura com botões", async () => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    // Este app de teste não registra o handler de erros de validação do servidor real: basta não criar.
    expect((await request("POST", "/triggers", { ...trigger, type: "live_comment", keyword: undefined, postId: "p1" })).statusCode).toBeGreaterThanOrEqual(400);
    expect(db.postTrigger.create).not.toHaveBeenCalled();
    const withButtons = { start: "hello", nodes: [{ id: "hello", type: "buttons", text: "Oi", options: [{ label: "Ver", next: "end" }] }, { id: "end", type: "end" }] };
    db.flow.findUnique.mockResolvedValue(record(withButtons, "ready"));
    const response = await request("POST", "/triggers", { ...trigger, type: "ad_comment", keyword: undefined });
    expect(response.statusCode).toBe(422);
    expect(db.postTrigger.create).not.toHaveBeenCalled();
  });
  it("cria gatilho de menção em Story sem palavra-chave e permite botões na abertura", async () => {
    const withButtons = { start: "hello", nodes: [{ id: "hello", type: "buttons", text: "Obrigado pela menção!", options: [{ label: "Ver", next: "end" }] }, { id: "end", type: "end" }] };
    db.flow.findUnique.mockResolvedValue(record(withButtons, "ready"));
    db.postTrigger.create.mockResolvedValue({ id: "story" });
    const response = await request("POST", "/triggers", { ...trigger, type: "story_mention", keyword: undefined });
    expect(response.statusCode).toBe(201);
    expect(db.postTrigger.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: "story_mention", keyword: null }) }));
  });
  it("menção em Story recusa palavra-chave e post fixo", async () => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    expect((await request("POST", "/triggers", { ...trigger, type: "story_mention", keyword: "QUERO" })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await request("POST", "/triggers", { ...trigger, type: "story_mention", keyword: undefined, postId: "p1" })).statusCode).toBeGreaterThanOrEqual(400);
    expect(db.postTrigger.create).not.toHaveBeenCalled();
  });
  it("tipo desconhecido continua recusado", async () => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    expect((await request("POST", "/triggers", { ...trigger, type: "reaction_trigger" })).statusCode).toBeGreaterThanOrEqual(400);
    expect(db.postTrigger.create).not.toHaveBeenCalled();
  });
  it("recusa pendências mesmo se o estado anterior dizia ready", async () => {
    db.flow.findUnique.mockResolvedValue(record(media, "ready"));
    expect((await request("POST", "/triggers", trigger)).statusCode).toBe(422);
    expect(db.postTrigger.create).not.toHaveBeenCalled();
  });
  it("recusa instância sem webhook saudável", async () => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    status.mockResolvedValue({ connected: false, error: "Webhook desativado" });
    const response = await request("POST", "/triggers", trigger);
    expect(response.statusCode).toBe(422); expect(response.json().error).toContain("Webhook");
    expect(db.postTrigger.create).not.toHaveBeenCalled();
  });
  it("permite fluxo aprovado com instância saudável", async () => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    db.postTrigger.create.mockResolvedValue({ id: "trigger" });
    expect((await request("POST", "/triggers", trigger)).statusCode).toBe(201);
    expect(db.postTrigger.create).toHaveBeenCalledOnce();
  });
  it("reconfere mídia ao reativar automação existente", async () => {
    db.flow.findUnique.mockResolvedValue(record(media, "ready"));
    db.postTrigger.findUnique.mockResolvedValue({ ...trigger, id: "trigger", workspaceId: "w", active: false });
    expect((await request("PATCH", "/triggers/trigger", { active: true })).statusCode).toBe(422);
    expect(db.postTrigger.update).not.toHaveBeenCalled();
  });
  it("reconfere instância ao reativar e permite pausar mesmo se desconectada", async () => {
    db.flow.findUnique.mockResolvedValue(record(complete, "ready"));
    db.postTrigger.findUnique.mockResolvedValue({ ...trigger, id: "trigger", workspaceId: "w", active: false });
    status.mockResolvedValue({ connected: false, error: "Webhook indisponível" });
    expect((await request("PATCH", "/triggers/trigger", { active: true })).statusCode).toBe(422);
    expect(db.postTrigger.update).not.toHaveBeenCalled();
    db.postTrigger.update.mockResolvedValue({ active: false });
    expect((await request("PATCH", "/triggers/trigger", { active: false })).statusCode).toBe(200);
    expect(db.postTrigger.update).toHaveBeenCalledOnce();
  });
});
