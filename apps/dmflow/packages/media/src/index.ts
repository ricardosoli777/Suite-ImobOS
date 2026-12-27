import { S3Client, HeadBucketCommand, CreateBucketCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";
import sharp from "sharp";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { MAX_MEDIA_BYTES, mediaLimit } from "@dmflow/flow-core";
export { MAX_MEDIA_BYTES } from "@dmflow/flow-core";
export type MediaKind = "image" | "audio" | "video";
export type PreparedMedia = { bytes: Buffer; contentType: string; extension: string; optimized: boolean };
const execute = promisify(execFile);

export async function prepareMedia(bytes: Buffer, kind: MediaKind): Promise<PreparedMedia> {
  if (!bytes.length || bytes.length > mediaLimit(kind)) throw new Error(`Selecione um arquivo entre 1 byte e ${mediaLimit(kind) / 1_000_000} MB`);
  if (kind === "image") {
    const imageSignature = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) || bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) || (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP");
    if (!imageSignature) throw new Error("Use imagem estática JPEG, PNG ou WebP");
    const metadata = await sharp(bytes, { limitInputPixels: 40_000_000, animated: false }).metadata();
    if (!["jpeg", "png", "webp"].includes(metadata.format ?? "") || (metadata.pages ?? 1) > 1) throw new Error("Use imagem estática JPEG, PNG ou WebP");
    const alpha = metadata.hasAlpha;
    const pipeline = sharp(bytes, { limitInputPixels: 40_000_000 }).rotate();
    let output = alpha ? await pipeline.png({ compressionLevel: 9 }).toBuffer() : await pipeline.jpeg({ quality: 88 }).toBuffer();
    for (const size of [4096, 2560, 1920, 1280]) {
      if (output.length <= 8_000_000) break;
      const resized = sharp(bytes, { limitInputPixels: 40_000_000 }).rotate().resize({ width: size, height: size, fit: "inside", withoutEnlargement: true });
      output = alpha ? await resized.png({ compressionLevel: 9 }).toBuffer() : await resized.jpeg({ quality: 85 }).toBuffer();
    }
    if (output.length > 8_000_000) throw new Error("Não foi possível ajustar a imagem ao limite do Instagram");
    return { bytes: output, contentType: alpha ? "image/png" : "image/jpeg", extension: alpha ? "png" : "jpg", optimized: true };
  }
  // Recusa playlists/documentos antes de permitir que ffprobe leia o arquivo.
  const signature = bytes.subarray(0, 16);
  const recognizable = bytes.toString("ascii", 4, 8) === "ftyp" || signature.toString("ascii").startsWith("RIFF") || signature.toString("ascii").startsWith("OggS") || signature.toString("ascii").startsWith("ID3") || signature.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (!recognizable) throw new Error("O arquivo não é um áudio ou vídeo reconhecido");
  const folder = await mkdtemp(join(tmpdir(), "dmflow-media-"));
  try {
    const input = join(folder, "input.bin"); await writeFile(input, bytes);
    const { stdout } = await execute(process.env.MEDIA_FFPROBE_PATH ?? "ffprobe", ["-v", "error", "-protocol_whitelist", "file,pipe", "-show_format", "-show_streams", "-of", "json", input], { timeout: 20000, maxBuffer: 1_000_000 });
    const probe = JSON.parse(stdout) as { format?: { format_name?: string }; streams?: { codec_type?: string; disposition?: { attached_pic?: number } }[] };
    const video = probe.streams?.some((stream) => stream.codec_type === "video" && !stream.disposition?.attached_pic);
    const audio = probe.streams?.some((stream) => stream.codec_type === "audio");
    const format = probe.format?.format_name ?? "";
    if (kind === "video") {
      if (!video) throw new Error("O arquivo não contém vídeo");
      if (format.includes("webm") && !bytes.subarray(0, 1024).includes(Buffer.from("webm"))) throw new Error("Use WebM em vez de Matroska/MKV");
      const contentType = format.includes("mp4") ? (bytes.toString("ascii", 8, 12) === "qt  " ? "video/quicktime" : "video/mp4") : format.includes("webm") ? "video/webm" : format === "avi" ? "video/x-msvideo" : format === "ogg" ? "video/ogg" : "";
      if (!contentType) throw new Error("Use vídeo MP4, MOV, WebM, AVI ou OGG");
      return { bytes, contentType, extension: contentType === "video/quicktime" ? "mov" : contentType === "video/x-msvideo" ? "avi" : contentType.split("/")[1], optimized: false };
    }
    if (!audio || video) throw new Error("Selecione um arquivo de áudio, sem faixa de vídeo");
    // Normaliza inclusive MP3/Opus para M4A/AAC aceito pelo Instagram.
    const output = join(folder, "audio.m4a");
    await execute(process.env.MEDIA_FFMPEG_PATH ?? "ffmpeg", ["-v", "error", "-nostdin", "-protocol_whitelist", "file,pipe", "-i", input, "-vn", "-map_metadata", "-1", "-c:a", "aac", "-b:a", "96k", "-threads", "1", "-movflags", "+faststart", output], { timeout: 60000, maxBuffer: 1_000_000 });
    const normalized = await readFile(output);
    if (normalized.length > mediaLimit("audio")) throw new Error("O áudio convertido excede 25 MB; reduza a duração");
    return { bytes: normalized, contentType: "audio/mp4", extension: "m4a", optimized: true };
  } finally {
    if (!folder.startsWith(join(tmpdir(), "dmflow-media-"))) throw new Error("Diretório temporário inválido");
    await rm(folder, { recursive: true, force: true });
  }
}

