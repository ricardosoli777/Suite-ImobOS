import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request } from "node:https";

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && [0, 168].includes(b)) || (a === 198 && [18, 19, 51].includes(b)) || (a === 203 && b === 0));
  }
  // Global unicast only; mapped IPv4 and local/reserved ranges are rejected.
  return isIP(address) === 6 && /^[23]/i.test(address) && !address.toLowerCase().startsWith("2001:db8:");
}

export async function postWebhook(urlText: string, data: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  const url = new URL(urlText);
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) throw new Error("Webhook exige HTTPS público na porta 443 e sem credenciais na URL");
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(hostname) ? [{ address: hostname, family: isIP(hostname) }] : await lookup(hostname, { all: true });
  if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address))) throw new Error("Destino de webhook não permitido");
  const target = addresses[0];
  // DNS é resolvido uma única vez e o IP validado fica fixo nesta conexão.
  return new Promise((resolve, reject) => {
    const req = request(url, { method: "POST", family: target.family, headers: { "Content-Type": "application/json", ...headers }, lookup: (_hostname: string, options: any, callback: any) => options?.all ? callback(null, [target]) : callback(null, target.address, target.family) }, (res) => {
      const chunks: Buffer[] = []; let length = 0;
      res.on("data", (chunk: Buffer) => { length += chunk.length; if (length > 65_536) req.destroy(new Error("Resposta de webhook excedeu o limite")); else chunks.push(chunk); });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
      res.on("error", reject);
    });
    const deadline = setTimeout(() => req.destroy(new Error("Webhook excedeu 10 segundos")), 10_000);
    req.on("close", () => clearTimeout(deadline));
    req.on("error", reject);
    req.end(JSON.stringify(data));
  });
}
