import { z } from "zod";

const schema = z.object({
  TRUSTED_PROXY_CIDRS: z.string().default(""),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string().default("redis://redis:6379"),
  JWT_SECRET: z.string().min(16),
  META_CREDENTIALS_ENCRYPTION_KEY: z.string().min(1),
  // RF14 — base pública do backend, usada pra montar a URL de redirect dos
  // links rastreados (`{PUBLIC_API_URL}/r/{code}`). Em produção é a mesma
  // URL do webhook (ex: https://hooks.example.com).
  PUBLIC_API_URL: z.string().default("http://localhost:4000"),
  // RNF10 — base pública do dashboard, usada pra montar o link de login por
  // e-mail (`{PUBLIC_APP_URL}/login/verify?token=...`).
  PUBLIC_APP_URL: z.string().default("http://localhost:3000"),
  ZERNIO_API_KEY: z.string().default(""),
  // Envio de e-mail do magic-link — duas opções, nessa ordem de prioridade
  // (ver backend/src/lib/email.ts e README.md "Login por e-mail"):
  // 1. Resend (RESEND_API_KEY) — recomendado, precisa de domínio verificado.
  // 2. Gmail com senha de app (GMAIL_USER/GMAIL_APP_PASSWORD) — sem domínio,
  //    mas limite baixo de envio (~500/dia) e mais chance de cair em spam.
  // Sem nenhuma das duas, o link só é impresso no console (dev/local) —
  // mesmo padrão de fallback já usado pra Graph API sem token (ver
  // worker/src/services/instagram.ts).
  RESEND_API_KEY: z.string().default(""),
  GMAIL_USER: z.string().default(""),
  GMAIL_APP_PASSWORD: z.string().default(""),
  // Preserve the legacy Nodemailer Gmail preset when an existing .env omits it.
  GMAIL_SMTP_PORT: z.coerce.number().refine(value => value === 465 || value === 587, "Use 465 ou 587 para Gmail").default(465),
  EMAIL_FROM: z.string().default("DMFlow <login@dmflow.example.com>"),
});

const configured = schema.parse(process.env);

export const env = {
  ...configured,
  ZERNIO_API_KEY: configured.ZERNIO_API_KEY,
};