let storage: S3Client | undefined;
export function mediaStore(): S3Client {
  if (!storage) {
    const endpoint = new URL(process.env.MEDIA_STORAGE_ENDPOINT ?? "http://minio:9000");
    const accessKey = process.env.MINIO_ROOT_USER, secretKey = process.env.MINIO_ROOT_PASSWORD;
    if (!accessKey || !secretKey) throw new Error("Armazenamento de mídia não configurado");
    if (!["http:", "https:"].includes(endpoint.protocol)) throw new Error("Endpoint de armazenamento inválido");
    storage = new S3Client({ endpoint: endpoint.toString(), region: "us-east-1", forcePathStyle: true, maxAttempts: 2, requestHandler: { connectionTimeout: 5000, requestTimeout: 20000 }, credentials: { accessKeyId: accessKey, secretAccessKey: secretKey } });
  }
  return storage;
}
export const mediaBucket = () => process.env.MEDIA_STORAGE_BUCKET ?? "dmflow-media";
export async function saveMedia(key: string, media: PreparedMedia): Promise<void> {
  const store = mediaStore(); const bucket = mediaBucket();
  try { await store.send(new HeadBucketCommand({ Bucket: bucket })); }
  catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode !== 404) throw error;
    try { await store.send(new CreateBucketCommand({ Bucket: bucket })); } catch { await store.send(new HeadBucketCommand({ Bucket: bucket })); }
  }
  await store.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: media.bytes, ContentType: media.contentType, ContentLength: media.bytes.length }));
}
export async function loadMedia(key: string): Promise<Buffer> {
  const response = await mediaStore().send(new GetObjectCommand({ Bucket: mediaBucket(), Key: key }));
  const stream = response.Body as Readable; if (!stream) throw new Error("Arquivo ausente no armazenamento");
  if ((response.ContentLength ?? 0) > MAX_MEDIA_BYTES) { stream.destroy(); throw new Error("Mídia armazenada excede o limite"); }
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of stream) { size += chunk.length; if (size > MAX_MEDIA_BYTES) { stream.destroy(); throw new Error("Mídia armazenada excede o limite"); } chunks.push(chunk); }
  return Buffer.concat(chunks);
}
export async function removeMedia(key: string): Promise<void> { await mediaStore().send(new DeleteObjectCommand({ Bucket: mediaBucket(), Key: key })); }
