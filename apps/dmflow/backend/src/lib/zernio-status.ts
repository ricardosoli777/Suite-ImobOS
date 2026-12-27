import type { ZernioConnection } from "@dmflow/db";
import { decryptCredential } from "@dmflow/db";
import { env } from "../env";
import { checkZernioConnection, workspaceApiKey, zernio } from "../routes/zernio";

// GET /v1/webhooks/settings: contrato oficial em docs.zernio.com/webhooks.
type RemoteWebhook = {
  _id: string;
  url?: string;
  secret?: string;
  isActive?: boolean;
  events?: string[];
  accountIds?: string[];
  profileIds?: string[];
  disabledResourceGroups?: string[];
};

export async function checkZernioAccountStatus(connection: ZernioConnection) {
  const slot = connection.keySlot === "secondary" ? "secondary" : "primary";
  const provider = await checkZernioConnection(connection.workspaceId, connection.accountId, slot);
  const base = { providerHealthy: provider.connected, webhookHealthy: false, username: provider.username ?? connection.username };
  if (!provider.connected) return { ...base, connected: false, error: provider.error };
  if (!connection.webhookId || !connection.webhookSecret) {
    return { ...base, connected: false, error: "Webhook Zernio não ativado" };
  }
  try {
    const apiKey = await workspaceApiKey(connection.workspaceId, slot);
    const result = await zernio<{ webhooks?: RemoteWebhook[] }>(apiKey, "/webhooks/settings");
    const webhook = result.webhooks?.find((item) => item._id === connection.webhookId);
    const expectedUrl = `${env.PUBLIC_API_URL.replace(/\/$/, "")}/webhooks/zernio/${connection.id}`;
    let error: string | undefined;
    if (!webhook) error = "Webhook não encontrado no Zernio";
    else if (webhook.isActive !== true) error = "Webhook desativado no Zernio";
    else if (webhook.url !== expectedUrl) error = "Webhook Zernio aponta para outro endereço";
    else if (!["message.received", "comment.received"].every((event) => webhook.events?.includes(event))) error = "Webhook Zernio sem assinatura de DMs e comentários";
    else if (webhook.accountIds?.length && !webhook.accountIds.includes(connection.accountId)) error = "Webhook Zernio não inclui esta conta";
    else if (webhook.profileIds?.length && !webhook.profileIds.includes(connection.profileId)) error = "Webhook Zernio não inclui este perfil";
    else if (webhook.disabledResourceGroups?.some((group) => ["messages", "engagement"].includes(group))) error = "Webhook Zernio com mensagens ou comentários bloqueados";
    else if (webhook.secret && webhook.secret !== decryptCredential(connection.webhookSecret)) error = "Assinatura do webhook Zernio difere da configuração local";
    return { ...base, connected: !error, webhookHealthy: !error, ...(error ? { error } : {}) };
  } catch {
    return { ...base, connected: false, error: "Não foi possível validar o webhook no Zernio" };
  }
}
