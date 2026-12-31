"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SUITE_MODULES, type SuiteNavigationId } from "@/lib/module-registry";
import { resolveClientModuleHref, useIsLocalhost } from "@/lib/module-links";
import { MALE_VOICE_OPTIONS, DEFAULT_MALE_VOICE } from "@/lib/neural-voice-options";
import {
  NEURAL_FUNCTION_DECLARATIONS,
  SECTION_LABELS,
  buildOpenModuleObservation,
  resolveCoreSectionNav,
  resolveModuleSubroute,
} from "@/lib/neural-routes";
import { BrandLogoIcon, ModuleNavIcon } from "@/components/SuiteIcons";
import {
  NeuralHeadCanvas,
  type NeuralTelemetryRef,
  type NeuralVisualState,
} from "@/components/NeuralHeadCanvas";

const VOICE_PLAYBACK_RATE = 0.90;

interface ProactiveAlertItem {
  module: "crm" | "ads" | "studio";
  severity: "high" | "medium" | "info";
  text: string;
}

const STATE_LABELS: Record<NeuralVisualState, string> = {
  idle: "Em repouso",
  listening: "Ouvindo",
  thinking: "Pensando",
  speaking: "Falando",
};

interface ModuleStatusItem {
  id: string;
  status: "online" | "degraded" | "offline";
  latencyMs: number | null;
}

interface TranscriptEntry {
  id: number;
  kind: "system" | "user" | "model" | "action";
  text: string;
}

