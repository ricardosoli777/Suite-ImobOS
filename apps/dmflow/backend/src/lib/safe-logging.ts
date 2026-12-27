import type { FastifyRequest } from 'fastify';
export function safeRequestLog(req: FastifyRequest) {
  return { id: req.id, method: req.method, url: req.url.split('?')[0], hostname: req.hostname, remoteAddress: req.ip };
}
