import nodemailer from "nodemailer";
import { env } from "../env";

let gmailTransport: ReturnType<typeof nodemailer.createTransport> | null = null;

function getGmailTransport(user: string, pass: string) {
  if (!gmailTransport) {
    gmailTransport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: env.GMAIL_SMTP_PORT,
      secure: env.GMAIL_SMTP_PORT === 465,
      requireTLS: true,
      auth: { user, pass },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }
  return gmailTransport;
}

/**
 * Transporte único de e-mail via Gmail SMTP com senha de aplicativo.
 * Sem configuração válida, falha explicitamente e nunca imprime links ou
 * senhas nos logs.
 */
export async function sendTransactionalEmail(to: string, subject: string, html: string): Promise<void> {
  const user = env.GMAIL_USER.trim();
  const pass = env.GMAIL_APP_PASSWORD.replace(/\s+/g, "");

  if (!user || !pass) {
    throw new Error("Configure GMAIL_USER e GMAIL_APP_PASSWORD (senha de aplicativo do Gmail) antes de enviar links de autenticação.");
  }

  if (!user.includes("@") || pass.length < 8) {
    throw new Error("Configuração de Gmail SMTP inválida: informe um e-mail Gmail válido e uma senha de aplicativo.");
  }

  await getGmailTransport(user, pass).sendMail({
    from: env.EMAIL_FROM || user,
    to,
    subject,
    html,
  });
}

export function magicLinkEmailHtml(verifyUrl: string, purpose: "login" | "cadastro" = "login"): string {
  const action = purpose === "cadastro" ? "confirmar seu cadastro no" : "entrar no";
  return `<p>Clique no link abaixo pra ${action} DMFlow:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>Expira em 15 minutos. Se você não pediu esse link, pode ignorar este e-mail.</p>`;
}
