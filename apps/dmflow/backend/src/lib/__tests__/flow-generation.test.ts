import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  flowGeneration: { findUnique: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  flow: { create: vi.fn() }, mediaAsset: { findFirst: vi.fn() }, webhookCredential: { findFirst: vi.fn() }, trackedLink: { findFirst: vi.fn() },
  $transaction: vi.fn(), $queryRaw: vi.fn(),
}));
vi.mock("../prisma", () => ({ prisma: db }));
vi.mock("../flow-ai-provider", async importOriginal => {
  const actual = await importOriginal<typeof import("../flow-ai-provider")>();
  return { ...actual, availableModels: vi.fn(), generateWithProvider: vi.fn() };
});
import { processGeneration, reserveGeneration, validateGenerated } from "../flow-generation";
import { availableModels, generateWithProvider, GenerationError } from "../flow-ai-provider";
const req = { description: "Envie uma saudação e encerre a automação", provider: "openai" as const, model: "gpt-6.1-sol", requestKey: "00000000-0000-4000-8000-000000000001" };
const valid = { name: "Saudação", summary: "Cumprimenta e encerra.", warnings: [], pending: [], definition: { start: "hello", nodes: [{ id: "hello", type: "message", text: "Olá", next: "end" }, { id: "end", type: "end" }] } };
const log = { info: vi.fn() };
beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation(async callback => callback(db));
  db.flowGeneration.findUnique.mockResolvedValue(null);
  db.flowGeneration.count.mockResolvedValue(0);
  db.flowGeneration.create.mockImplementation(async ({ data }) => ({ id: "job", phase: "generating", ...data }));
  db.flowGeneration.updateMany.mockResolvedValue({ count: 1 });
  db.flow.create.mockResolvedValue({ id: "created" });
  vi.mocked(availableModels).mockResolvedValue([req.model]);
  vi.mocked(generateWithProvider).mockResolvedValue({ value: valid, usage: { input_tokens: 20, output_tokens: 30 } });
});
describe("geração protegida", () => {
  it("persiste um draft e relatório em transação, com layout calculado", async () => {
    await processGeneration("job", "w", req, "private-key", log);
    expect(db.flow.create).toHaveBeenCalledOnce();
    const data = db.flow.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ workspaceId: "w", state: "draft", generation: { summary: valid.summary } });
    expect(data.definition.nodes[0].position).toEqual({ x: 0, y: 0 });
    expect(data.definition.nodes[1].position.x).toBeGreaterThan(300);
    expect(data.definition.nodes[1].position.y).toBe(0);
    expect(JSON.stringify(db.flowGeneration.update.mock.calls)).not.toContain("private-key");
    expect(JSON.stringify(log.info.mock.calls)).not.toContain(req.description);
  });
  it("corrige resposta inválida no máximo duas vezes", async () => {
    vi.mocked(generateWithProvider).mockResolvedValue({ value: { ...valid, definition: { start: "missing", nodes: [] } }, usage: {} });
    await processGeneration("job", "w", req, "private-key", log);
    expect(generateWithProvider).toHaveBeenCalledTimes(3);
    expect(vi.mocked(generateWithProvider).mock.calls[1][0].errors.length).toBeGreaterThan(0);
    expect(db.flow.create).not.toHaveBeenCalled();
    expect(db.flowGeneration.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ phase: "failed" }) }));
  });
  it("resposta corrigida é validada antes de salvar", async () => {
    vi.mocked(generateWithProvider).mockResolvedValueOnce({ value: {}, usage: {} });
    await processGeneration("job", "w", req, "private-key", log);
    expect(generateWithProvider).toHaveBeenCalledTimes(2);
    expect(db.flow.create).toHaveBeenCalledOnce();
  });
  it("timeout falha sem criar registro parcial", async () => {
    vi.mocked(generateWithProvider).mockRejectedValue(new GenerationError("Tempo limite"));
    await processGeneration("job", "w", req, "private-key", log);
    expect(db.flow.create).not.toHaveBeenCalled();
    expect(generateWithProvider).toHaveBeenCalledOnce();
  });
  it("modelo indisponível não chama geração", async () => {
    vi.mocked(availableModels).mockResolvedValue([]);
    await processGeneration("job", "w", req, "private-key", log);
    expect(generateWithProvider).not.toHaveBeenCalled();
    expect(db.flow.create).not.toHaveBeenCalled();
  });
  it("recusa recurso inventado e pede informação sem salvar", async () => {
    expect(() => validateGenerated({ ...valid, definition: { start: "a", nodes: [{ id: "a", type: "klead" }] } }, req.description)).toThrow();
    vi.mocked(generateWithProvider).mockResolvedValue({ value: { ...valid, definition: null, limitation: "Não existe bloco KLEAD. Posso coletar os dados para revisão no editor." }, usage: {} });
    await processGeneration("job", "w", req, "private-key", log);
    expect(db.flow.create).not.toHaveBeenCalled();
    expect(generateWithProvider).toHaveBeenCalledOnce();
  });
  it("mídia sem arquivo fica pendente; IDs e URLs inventados são recusados", () => {
    const media = { ...valid, definition: { start: "img", nodes: [{ id: "img", type: "image", next: "end" }, { id: "end", type: "end" }] } };
    expect(validateGenerated(media, req.description).pending).toEqual(expect.arrayContaining([expect.stringContaining("arquivo")]));
    expect(() => validateGenerated({ ...media, definition: { ...media.definition, nodes: [{ ...media.definition.nodes[0], assetId: "other-workspace" }, media.definition.nodes[1]] } }, req.description)).toThrow();
    const deferredWebhook = validateGenerated({ ...valid, definition: { start: "hook", nodes: [{ id: "hook", type: "webhook", url: "https://invented.example", successNext: "end", errorNext: "end" }, { id: "end", type: "end" }] } }, req.description);
    expect(deferredWebhook.definition.nodes[0]).not.toHaveProperty("url");
    expect(deferredWebhook.pending).toEqual(expect.arrayContaining([expect.stringContaining("URL HTTPS pública")]));
  });
  it("protege comentário de abertura com botões", () => {
    expect(() => validateGenerated({ ...valid, suggestedTrigger: { type: "comment", instructions: "Configurar depois" }, definition: { ...valid.definition, nodes: [{ ...valid.definition.nodes[0], type: "buttons", options: [{ label: "Sim", next: "end" }] }, valid.definition.nodes[1]] } }, req.description)).toThrow();
  });
  it("protege comentário explícito mesmo quando a IA omite a sugestão de gatilho", () => {
    const value = { ...valid, definition: { ...valid.definition, nodes: [{ ...valid.definition.nodes[0], type: "buttons", options: [{ label: "Sim", next: "end" }] }, valid.definition.nodes[1]] } };
    expect(() => validateGenerated(value, "Crie fluxo de comentário no post para oferecer meu guia")).toThrow("Comentário exige");
  });
  it("aceita qualquer comentário sem keyword e rejeita keyword inventada", () => {
    const value = { ...valid, suggestedTrigger: { type: "comment", keyword: null, instructions: "Qualquer comentário no post escolhido" } };
    expect(validateGenerated(value, req.description, "comment_any").suggestedTrigger?.type).toBe("comment");
    expect(() => validateGenerated({ ...value, suggestedTrigger: { ...value.suggestedTrigger, keyword: "QUERO" } }, req.description, "comment_any")).toThrow("não exige palavra-chave");
  });
  it("DM livre não exige keyword e respeita o modo selecionado", () => {
    const value = { ...valid, suggestedTrigger: { type: "dm_default", instructions: "Resposta padrão para DMs" } };
    expect(validateGenerated(value, req.description, "dm_default").suggestedTrigger?.type).toBe("dm_default");
    expect(() => validateGenerated(value, req.description, "dm_keyword")).toThrow("entrada selecionado");
  });
  it("trocar a entrada muda o hash de idempotência", async () => {
    await reserveGeneration("w", "u", { ...req, entryMode: "comment_any" });
    const firstHash = db.flowGeneration.create.mock.calls[0][0].data.requestHash;
    db.flowGeneration.findUnique.mockResolvedValue({ requestHash: firstHash });
    await expect(reserveGeneration("w", "u", { ...req, entryMode: "dm_default" })).rejects.toMatchObject({ status: 409 });
  });
  it("constrói mídia pendente com lógica validada, sem pedir arquivo", async () => {
    const value = { ...valid, definition: { start: "photo", nodes: [{ id: "photo", type: "image", label: "Foto do produto", next: "end" }, { id: "end", type: "end" }] } };
    vi.mocked(generateWithProvider).mockResolvedValue({ value, usage: {} });
    await processGeneration("job", "w", req, "private-key", log);
    expect(generateWithProvider).toHaveBeenCalledOnce();
    expect(db.flow.create.mock.calls[0][0].data).toMatchObject({ state: "draft", generation: { validation: { logicValid: true, ready: false, issues: [{ kind: "media", nodeId: "photo" }] } } });
  });
  it("aceita destino de webhook e URL de botão para completar depois, sem perguntar durante a geração", () => {
    const value = { ...valid, definition: { start: "hook", nodes: [{ id: "hook", type: "webhook", successNext: "buttons", errorNext: "buttons" }, { id: "buttons", type: "buttons", text: "Acesse", options: [{ label: "Abrir", url: "" }], next: "end" }, { id: "end", type: "end" }] } };
    const result = validateGenerated(value, req.description);
    expect(result.pending).toEqual(expect.arrayContaining([expect.stringContaining("webhook"), expect.stringContaining("URL do botão")]));
    expect(result.validation.logicValid).toBe(true);
    expect(result.validation.ready).toBe(false);
    expect((result.definition.nodes.find(node => node.id === "buttons") as any)?.position.x).toBeGreaterThan((result.definition.nodes.find(node => node.id === "hook") as any)?.position.x ?? 0);
  });
  it("corrige ramo quebrado antes de salvar, preservando só a pendência de mídia", async () => {
    const broken = { ...valid, definition: { start: "img", nodes: [{ id: "img", type: "image", next: "missing" }] } };
    vi.mocked(generateWithProvider).mockResolvedValueOnce({ value: broken, usage: {} });
    await processGeneration("job", "w", req, "private-key", log);
    expect(generateWithProvider).toHaveBeenCalledTimes(2);
    expect(db.flow.create).toHaveBeenCalledOnce();
  });
  it("não considera mídia ausente como autorização para aceitar lógica inválida", () => {
    expect(() => validateGenerated({ ...valid, definition: { start: "img", nodes: [{ id: "img", type: "image" }] } }, req.description)).toThrow("conecte");
  });
  it("exige informação de integração e não inventa variáveis", () => {
    expect(validateGenerated({ ...valid, definition: { start: "hook", nodes: [{ id: "hook", type: "webhook", successNext: "end", errorNext: "end" }, { id: "end", type: "end" }] } }, req.description).validation.issues).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "configuration" })]));
    expect(() => validateGenerated({ ...valid, definition: { ...valid.definition, nodes: [{ ...valid.definition.nodes[0], text: "Oi {{inventado}}" }, valid.definition.nodes[1]] } }, req.description)).toThrow("variável");
  });
  it("repetição usa mesmo registro e mudança com mesma chave gera conflito", async () => {
    const first = await reserveGeneration("w", "u", req);
    db.flowGeneration.findUnique.mockResolvedValue(first.job);
    expect((await reserveGeneration("w", "u", req)).created).toBe(false);
    expect(db.flowGeneration.create).toHaveBeenCalledOnce();
    await expect(reserveGeneration("w", "u", { ...req, description: "Outra automação completamente diferente" })).rejects.toMatchObject({ status: 409 });
  });
  it("cota é reservada antes de consultar provedor", async () => {
    db.flowGeneration.count.mockResolvedValue(20);
    await expect(reserveGeneration("w", "u", req)).rejects.toMatchObject({ status: 429 });
    expect(generateWithProvider).not.toHaveBeenCalled();
    expect(db.flowGeneration.create).not.toHaveBeenCalled();
  });
  it("aceita modelo dinâmico inédito fora da lista estática (Gemini)", async () => {
    const dynReq = {
      ...req,
      provider: "gemini" as const,
      model: "gemini-9-preview-2027",
    };
    vi.mocked(availableModels).mockResolvedValue([dynReq.model]);
    await reserveGeneration("w", "u", dynReq);
    await processGeneration("job", "w", dynReq, "private-key", log);
    expect(db.flow.create).toHaveBeenCalledOnce();
    expect(generateWithProvider).toHaveBeenCalledOnce();
  });
});
