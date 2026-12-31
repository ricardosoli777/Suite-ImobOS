import {
  getWhatsappBriefingConfig,
  getWhatsappBriefingPhone,
  markWhatsappBriefingSent,
} from "@/lib/core-vault";
import { sendOwnerWhatsappNotification } from "@/lib/mobo-actions";
import { collectExecutiveBriefing, formatBriefingForWhatsApp } from "@/lib/operational-probe";

let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let runningSend = false;

function currentBrtParts(now = new Date()): { dateBrt: string; hhmm: string } {
  const dateBrt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const hhmm = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  return { dateBrt, hhmm };
}

export async function sendMorningWhatsappBriefingNow(options?: {
  turno?: string;
  force?: boolean;
}): Promise<{ ok: boolean; error?: string; maskedPhone?: string; preview?: string }> {
  const cfg = getWhatsappBriefingConfig();
  const phone = getWhatsappBriefingPhone();
  if (!phone) {
    return {
      ok: false,
      error: "Configure primeiro seu número de WhatsApp em Configurações → Resumo matinal no WhatsApp.",
    };
  }
  const { dateBrt } = currentBrtParts();
  if (!options?.force && cfg.lastSentDateBrt === dateBrt) {
    return { ok: true, maskedPhone: cfg.maskedPhone };
  }
  const briefing = await collectExecutiveBriefing({
    hours: 24,
    datePreset: "last_7d",
    sync: true,
    turno: options?.turno ?? "todos",
  });
  const text = formatBriefingForWhatsApp(briefing);
  const sent = await sendOwnerWhatsappNotification({
    phone,
    text,
    ...(cfg.instanceId ? { instance_id: cfg.instanceId } : {}),
  });
  if (!sent.ok) {
    markWhatsappBriefingSent(cfg.lastSentDateBrt ?? "", `erro: ${sent.error ?? "falha"}`);
    return { ok: false, error: sent.error ?? "Falha ao enviar WhatsApp.", maskedPhone: cfg.maskedPhone };
  }
  markWhatsappBriefingSent(dateBrt, "enviado");
  return { ok: true, maskedPhone: cfg.maskedPhone, preview: text.slice(0, 260) };
}

async function tickScheduler(): Promise<void> {
  if (runningSend) return;
  const cfg = getWhatsappBriefingConfig();
  if (!cfg.enabled || !cfg.hasPhone) return;
  const { dateBrt, hhmm } = currentBrtParts();
  if (hhmm !== cfg.timeBrt || cfg.lastSentDateBrt === dateBrt) return;
  runningSend = true;
  try {
    await sendMorningWhatsappBriefingNow({ turno: "manha", force: false });
  } catch {
    /* não interrompe o servidor Next.js */
  } finally {
    runningSend = false;
  }
}

export function startWhatsappBriefingScheduler(): void {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    void tickScheduler();
  }, 60_000);
  if (typeof schedulerTimer.unref === "function") {
    schedulerTimer.unref();
  }
}
