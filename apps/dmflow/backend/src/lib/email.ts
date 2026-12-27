import nodemailer from "nodemailer";
import { env } from "../env";

let gmailTransport: ReturnType<typeof nodemailer.createTransport> | null = null;

function getGmailTransport() {
  if (!gmailTransport) {
    gmailTransport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: env.GMAIL_SMTP_PORT,
      secure: env.GMAIL_SMTP_PORT === 465,
      requireTLS: true,
      auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD.replace(/\s/g, "") },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }
  return gmailTransport;
}

/**
 * Resend tem prioridade sobre Gmail. Sem provedor configurado, falha
 * explicitamente e nunca imprime links de autenticação nos logs.
 */
export async function sendTransactionalEmail(to: string, subject: string, html: string): Promise<void> {
  if (env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html }),
    });

    if (!res.ok) {
      throw new Error(`Falha ao enviar e-mail via Resend (${res.status})`);
    }
    return;
  }

  if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) {
    await getGmailTransport().sendMail({
      from: env.EMAIL_FROM || env.GMAIL_USER,
      to,
      subject,
      html,
    });
    return;
  }

  throw new Error("Configure Resend ou Gmail antes de enviar links de autenticação");
}

export function magicLinkEmailHtml(verifyUrl: string, purpose: "login" | "cadastro" = "login"): string {
  const action = purpose === "cadastro" ? "confirmar seu cadastro no" : "entrar no";
  return `<p>Clique no link abaixo pra ${action} DMFlow:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>Expira em 15 minutos. Se você não pediu esse link, pode ignorar este e-mail.</p>`;
}
