"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import Image from "next/image";
import { mediaLimit } from "@dmflow/flow-core";
type Asset = { id: string; name: string; kind: string; size: number; originalSize: number };
export function MediaPicker({ kind, assetId, legacy, onChange }: { kind: string; assetId?: string; legacy?: boolean; onChange: (patch: Record<string, unknown>) => void }) {
  const limit = mediaLimit(kind as "image" | "audio" | "video");
  const client = useQueryClient();
  const [progress, setProgress] = useState<number | null>(null), [error, setError] = useState<string | null>(null), [preview, setPreview] = useState("");
  const controller = useRef<AbortController | null>(null);
  const { data: assets } = useQuery({ queryKey: ["media-assets"], queryFn: () => api.get<Asset[]>("/media") });
  const current = assets?.find((asset) => asset.id === assetId);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    let objectUrl = ""; const abort = new AbortController(); setPreview("");
    if (assetId) api.blob(`/media/${assetId}/content`, abort.signal).then((blob) => { if (!abort.signal.aborted) { objectUrl = URL.createObjectURL(blob); setPreview(objectUrl); } }).catch(() => {});
    return () => { abort.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [assetId]);
  async function upload(file?: File) {
    if (!file) return; setError(null);
    if (!file.size || file.size > limit) { setError(`Escolha um arquivo de até ${limit / 1_000_000} MB.`); return; }
    const active = new AbortController(); controller.current = active; setProgress(0);
    try {
      const saved = await api.upload<Asset>(`/media?kind=${kind}`, file, setProgress, active.signal);
      onChange({ assetId: saved.id, assetName: saved.name, url: undefined });
      await client.invalidateQueries({ queryKey: ["media-assets"] });
    } catch (err) { if (!active.signal.aborted) setError(err instanceof Error ? err.message : "Falha no upload"); }
    finally { setProgress(null); }
  }
  return <section className="flex flex-col gap-2 text-sm" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (progress === null) { if (e.dataTransfer.files.length !== 1) setError("Envie um arquivo por vez."); else upload(e.dataTransfer.files[0]); } }}>
    <label>Arquivo de {kind === "image" ? "imagem" : kind === "audio" ? "áudio" : "vídeo"}<input aria-label="Selecionar arquivo de mídia" type="file" disabled={progress !== null} accept={kind === "image" ? "image/jpeg,image/png,image/webp" : `${kind}/*`} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
    <p className="text-xs text-muted-foreground">Até {limit / 1_000_000} MB. Imagens são otimizadas para a DM; áudios são preparados em M4A.</p>
    {progress !== null && <div><progress max={100} value={progress} aria-label="Progresso do upload" /><p>{progress === 100 ? "Preparando arquivo…" : `${progress}%`}</p><button onClick={() => controller.current?.abort()}>Cancelar</button></div>}
    {error && <p role="alert" className="text-danger">{error}</p>}
    <label>Reutilizar arquivo salvo<select className="w-full rounded border border-border bg-background p-2" value={assetId ?? ""} onChange={(e) => onChange({ assetId: e.target.value || undefined, assetName: assets?.find((asset) => asset.id === e.target.value)?.name, url: undefined })}><option value="">Selecione um arquivo</option>{assets?.filter((asset) => asset.kind === kind).map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></label>
    {legacy && !assetId && <p className="text-xs text-muted-foreground">Mídia antiga preservada. Envie um arquivo para substituí-la.</p>}
    {current && <p className="break-words text-xs">{current.name} · {(current.size / 1_000_000).toFixed(2)} MB</p>}
    {preview && (kind === "image" ? <Image unoptimized width={256} height={192} src={preview} alt={current?.name ?? "Prévia da imagem"} className="max-h-48 rounded object-contain" /> : kind === "audio" ? <audio controls src={preview} className="w-full" /> : <video controls src={preview} className="max-h-48 w-full" />)}
  </section>;
}
