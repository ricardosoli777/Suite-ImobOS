import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_MEDIA_BYTES, prepareMedia } from "./index";
import { mediaLimit } from "@dmflow/flow-core";
describe("preparação real de mídia", () => {
  it.each(["image", "audio", "video"] as const)("%s recusa vazio e limite +1 byte antes de decodificar", async kind => {
    const limit = mediaLimit(kind);
    expect(MAX_MEDIA_BYTES).toBe(25_000_000);
    expect(limit).toBe(kind === "image" ? 8_000_000 : 25_000_000);
    await expect(prepareMedia(Buffer.alloc(0), kind)).rejects.toThrow(`${limit / 1_000_000} MB`);
    await expect(prepareMedia(Buffer.alloc(limit + 1), kind)).rejects.toThrow(`${limit / 1_000_000} MB`);
  });
  it("detecta imagem pelos bytes e gera formato aceito", async () => {
    const source = await sharp({ create: { width: 50, height: 30, channels: 3, background: "red" } }).webp().toBuffer();
    const output = await prepareMedia(source, "image");
    expect(output.contentType).toBe("image/jpeg");
    expect((await sharp(output.bytes).metadata()).format).toBe("jpeg");
    expect(output.bytes.length).toBeLessThanOrEqual(8_000_000);
  });
  it("preserva transparência PNG", async () => {
    const source = await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const output = await prepareMedia(source, "image");
    expect(output.contentType).toBe("image/png");
    expect((await sharp(output.bytes).metadata()).hasAlpha).toBe(true);
  });
  it("não aceita HTML ou playlist disfarçada como mídia", async () => {
    await expect(prepareMedia(Buffer.from("<html>arquivo falso</html>"), "image")).rejects.toThrow();
    await expect(prepareMedia(Buffer.from("#EXTM3U\nhttp://127.0.0.1/secret"), "audio")).rejects.toThrow("reconhecido");
  });
  it("converte WAV real para M4A via ffmpeg", async () => {
    const size = 1600; const wav = Buffer.alloc(44 + size);
    wav.write("RIFF", 0); wav.writeUInt32LE(36 + size, 4); wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(size, 40);
    const output = await prepareMedia(wav, "audio");
    expect(output.contentType).toBe("audio/mp4"); expect(output.bytes.toString("ascii", 4, 8)).toBe("ftyp");
  }, 20000);
  it("verifica vídeo MP4 real e não o aceita como áudio", async () => {
    const folder = await mkdtemp(join(tmpdir(), "dmflow-media-qa-"));
    try {
      const path = join(folder, "video.mp4");
      await promisify(execFile)(process.env.MEDIA_FFMPEG_PATH ?? "ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=red:s=16x16:d=0.1", "-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p", path], { timeout: 15000 });
      const bytes = await readFile(path);
      expect((await prepareMedia(bytes, "video")).contentType).toBe("video/mp4");
      await expect(prepareMedia(bytes, "audio")).rejects.toThrow("áudio");
    } finally { if (!folder.startsWith(join(tmpdir(), "dmflow-media-qa-"))) throw new Error("Invalid QA path"); await rm(folder, { recursive: true, force: true }); }
  }, 20000);
});
