import { createHash } from "node:crypto";
import { connection } from "./queue";

export const AUTH_THROTTLE_SCRIPT = `
local ipCount = redis.call('INCR', KEYS[1])
if ipCount == 1 then redis.call('EXPIRE', KEYS[1], 900) end
if ipCount > 150 then return 1 end
local emailCount = redis.call('INCR', KEYS[2])
if emailCount == 1 then redis.call('EXPIRE', KEYS[2], 900) end
if emailCount > 5 then return 1 end
if not redis.call('SET', KEYS[3], '1', 'EX', 60, 'NX') then return 1 end
return 0`;
export async function limitAuthRequest(ip: string, email: string): Promise<void> {
  const digest = (value: string) => createHash('sha256').update(value).digest('hex');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const denied = await Promise.race([
      connection.eval(AUTH_THROTTLE_SCRIPT, 3, `auth-limit:ip:${digest(ip)}`, `auth-limit:email:${digest(email.toLowerCase())}`, `auth-limit:cooldown:${digest(email.toLowerCase())}`),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 2000); }),
    ]);
    if (Number(denied)) throw Object.assign(new Error('Aguarde um minuto antes de pedir outro link. Limite de cinco solicitações por e-mail a cada 15 minutos.'), { statusCode: 429 });
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode === 429) throw error;
    throw Object.assign(new Error('Não foi possível verificar o limite de envio. Tente novamente em instantes.'), { statusCode: 503 });
  } finally { if (timer) clearTimeout(timer); }
}
