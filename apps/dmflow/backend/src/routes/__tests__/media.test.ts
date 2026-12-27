import Fastify from "fastify";
import multipart from "@fastify/multipart";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ prepare: vi.fn(), save: vi.fn(), load: vi.fn(), remove: vi.fn(), create: vi.fn(), find: vi.fn(), count: vi.fn(), delete: vi.fn() }));
vi.mock("@dmflow/media", () => ({ MAX_MEDIA_BYTES: 25_000_000, prepareMedia: mocks.prepare, saveMedia: mocks.save, loadMedia: mocks.load, removeMedia: mocks.remove }));
vi.mock("../../lib/prisma", () => ({ prisma: { mediaAsset: { create: mocks.create, findFirst: mocks.find, delete: mocks.delete }, flow: { count: mocks.count }, flowTemplate: { count: mocks.count }, flowRun: { count: mocks.count } } }));
vi.mock("../../lib/auth", () => ({ requireRole: () => async (req: any, reply: any) => { if (req.headers["x-role"] === "MEMBER") return reply.status(403).send(); } }));
import { mediaRoutes } from "../media";
import { mediaLimit } from "@dmflow/flow-core";
beforeEach(() => { vi.clearAllMocks(); mocks.prepare.mockImplementation(async (bytes: Buffer) => ({ bytes, contentType: "image/jpeg", extension: "jpg" })); mocks.create.mockResolvedValue({ id: "asset-1", name: "photo.jpg" }); mocks.find.mockResolvedValue(null); });
async function app() { const server = Fastify(); await server.register(multipart); server.addHook("preHandler", async (req) => { req.workspaceId = "w1"; }); await server.register(mediaRoutes); return server; }
function payload(bytes: Buffer) { return Buffer.concat([Buffer.from('--qa\r\nContent-Disposition: form-data; name="file"; filename="photo.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'), bytes, Buffer.from('\r\n--qa--\r\n')]); }
describe("upload de arquivo sem URL", () => {
  it.each(["image", "audio", "video"] as const)("%s aceita limite exato, vincula workspace e não retorna chave de armazenamento", async kind => {
    const server = await app(); try {
      const response = await server.inject({ method: "POST", url: `/media?kind=${kind}`, headers: { "content-type": "multipart/form-data; boundary=qa" }, payload: payload(Buffer.alloc(mediaLimit(kind), 1)) });
      expect(response.statusCode).toBe(201); expect(response.body).not.toContain("storageKey");
      const data = mocks.create.mock.calls[0][0].data; expect(data.workspaceId).toBe("w1"); expect(data.originalSize).toBe(mediaLimit(kind)); expect(data.kind).toBe(kind); expect(data.storageKey).toMatch(/^w1\//);
    } finally { await server.close(); }
  });
  it.each(["image", "audio", "video"] as const)("%s recusa limite +1 byte sem preparar nem salvar", async kind => {
    const server = await app(); try {
      const response = await server.inject({ method: "POST", url: `/media?kind=${kind}`, headers: { "content-type": "multipart/form-data; boundary=qa" }, payload: payload(Buffer.alloc(mediaLimit(kind) + 1, 1)) });
      expect(response.statusCode).toBe(413); expect(mocks.prepare).not.toHaveBeenCalled(); expect(mocks.save).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("prévia só consulta mídia no workspace autenticado", async () => {
    const server = await app(); try {
      expect((await server.inject("/media/other/content")).statusCode).toBe(404);
      expect(mocks.find).toHaveBeenCalledWith({ where: { id: "other", workspaceId: "w1" } }); expect(mocks.load).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("membro não pode enviar arquivo", async () => {
    const server = await app(); try {
      expect((await server.inject({ method: "POST", url: "/media?kind=image", headers: { "content-type": "multipart/form-data; boundary=qa", "x-role": "MEMBER" }, payload: payload(Buffer.from("x")) })).statusCode).toBe(403);
      expect(mocks.prepare).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
  it("não remove mídia referenciada por fluxo, template ou execução", async () => {
    mocks.find.mockResolvedValue({ id: "asset-1", storageKey: "w1/asset-1" }); mocks.count.mockResolvedValue(1);
    const server = await app(); try {
      expect((await server.inject({ method: "DELETE", url: "/media/asset-1" })).statusCode).toBe(409);
      expect(mocks.remove).not.toHaveBeenCalled(); expect(mocks.delete).not.toHaveBeenCalled();
    } finally { await server.close(); }
  });
});
