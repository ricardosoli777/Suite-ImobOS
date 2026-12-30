import type { FastifyCorsOptions } from "@fastify/cors";

// O painel e a API usam origens diferentes. Autorize todos os métodos usados pelo painel.
export const corsOptions: FastifyCorsOptions = {
  origin: true,
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
};