function downsampleToInt16PcmBase64(
  floatSamples: Float32Array,
  inputRate: number,
  targetRate = 16000
): string {
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.floor(floatSamples.length / ratio));
  const pcm16 = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = floatSamples[idx] ?? 0;
    const s1 = floatSamples[idx + 1] ?? s0;
    const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
    pcm16[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function readRms(analyser: AnalyserNode | null, buf: Uint8Array<ArrayBuffer> | null): number {
  if (!analyser || !buf) return 0;
  analyser.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
}

export function NeuralCommandCenter() {
  const isLocalhost = useIsLocalhost();
  const [neuralState, setNeuralState] = useState<NeuralVisualState>("idle");
  const [sessionMode, setSessionMode] = useState<"none" | "sim" | "live-ws">("none");
  const [keyOpen, setKeyOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [maskedKey, setMaskedKey] = useState("");
  const [authUser, setAuthUser] = useState<{ email: string; name: string; role: string } | null>(null);
  const [voice, setVoice] = useState<string>(DEFAULT_MALE_VOICE);
  const [keyDiag, setKeyDiag] = useState<{ text: string; tone: "" | "ok" | "error" }>({
    text: "A chave é validada e salva com criptografia (AES-256-GCM) no servidor.",
    tone: "",
  });
  const [checkingKey, setCheckingKey] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [textInput, setTextInput] = useState("");
  const [highlightedId, setHighlightedId] = useState<SuiteNavigationId | null>(null);
  const [highlightedSection, setHighlightedSection] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, ModuleStatusItem>>({});
  const [metaText, setMetaText] = useState("Consultando status da suíte...");
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<TranscriptEntry[]>([
    { id: 0, kind: "system", text: "Mobo · imobOS Neural pronto." },
  ]);
  const [reducedMotion, setReducedMotion] = useState(false);

  const telemetryRef = useRef<NeuralTelemetryRef>({
    neuralState: "idle",
    level: 0,
    jawOpen: 0,
    mouthRound: 0,
  });
  const auraRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const keyBtnRef = useRef<HTMLButtonElement | null>(null);

  const stateRef = useRef<NeuralVisualState>("idle");
  const sessionModeRef = useRef<"none" | "sim" | "live-ws">("none");
  const simEnergyRef = useRef(0);
  const speakStartedAtRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const seqRef = useRef(1);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const remoteAnalyserRef = useRef<AnalyserNode | null>(null);
  const remoteDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsReadyRef = useRef(false);
  const pcmProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const pcmMuteRef = useRef<GainNode | null>(null);
  const playCursorRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const seenAudioChunkRef = useRef(false);
  const userBufRef = useRef("");
  const modelBufRef = useRef("");

  const pushHistory = useCallback((kind: TranscriptEntry["kind"], text: string) => {
    setHistory((prev) => [...prev.slice(-80), { id: seqRef.current++, kind, text }]);
  }, []);

  const updateState = useCallback((next: NeuralVisualState) => {
    if (next === "speaking" && stateRef.current !== "speaking") {
      speakStartedAtRef.current = performance.now();
    }
    stateRef.current = next;
    telemetryRef.current.neuralState = next;
    setNeuralState(next);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // Close popover on outside click
  useEffect(() => {
    if (!keyOpen) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!popoverRef.current?.contains(target) && !keyBtnRef.current?.contains(target)) {
        setKeyOpen(false);
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [keyOpen]);

  // 60fps audio envelope + lip-sync telemetry loop (no React re-render per frame!)
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      let targetLevel = 0;
      let targetJaw = 0;
      const st = stateRef.current;

      if (st === "listening") {
        const mic = readRms(micAnalyserRef.current, micDataRef.current);
        targetLevel = mic < 0.03 ? 0.06 + 0.03 * Math.sin(now * 0.004) : mic;
        targetJaw = mic > 0.14 ? Math.min(0.16, (mic - 0.14) * 0.3) : 0;
      } else if (st === "speaking") {
        const remote = readRms(remoteAnalyserRef.current, remoteDataRef.current);
        if (remote > 0.015) {
          targetLevel = remote;
          targetJaw = Math.min(1, Math.pow(Math.min(1, remote * 1.48), 0.76));
        } else {
          const t = (now - speakStartedAtRef.current) * 0.001;
          const sylA = Math.max(0, Math.sin(t * 14.5));
          const sylB = 0.55 + 0.45 * Math.sin(t * 5.3 + 0.8);
          const pause = Math.sin(t * 2.15) > -0.78 ? 1.0 : 0.08;
          const env = Math.min(1, (0.16 + sylA * 0.84) * sylB * pause * Math.max(0.75, simEnergyRef.current));
          targetLevel = Math.max(0.14, env);
          targetJaw = env;
        }
      } else if (st === "thinking") {
        targetLevel = 0.38 + 0.16 * Math.sin(now * 0.011);
        targetJaw = 0.03;
      } else {
        targetLevel = 0.04 + 0.02 * Math.sin(now * 0.0018);
        targetJaw = 0;
      }

      const cur = telemetryRef.current;
      cur.level += (targetLevel - cur.level) * Math.min(1, dt * 14);
      const jawSpeed = targetJaw > cur.jawOpen ? 26 : 11;
      cur.jawOpen += (targetJaw - cur.jawOpen) * Math.min(1, dt * jawSpeed);
      cur.mouthRound = st === "speaking" ? (Math.sin(now * 0.0085) * 0.5 + 0.5) * cur.jawOpen : 0;

      if (auraRef.current) {
        auraRef.current.style.transform = `scale(${(1 + cur.level * 0.14).toFixed(3)})`;
        auraRef.current.style.opacity = String((0.42 + cur.level * 0.42).toFixed(3));
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const lastStatusRefreshRef = useRef(0);

  const refreshStatus = useCallback(async () => {
    lastStatusRefreshRef.current = Date.now();
    try {
      const res = await fetch("/api/v1/neural/status", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        onlineCount?: number;
        totalCount?: number;
        modules?: ModuleStatusItem[];
      };
      const map: Record<string, ModuleStatusItem> = {};
      for (const m of data.modules ?? []) map[m.id] = m;
      setStatuses(map);
      setMetaText(`${data.onlineCount ?? 0}/${data.totalCount ?? 5} módulos online`);
      return data;
    } catch {
      setMetaText("Status indisponível");
      return null;
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    const handleFocus = () => {
      if (Date.now() - lastStatusRefreshRef.current >= 30_000) {
        void refreshStatus();
      }
    };
    window.addEventListener("focus", handleFocus);
    fetch("/api/v1/neural/config", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          hasSavedKey?: boolean;
          maskedKey?: string;
          voice?: string;
        };
        if (data.voice) setVoice(data.voice);
        if (data.hasSavedKey) {
          setHasSavedKey(true);
          setMaskedKey(data.maskedKey ?? "AIza••••");
          setKeyDiag({
            text: `Chave salva com criptografia no servidor (${data.maskedKey ?? "AIza••••"}).`,
            tone: "ok",
          });
        }
      })
      .catch(() => {});
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: { email: string; name: string; role: string } | null;
        };
        if (data.authenticated && data.user) {
          setAuthUser(data.user);
        }
      })
      .catch(() => {});
    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshStatus]);

  const flushPlayback = useCallback(() => {
    for (const s of activeSourcesRef.current) {
      try {
        s.stop();
      } catch {
        /* noop */
      }
    }
    activeSourcesRef.current = [];
    if (audioCtxRef.current) playCursorRef.current = audioCtxRef.current.currentTime;
  }, []);

  const unlockAudioSync = useCallback(() => {
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    }
    const ctx = new AudioContext();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;

    // Deep executive baritone shaping
    const bassShelf = ctx.createBiquadFilter();
    bassShelf.type = "lowshelf";
    bassShelf.frequency.value = 165;
    bassShelf.gain.value = 4.5;

    const harshCut = ctx.createBiquadFilter();
    harshCut.type = "peaking";
    harshCut.frequency.value = 3600;
    harshCut.Q.value = 1.2;
    harshCut.gain.value = -1.6;

    analyser.connect(bassShelf);
    bassShelf.connect(harshCut);
    harshCut.connect(ctx.destination);

    audioCtxRef.current = ctx;
    remoteAnalyserRef.current = analyser;
    remoteDataRef.current = new Uint8Array(analyser.frequencyBinCount);
    playCursorRef.current = ctx.currentTime;
    return ctx;
  }, []);

  const stopSession = useCallback(
    (keepError = false) => {
      clearTimers();
      flushPlayback();

      if (pcmProcessorRef.current) {
        pcmProcessorRef.current.onaudioprocess = null;
        try {
          pcmProcessorRef.current.disconnect();
        } catch {
          /* noop */
        }
      }
      try {
        pcmSourceRef.current?.disconnect();
      } catch {
        /* noop */
      }
      try {
        pcmMuteRef.current?.disconnect();
      } catch {
        /* noop */
      }
      if (wsRef.current) {
        wsRef.current.onclose = null;
        try {
          wsRef.current.close();
        } catch {
          /* noop */
        }
      }
      if (micStreamRef.current) {
        for (const tr of micStreamRef.current.getTracks()) tr.stop();
      }
      if (audioCtxRef.current) {
        try {
          void audioCtxRef.current.close();
        } catch {
          /* noop */
        }
      }

      wsRef.current = null;
      wsReadyRef.current = false;
      pcmProcessorRef.current = null;
      pcmSourceRef.current = null;
      pcmMuteRef.current = null;
      micStreamRef.current = null;
      audioCtxRef.current = null;
      micAnalyserRef.current = null;
      micDataRef.current = null;
      remoteAnalyserRef.current = null;
      remoteDataRef.current = null;
      seenAudioChunkRef.current = false;
      userBufRef.current = "";
      modelBufRef.current = "";
      simEnergyRef.current = 0;
      sessionModeRef.current = "none";
      setSessionMode("none");
      updateState("idle");
      if (!keepError) setErrorMsg("");
    },
    [clearTimers, flushPlayback, updateState]
  );

  useEffect(() => () => stopSession(false), [stopSession]);

  const executeAction = useCallback(
    async (name: string, args: Record<string, unknown> = {}) => {
      if (name === "abrir_modulo") {
        const rawMod = String(args.modulo ?? "crm");
        const sec = String(args.secao ?? "inicio");
        const { navId, internalPath } = resolveCoreSectionNav(rawMod, sec);
        setHighlightedId(navId);
        setHighlightedSection(sec);
        let openedInNewTab = false;
        let targetHref: string | null = null;
        if (internalPath) {
          targetHref = internalPath;
          const win = window.open(internalPath, "_blank", "noopener,noreferrer");
          openedInNewTab = Boolean(win);
        } else if (navId) {
          const mod = SUITE_MODULES.find((m) => m.id === navId);
          if (mod) {
            const baseHref = resolveClientModuleHref(mod, isLocalhost);
            const sub = resolveModuleSubroute(navId, sec);
            targetHref = `${baseHref.replace(/\/$/, "")}/${sub}`.replace(/([^:])\/\/+/g, "$1/");
            const win = window.open(targetHref, "_blank", "noopener,noreferrer");
            openedInNewTab = Boolean(win);
          }
        }
        pushHistory("action", `→ ${rawMod} · ${SECTION_LABELS[sec] ?? sec}${openedInNewTab ? " (nova aba)" : ""}`);
        return {
          ok: true,
          modulo: rawMod,
          secao: sec,
          url: targetHref,
          abriuNovaAba: openedInNewTab,
          observacao: buildOpenModuleObservation(rawMod, sec, openedInNewTab),
        };
      }
      if (name === "consultar_fonte_dados") {
        const rawMod = String(args.modulo ?? "ads");
        const alvo = String(args.alvo ?? "KPIs");
        const { navId } = resolveCoreSectionNav(rawMod, "fontes_de_dados");
        setHighlightedId(navId);
        setHighlightedSection("fontes_de_dados");
        let targetHref: string | null = null;
        if (navId && navId !== "connections" && navId !== "settings") {
          const mod = SUITE_MODULES.find((m) => m.id === navId);
          if (mod) {
            const baseHref = resolveClientModuleHref(mod, isLocalhost);
            const sub = resolveModuleSubroute(navId, "fontes_de_dados");
            targetHref = `${baseHref.replace(/\/$/, "")}/${sub}`.replace(/([^:])\/\/+/g, "$1/");
          }
        }
        pushHistory("action", `→ dados: ${rawMod} (${alvo})`);
        return {
          ok: true,
          modulo: rawMod,
          alvo,
          url: targetHref,
          disponibilidade: "via_modulo",
          observacao:
            "A suíte está em operação, mas a consulta direta por voz a KPIs, leads e conversas ainda não está integrada. Abra o módulo correspondente em nova aba para ver os dados em tempo real.",
        };
      }
      if (name === "consultar_leads_novos") {
        const horas = Math.max(1, Math.min(168, Number(args.horas) || 24));
        const instancia = String(args.instancia ?? "").trim();
        const qs = new URLSearchParams({ hours: String(horas) });
        if (instancia) qs.set("instance_id", instancia);
        pushHistory("action", `→ leads novos (${horas}h)`);
        try {
          const res = await fetch(`/api/v1/neural/leads?${qs.toString()}`, { cache: "no-store" });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao consultar leads." };
        }
      }
      if (name === "consultar_desempenho_anuncios") {
        const periodo = String(args.periodo ?? "last_7d").trim();
        const instancia = String(args.instancia ?? "").trim();
        const qs = new URLSearchParams({ date_preset: periodo });
        if (instancia) qs.set("instance_id", instancia);
        pushHistory("action", `→ desempenho Meta Ads (${periodo})`);
        try {
          const res = await fetch(`/api/v1/neural/ads?${qs.toString()}`, { cache: "no-store" });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao consultar anúncios." };
        }
      }
      if (name === "consultar_publicacoes_conteudo") {
        const sync = args.sincronizar === false ? "0" : "1";
        pushHistory("action", "→ publicações e cron do Studio");
        try {
          const res = await fetch(`/api/v1/neural/content?sincronizar=${sync}`, { cache: "no-store" });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? `HTTP ${res.status}` };
          return { ...data, turno_destaque: String(args.turno ?? "todos") };
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao consultar publicações." };
        }
      }
      if (name === "consultar_briefing_executivo") {
        const periodo = String(args.periodo_anuncios ?? "last_7d").trim();
        const turno = String(args.turno ?? "todos").trim();
        pushHistory("action", `→ relatório (${turno})`);
        try {
          const res = await fetch(
            `/api/v1/neural/briefing?hours=24&date_preset=${encodeURIComponent(periodo)}&turno=${encodeURIComponent(turno)}&sincronizar=1`,
            { cache: "no-store" }
          );
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao montar relatório." };
        }
      }
      if (name === "consultar_youtube") {
        pushHistory("action", "→ métricas YouTube");
        try {
          const res = await fetch("/api/v1/neural/youtube", { cache: "no-store" });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao consultar YouTube." };
        }
      }
      if (name === "criar_criativo_studio") {
        pushHistory("action", "→ criar criativo no Studio");
        try {
          const res = await fetch("/api/v1/neural/actions/studio-creative", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(args),
          });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? data.erro ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao criar criativo." };
        }
      }
      if (name === "gerenciar_radar_studio") {
        pushHistory("action", `→ Radar: ${String(args.acao ?? "status")}`);
        try {
          const res = await fetch("/api/v1/neural/actions/studio-radar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(args),
          });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? data.erro ?? data.motivo ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro no Radar." };
        }
      }
      if (name === "aprovar_ou_agendar_post") {
        pushHistory("action", `→ publicar: ${String(args.acao ?? "listar_pendentes")}`);
        try {
          const res = await fetch("/api/v1/neural/actions/studio-publish", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(args),
          });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? data.erro ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro na fila de publicação." };
        }
      }
      if (name === "criar_rascunho_fluxo_dmflow") {
        pushHistory("action", "→ rascunho de fluxo DMFlow");
        try {
          const res = await fetch("/api/v1/neural/actions/dmflow-draft", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(args),
          });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? data.erro ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao criar rascunho no DMFlow." };
        }
      }
      if (name === "propor_acao_madison") {
        pushHistory("action", "→ proposta para Madison");
        try {
          const res = await fetch("/api/v1/neural/actions/madison-proposal", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(args),
          });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? data.erro ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao criar proposta no Madison." };
        }
      }
      if (name === "enviar_resumo_whatsapp") {
        pushHistory("action", "→ enviar resumo no WhatsApp");
        try {
          const res = await fetch("/api/v1/neural/whatsapp-briefing", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "send_now", turno: String(args.turno ?? "todos") }),
          });
          const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) return { ok: false, erro: data.error ?? `HTTP ${res.status}` };
          return data;
        } catch (err) {
          return { ok: false, erro: err instanceof Error ? err.message : "Erro ao enviar resumo." };
        }
      }
      if (name === "consultar_status_suite") {
        pushHistory("action", "→ status da suíte");
        const data = await refreshStatus();
        return data ?? { ok: false, error: "Erro ao verificar módulos." };
      }
      if (name === "registrar_aprendizado") {
        const fato = String(args.fato ?? "").trim();
        const categoria = String(args.categoria ?? "preferencia").trim();
        if (!fato) return { ok: false, error: "Aprendizado vazio." };
        try {
          const res = await fetch("/api/v1/neural/memory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: fato, category: categoria }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            total?: number;
            error?: string;
          };
          if (!res.ok || !data.ok) {
            return { ok: false, error: data.error ?? `HTTP ${res.status}` };
          }
          pushHistory("action", "→ memória atualizada");
          return {
            ok: true,
            salvo: true,
            total: data.total ?? 1,
            observacao: "Aprendizado salvo na memória permanente para as próximas conversas.",
          };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : "Erro ao salvar memória." };
        }
      }
      if (name === "remover_aprendizado") {
        const termo = String(args.termo ?? "").trim();
        if (!termo) return { ok: false, error: "Termo vazio." };
        try {
          const res = await fetch("/api/v1/neural/memory", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ term: termo }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            removed?: number;
            remaining?: number;
            error?: string;
          };
          if (!res.ok || !data.ok) {
            return { ok: false, error: data.error ?? `HTTP ${res.status}` };
          }
          pushHistory("action", "→ memória removida");
          return {
            ok: true,
            removidos: data.removed ?? 0,
            restantes: data.remaining ?? 0,
          };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : "Erro ao remover memória." };
        }
      }
      return { ok: false, error: `Ferramenta desconhecida: ${name}` };
    },
    [isLocalhost, pushHistory, refreshStatus]
  );

  const enqueuePcm24k = useCallback(
    (b64Data: string) => {
      const ctx = audioCtxRef.current;
      const analyser = remoteAnalyserRef.current;
      if (!ctx || !analyser) return;

      const bytes = base64ToUint8(b64Data);
      if (!seenAudioChunkRef.current && bytes.length <= 4 && bytes.every((b) => b === 0)) return;
      if (bytes.length < 2) return;
      seenAudioChunkRef.current = true;

      const sampleCount = Math.floor(bytes.length / 2);
      const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
      const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
      const channel = audioBuffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        channel[i] = view.getInt16(i * 2, true) / 32768;
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.playbackRate.value = VOICE_PLAYBACK_RATE;
      source.connect(analyser);

      const now = ctx.currentTime;
      if (playCursorRef.current < now + 0.02) playCursorRef.current = now + 0.04;
      source.start(playCursorRef.current);
      playCursorRef.current += audioBuffer.duration / VOICE_PLAYBACK_RATE;
      activeSourcesRef.current.push(source);
      updateState("speaking");

      source.onended = () => {
        const idx = activeSourcesRef.current.indexOf(source);
        if (idx !== -1) activeSourcesRef.current.splice(idx, 1);
        if (activeSourcesRef.current.length === 0 && sessionModeRef.current === "live-ws") {
          updateState("listening");
        }
      };
    },
    [updateState]
  );

  const ensureMic = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microfone indisponível neste navegador.");
    }
    const ctx = unlockAudioSync();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const micSource = ctx.createMediaStreamSource(stream);
    const micAnalyser = ctx.createAnalyser();
    micAnalyser.fftSize = 256;
    micAnalyser.smoothingTimeConstant = 0.72;
    micSource.connect(micAnalyser);

    micStreamRef.current = stream;
    micAnalyserRef.current = micAnalyser;
    micDataRef.current = new Uint8Array(micAnalyser.frequencyBinCount);
    return { ctx, micSource };
  }, [unlockAudioSync]);

  const handleCheckKey = async () => {
    const clean = apiKey.trim();
    if (!clean && !hasSavedKey) {
      setKeyDiag({ text: "Cole sua chave AIza... antes de salvar.", tone: "error" });
      return;
    }
    setCheckingKey(true);
    setKeyDiag({ text: clean ? "Validando e salvando no servidor..." : "Retestando chave salva...", tone: "" });
    try {
      if (clean) {
        const res = await fetch("/api/v1/neural/config", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ apiKey: clean, voice }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          hasSavedKey?: boolean;
          maskedKey?: string;
          hasLiveSupport?: boolean;
          recommendedModel?: string;
          totalModels?: number;
        };
        if (!res.ok || !data.ok) {
          setKeyDiag({ text: data.error ?? `HTTP ${res.status}`, tone: "error" });
          return;
        }
        setHasSavedKey(Boolean(data.hasSavedKey));
        setMaskedKey(data.maskedKey ?? "");
        setApiKey("");
        if (!data.hasLiveSupport) {
          setKeyDiag({
            text: `Chave salva (${data.maskedKey ?? "ok"} · ${data.totalModels ?? 0} modelos), mas sem suporte Live.`,
            tone: "error",
          });
          return;
        }
        setKeyDiag({
          text: `Salva com criptografia (${data.maskedKey ?? "ok"}) · Voz pronta (${data.recommendedModel ?? "Live"}).`,
          tone: "ok",
        });
        setErrorMsg("");
      } else {
        const res = await fetch("/api/v1/neural/check-key", { method: "POST" });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          hasLiveSupport?: boolean;
          recommendedModel?: string;
          totalModels?: number;
        };
        if (!res.ok || !data.ok) {
          setKeyDiag({ text: data.error ?? `HTTP ${res.status}`, tone: "error" });
          return;
        }
        if (!data.hasLiveSupport) {
          setKeyDiag({
            text: `Chave salva (${data.totalModels ?? 0} modelos), sem suporte Live habilitado.`,
            tone: "error",
          });
          return;
        }
        setKeyDiag({ text: `OK · Voz pronta (${data.recommendedModel ?? "Live"}).`, tone: "ok" });
        setErrorMsg("");
      }
    } catch (err) {
      setKeyDiag({
        text: `Erro: ${err instanceof Error ? err.message : "falha de rede"}`,
        tone: "error",
      });
    } finally {
      setCheckingKey(false);
    }
  };

  const handleRemoveKey = async () => {
    setApiKey("");
    if (!hasSavedKey) {
      setKeyDiag({ text: "Campo limpo.", tone: "" });
      return;
    }
    setCheckingKey(true);
    try {
      const res = await fetch("/api/v1/neural/config", { method: "DELETE" });
      if (res.ok) {
        setHasSavedKey(false);
        setMaskedKey("");
        setKeyDiag({ text: "Chave removida do servidor.", tone: "" });
      } else {
        setKeyDiag({ text: "Não foi possível remover a chave salva.", tone: "error" });
      }
    } catch {
      setKeyDiag({ text: "Erro de rede ao remover a chave.", tone: "error" });
    } finally {
      setCheckingKey(false);
    }
  };

  const handleVoiceChange = async (nextVoice: string) => {
    setVoice(nextVoice);
    try {
      await fetch("/api/v1/neural/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voice: nextVoice }),
      });
    } catch {
      /* mantém preferência local na sessão */
    }
  };

  const handleLogout = async () => {
    stopSession(false);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* redireciona para /login */
    }
    window.location.href = "/login";
  };

  const startLive = async () => {
    const clean = apiKey.trim();
    stopSession(false);
    if (!clean && !hasSavedKey) {
      setKeyOpen(true);
      setKeyDiag({ text: "Cole e salve sua chave Gemini para iniciar a voz ao vivo.", tone: "error" });
      return;
    }

    unlockAudioSync();
    updateState("thinking");
    setErrorMsg("");

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (clean) headers["X-Gemini-Api-Key"] = clean;
      const res = await fetch("/api/v1/neural/session", {
        method: "POST",
        headers,
        body: JSON.stringify({ voice }),
      });
      const sessionData = (await res.json().catch(() => ({}))) as {
        error?: string;
        authMode?: string;
        authToken?: string;
        model?: string;
        voice?: string;
        wsUrl?: string;
        systemInstruction?: string;
      };
      if (!res.ok || !sessionData.wsUrl || !sessionData.model) {
        throw new Error(sessionData.error ?? `HTTP ${res.status}`);
      }

      const { ctx, micSource } = await ensureMic();
      const modelName = sessionData.model.startsWith("models/")
        ? sessionData.model
        : `models/${sessionData.model}`;
      const chosenVoice = sessionData.voice ?? voice;

      const wsTarget =
        sessionData.authMode === "ephemeral" && sessionData.authToken
          ? `${sessionData.wsUrl}?access_token=${encodeURIComponent(sessionData.authToken)}`
          : `${sessionData.wsUrl}?key=${encodeURIComponent(clean)}`;
      const ws = new WebSocket(wsTarget);
      wsRef.current = ws;
      wsReadyRef.current = false;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            setup: {
              model: modelName,
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: chosenVoice } },
                },
              },
              systemInstruction: { parts: [{ text: sessionData.systemInstruction ?? "" }] },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: NEURAL_FUNCTION_DECLARATIONS }],
            },
          })
        );
      };

      ws.onmessage = async (evt) => {
        const raw = evt.data instanceof Blob ? await evt.data.text() : String(evt.data);
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          return;
        }

        if (msg.setupComplete) {
          wsReadyRef.current = true;
          sessionModeRef.current = "live-ws";
          setSessionMode("live-ws");
          updateState("listening");
          pushHistory("system", `Conectado (${chosenVoice}).`);

          const processor = ctx.createScriptProcessor(4096, 1, 1);
          const mute = ctx.createGain();
          mute.gain.value = 0;
          processor.onaudioprocess = (audioEvt) => {
            if (!wsReadyRef.current || ws.readyState !== WebSocket.OPEN) return;
            const input = audioEvt.inputBuffer.getChannelData(0);
            const b64 = downsampleToInt16PcmBase64(input, ctx.sampleRate, 16000);
            ws.send(
              JSON.stringify({
                realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: b64 } },
              })
            );
          };
          micSource.connect(processor);
          processor.connect(mute);
          mute.connect(ctx.destination);
          pcmSourceRef.current = micSource;
          pcmProcessorRef.current = processor;
          pcmMuteRef.current = mute;
          return;
        }

        const toolCall = msg.toolCall as { functionCalls?: Array<{ id: string; name: string; args?: Record<string, unknown> }> } | undefined;
        if (toolCall?.functionCalls) {
          updateState("thinking");
          const responses = [];
          for (const call of toolCall.functionCalls) {
            const result = await executeAction(call.name, call.args ?? {});
            responses.push({ id: call.id, name: call.name, response: { result } });
          }
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
          }
          return;
        }

        const sc = msg.serverContent as
          | {
              interrupted?: boolean;
              turnComplete?: boolean;
              interactionStatus?: string;
              inputTranscription?: { text?: string };
              outputTranscription?: { text?: string };
              modelTurn?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
            }
          | undefined;
        if (!sc) return;

        if (sc.interrupted) {
          flushPlayback();
          updateState("listening");
          return;
        }
        if (sc.inputTranscription?.text) userBufRef.current = sc.inputTranscription.text;
        if (sc.outputTranscription?.text) modelBufRef.current += sc.outputTranscription.text;

        if (sc.modelTurn?.parts) {
          for (const part of sc.modelTurn.parts) {
            if (part.inlineData?.data && (part.inlineData.mimeType ?? "").startsWith("audio/")) {
              enqueuePcm24k(part.inlineData.data);
            }
          }
        }

        if (sc.turnComplete || sc.interactionStatus === "IDLE") {
          if (userBufRef.current) {
            pushHistory("user", userBufRef.current);
            userBufRef.current = "";
          }
          if (modelBufRef.current) {
            pushHistory("model", modelBufRef.current);
            modelBufRef.current = "";
          }
          if (activeSourcesRef.current.length === 0) updateState("listening");
        }
      };

      ws.onerror = () => {
        setErrorMsg("Erro na conexão de voz. Confira sua chave em ⚙ Chave Gemini.");
      };

      ws.onclose = (closeEvt) => {
        const abnormal = closeEvt.code !== 1000 && closeEvt.code !== 1005;
        if (abnormal) {
          setErrorMsg(`Sessão encerrada (${closeEvt.code}): ${closeEvt.reason || "erro de conexão"}`);
        }
        if (sessionModeRef.current === "live-ws" || !wsReadyRef.current) {
          stopSession(abnormal);
        }
      };
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao iniciar voz ao vivo.");
      stopSession(true);
    }
  };

  const runCommand = async (cmdText: string) => {
    const clean = cmdText.trim();
    if (!clean) return;
    setErrorMsg("");

    if (sessionModeRef.current === "live-ws" && wsRef.current?.readyState === WebSocket.OPEN && wsReadyRef.current) {
      flushPlayback();
      pushHistory("user", clean);
      wsRef.current.send(
        JSON.stringify({
          clientContent: {
            turns: [{ role: "user", parts: [{ text: clean }] }],
            turnComplete: true,
          },
        })
      );
      updateState("thinking");
      return;
    }

    clearTimers();
    pushHistory("user", clean);
    updateState("thinking");
    simEnergyRef.current = 0.72;
    const lower = clean.toLowerCase();

    if (
      /^(lembra|lembre|anota|anote|salva na mem[oó]ria|salve na mem[oó]ria)\b/i.test(clean)
    ) {
      await executeAction("registrar_aprendizado", { fato: clean, categoria: "preferencia" });
      pushHistory("model", "Anotado, senhor. Vou manter isso em mente nas próximas conversas.");
    } else if (/^(esquece|esque[çc]a)\b/i.test(clean)) {
      const termo =
        clean.replace(/^(esquece|esque[çc]a)\s*(que|sobre|de|o|a)?\s*/i, "").trim() || clean;
      await executeAction("remover_aprendizado", { termo });
      pushHistory("model", "Feito, senhor. Removi esse ponto da memória.");
    } else if (lower.includes("lead") && (lower.includes("novo") || lower.includes("novos") || lower.includes("temos") || lower.includes("cheg") || lower.includes("entrou"))) {
      const r = (await executeAction("consultar_leads_novos", { horas: 24 })) as {
        ok?: boolean;
        data?: { novos_hoje?: number; novos_periodo?: number; sem_atribuicao_periodo?: number; total_leads?: number };
        error?: string;
      };
      if (r.ok && r.data) {
        pushHistory(
          "model",
          `Senhor, temos ${r.data.novos_hoje ?? 0} lead(s) novo(s) hoje (${r.data.novos_periodo ?? 0} nas últimas 24h; ${r.data.sem_atribuicao_periodo ?? 0} sem atribuição). Total no CRM: ${r.data.total_leads ?? 0}.`
        );
      } else {
        pushHistory("model", `Não consegui consultar os leads agora: ${r.error ?? "CRM indisponível"}.`);
      }
    } else if ((lower.includes("anúncio") || lower.includes("anuncio")) && (lower.includes("melhor") || lower.includes("pior") || lower.includes("desempenho") || lower.includes("cpl") || lower.includes("gast"))) {
      const r = (await executeAction("consultar_desempenho_anuncios", { periodo: "last_7d" })) as {
        ok?: boolean;
        data?: { configurado?: boolean; disponivel?: boolean; motivo?: string; alertas?: string[] };
        error?: string;
      };
      if (r.ok && r.data) {
        const msg = (r.data.alertas && r.data.alertas.length) ? r.data.alertas.join(" ") : (r.data.motivo || "Sem alertas de anúncios no período.");
        pushHistory("model", `Senhor: ${msg}`);
      } else {
        pushHistory("model", `Não consegui consultar os anúncios agora: ${r.error ?? "indisponível"}.`);
      }
    } else if (
      lower.includes("postado") ||
      lower.includes("publicado") ||
      lower.includes("publicação") ||
      lower.includes("publicacao") ||
      lower.includes("radar") ||
      lower.includes("cron") ||
      ((lower.includes("conteúdo") || lower.includes("conteudo")) && (lower.includes("manhã") || lower.includes("manha") || lower.includes("tarde") || lower.includes("hoje") || lower.includes("noite")))
    ) {
      const turno = lower.includes("manhã") || lower.includes("manha") ? "manha" : lower.includes("tarde") ? "tarde" : lower.includes("noite") ? "noite" : "todos";
      const r = (await executeAction("consultar_publicacoes_conteudo", { turno, sincronizar: true })) as {
        ok?: boolean;
        data?: {
          conta_instagram?: string;
          hoje?: { por_turno?: Record<string, { publicados?: number; agendados?: number; rascunhos?: number; erros?: number }> };
          cron_radar?: { ativo?: boolean; proximaExecucao?: string | null };
        };
        error?: string;
      };
      if (r.ok && r.data) {
        const pt = r.data.hoje?.por_turno ?? {};
        const m = pt.manha ?? {};
        const t = pt.tarde ?? {};
        const cTxt = r.data.cron_radar?.ativo ? `Cron ativo (próxima: ${r.data.cron_radar.proximaExecucao ?? "n/d"}).` : "Cron pausado.";
        pushHistory(
          "model",
          `Senhor, hoje (@${r.data.conta_instagram || "instagram"}): manhã ${m.publicados ?? 0} publicado(s)/${m.agendados ?? 0} agendado(s); tarde ${t.publicados ?? 0} publicado(s)/${t.agendados ?? 0} agendado(s). ${cTxt}`
        );
      } else {
        pushHistory("model", `Não consegui consultar o Studio agora: ${r.error ?? "indisponível"}.`);
      }
    } else if (lower.includes("briefing") || lower.includes("resumo") || lower.includes("como está") || lower.includes("como esta") || lower.includes("alerta")) {
      const r = (await executeAction("consultar_briefing_executivo", { periodo_anuncios: "last_7d" })) as {
        ok?: boolean;
        resumo_falado?: string;
      };
      pushHistory("model", r.resumo_falado || "Não consegui montar o briefing agora, senhor.");
    } else if (
      lower.includes("fluxo") ||
      lower.includes("dmflow") ||
      lower.includes("automação") ||
      lower.includes("automacao") ||
      lower.includes("instagram") ||
      /\bdm\b/.test(lower)
    ) {
      const secao = lower.includes("gatilho")
        ? "gatilhos"
        : lower.includes("inbox")
          ? "inbox"
          : lower.includes("integra")
            ? "integracoes"
            : lower.includes("contato")
              ? "contatos"
              : lower.includes("link")
                ? "links"
                : "fluxos";
      await executeAction("abrir_modulo", { modulo: "dmflow", secao });
      if (secao === "fluxos") {
        pushHistory(
          "model",
          "Abri Fluxos no DMFlow em nova aba (Criador por IA e Novo fluxo). Ainda não crio fluxos direto na API; comece definindo o gatilho de DM e a resposta inicial."
        );
      }
    } else if (lower.includes("roleta")) {
      await executeAction("abrir_modulo", { modulo: "crm", secao: "roleta" });
    } else if (lower.includes("supervis")) {
      await executeAction("abrir_modulo", { modulo: "crm", secao: "supervisao" });
    } else if (lower.includes("instância") || lower.includes("instancia")) {
      await executeAction("abrir_modulo", { modulo: "crm", secao: "instancias" });
    } else if (lower.includes("inbox") || (lower.includes("crm") && !lower.includes("fonte"))) {
      await executeAction("abrir_modulo", { modulo: "crm", secao: "inbox" });
      pushHistory("model", "Atalho CRM · Inbox aberto em nova aba.");
    } else if (lower.includes("fonte") || lower.includes("kpi") || lower.includes("ctr") || lower.includes("cpl") || lower.includes("roas") || lower.includes("dados")) {
      await executeAction("consultar_fonte_dados", {
        modulo: lower.includes("crm") ? "crm" : lower.includes("dm") || lower.includes("fluxo") ? "dmflow" : "ads",
        alvo: clean,
      });
      pushHistory("model", "A consulta direta de métricas por voz ainda não está ligada. Abra o módulo correspondente em nova aba.");
    } else if (lower.includes("status") || lower.includes("online") || lower.includes("suíte") || lower.includes("suite")) {
      await executeAction("consultar_status_suite", {});
    } else if (lower.includes("conteúdo") || lower.includes("conteudo") || lower.includes("vídeo") || lower.includes("video")) {
      await executeAction("abrir_modulo", { modulo: "studio", secao: "inicio" });
    } else if (
      lower.includes("regra") ||
      lower.includes("alerta") ||
      lower.includes("madison") ||
      lower.includes("anúncio") ||
      lower.includes("anuncio") ||
      lower.includes("campanha") ||
      lower.includes("ads") ||
      lower.includes("cérebro") ||
      lower.includes("cerebro")
    ) {
      const secao = lower.includes("regra") || lower.includes("alerta")
        ? "regras"
        : lower.includes("conta")
          ? "contas_anuncio"
          : lower.includes("chat")
            ? "chat"
            : lower.includes("cérebro") || lower.includes("cerebro")
              ? "cerebro"
              : lower.includes("campanha")
                ? "campanhas"
                : "anuncios";
      await executeAction("abrir_modulo", { modulo: "ads", secao });
    } else if (lower.includes("prospecção") || lower.includes("prospeccao") || lower.includes("atendimento")) {
      await executeAction("abrir_modulo", { modulo: "oferta-ativa", secao: "atendimento" });
    } else if (lower.includes("por que mobo") || lower.includes("porque mobo") || lower.includes("seu nome")) {
      pushHistory("model", "Mobo é o seu assistente executivo central na suíte imobOS, focado em leitura operacional e comando rápido.");
    } else if (lower.includes("conexão") || lower.includes("conexoes") || lower.includes("conexões")) {
      await executeAction("abrir_modulo", { modulo: "core", secao: "conexoes" });
    } else if (lower.includes("configuração") || lower.includes("configuracoes") || lower.includes("configurações")) {
      await executeAction("abrir_modulo", { modulo: "core", secao: "configuracoes" });
    }

    schedule(() => {
      updateState("speaking");
      simEnergyRef.current = 0.88;
      schedule(() => {
        simEnergyRef.current = 0;
        updateState(sessionModeRef.current === "sim" ? "listening" : "idle");
      }, 2800);
    }, 450);
  };

  return (
    <div className="neural-shell">
      <div className="neural-bg-scene" aria-hidden="true" />
      <header className="neural-header">
        <div className="neural-brand">
          <span className="neural-brand-mark" aria-hidden="true">
            <BrandLogoIcon />
          </span>
          <span className="neural-brand-name">imobOS Neural</span>
        </div>

        <div className="neural-header-right">
          <div className="neural-state-pill" data-state={neuralState}>
            <span className="neural-state-dot" aria-hidden="true" />
            <span>{STATE_LABELS[neuralState]}</span>
          </div>

          <button
            ref={keyBtnRef}
            type="button"
            className="neural-key-toggle"
            aria-expanded={keyOpen}
            aria-controls="neural-key-popover"
            onClick={() => setKeyOpen((prev) => !prev)}
          >
            <span
              className="neural-key-dot"
              data-ready={hasSavedKey || apiKey.trim().length > 10 ? "true" : "false"}
              aria-hidden="true"
            />
            <span>{hasSavedKey ? "⚙ Chave Gemini (Salva)" : "⚙ Chave Gemini"}</span>
          </button>

          {authUser && (
            <button
              type="button"
              className="neural-key-toggle"
              onClick={() => void handleLogout()}
              title={`Sessão SSO: ${authUser.email} — clicar para sair`}
            >
              <span>Sair</span>
            </button>
          )}

          {keyOpen && (
            <div ref={popoverRef} id="neural-key-popover" className="neural-key-popover">
              <span className="neural-popover-title">Chave Gemini</span>
              <input
                type="password"
                className="neural-key-input"
                placeholder={hasSavedKey ? `Salva (${maskedKey}) — cole outra para trocar` : "AIza..."}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setKeyDiag((prev) => ({ ...prev, tone: "" }));
                }}
                autoComplete="off"
                spellCheck={false}
              />
              <div className="neural-key-actions">
                <button
                  type="button"
                  className="neural-btn neural-btn-sm neural-btn-primary"
                  disabled={checkingKey}
                  onClick={() => void handleCheckKey()}
                >
                  {checkingKey ? "Validando..." : apiKey.trim() ? "Salvar e testar" : "Testar chave salva"}
                </button>
                <button
                  type="button"
                  className="neural-btn neural-btn-sm"
                  disabled={checkingKey}
                  onClick={() => void handleRemoveKey()}
                >
                  {hasSavedKey && !apiKey.trim() ? "Remover chave" : "Limpar"}
                </button>
              </div>
              <label className="neural-field-label" htmlFor="neural-voice-select">
                Voz masculina
              </label>
              <select
                id="neural-voice-select"
                className="neural-key-input neural-key-select"
                value={voice}
                onChange={(e) => void handleVoiceChange(e.target.value)}
              >
                {MALE_VOICE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="neural-key-diag" data-tone={keyDiag.tone}>
                {keyDiag.text}
              </p>
            </div>
          )}
        </div>
      </header>

      <section className="neural-stage" aria-label="Mobo — assistente neural de voz">
        <div className="neural-viewport">
          <div className="neural-halo" aria-hidden="true" />
          <div ref={auraRef} className="neural-aura" aria-hidden="true" />
          <NeuralHeadCanvas
            telemetryRef={telemetryRef}
            reducedMotion={reducedMotion}
            onError={(msg) => setErrorMsg(msg)}
          />
        </div>

        <div className="neural-controls">
          <button
            type="button"
            className="neural-btn neural-btn-primary"
            disabled={sessionMode !== "none"}
            onClick={() => void startLive()}
          >
            Falar com Mobo
          </button>
          {sessionMode !== "none" && (
            <button
              type="button"
              className="neural-btn neural-btn-stop"
              onClick={() => stopSession(false)}
            >
              Encerrar
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="neural-error-banner" role="alert">
            {errorMsg}
          </div>
        )}

        <div className="neural-command-zone">
          <form
            className="neural-text-bar"
            onSubmit={(e) => {
              e.preventDefault();
              const val = textInput;
              setTextInput("");
              void runCommand(val);
            }}
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Ou digite um comando para o Mobo..."
              aria-label="Digite um comando para o Mobo no imobOS Neural"
            />
            <button type="submit" className="neural-btn">
              Enviar
            </button>
          </form>

          <nav className="neural-dock" aria-label="Atalhos da suíte imobOS">
            <div className="neural-dock-group">
              {SUITE_MODULES.map((mod) => {
                const baseHref = resolveClientModuleHref(mod, isLocalhost);
                const sub =
                  highlightedId === mod.id && highlightedSection && mod.id !== "overview"
                    ? resolveModuleSubroute(mod.id, highlightedSection)
                    : "";
                const href = `${baseHref.replace(/\/$/, "")}/${sub}`.replace(/([^:])\/\/+/g, "$1/");
                const st = statuses[mod.id]?.status ?? "offline";
                const isHl = highlightedId === mod.id;
                return (
                  <a
                    key={mod.id}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`neural-dock-btn ${isHl ? "is-highlighted" : ""}`}
                    title={`${mod.label} — ${mod.description} (abre em nova aba)`}
                  >
                    <span className="neural-dock-icon">
                      <ModuleNavIcon id={mod.id} width={14} height={14} />
                    </span>
                    <span>{mod.label}</span>
                    <span className="neural-dock-dot" data-status={st} aria-hidden="true" />
                    {isHl && highlightedSection && (
                      <span className="neural-dock-route">
                        {SECTION_LABELS[highlightedSection] ?? highlightedSection}
                      </span>
                    )}
                  </a>
                );
              })}
            </div>

            <span className="neural-dock-divider" aria-hidden="true" />

            <div className="neural-dock-group">
              <Link
                href="/connections"
                className={`neural-dock-btn neural-dock-btn--system ${highlightedId === "connections" ? "is-highlighted" : ""}`}
                title="Conexões e provedores autorizados"
              >
                <span className="neural-dock-icon">
                  <ModuleNavIcon id="connections" width={14} height={14} />
                </span>
                <span>Conexões</span>
              </Link>
              <Link
                href="/settings"
                className={`neural-dock-btn neural-dock-btn--system ${highlightedId === "settings" ? "is-highlighted" : ""}`}
                title="Configurações, tema e diagnóstico"
              >
                <span className="neural-dock-icon">
                  <ModuleNavIcon id="settings" width={14} height={14} />
                </span>
                <span>Configurações</span>
              </Link>
            </div>
          </nav>

          <span className="neural-dock-meta">{metaText}</span>

          <button
            type="button"
            className="neural-history-toggle"
            aria-expanded={showHistory}
            onClick={() => setShowHistory((prev) => !prev)}
          >
            {showHistory ? "Ocultar histórico" : "Mostrar histórico"}
          </button>

          {showHistory && (
            <div className="neural-transcript" aria-live="polite">
              {history.map((entry) => (
                <div key={entry.id} className={`neural-msg neural-msg-${entry.kind}`}>
                  {entry.text}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
