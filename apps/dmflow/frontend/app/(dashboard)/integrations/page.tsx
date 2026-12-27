"use client";

import { Plug } from "lucide-react";
import { IntegrationKeys } from "@/components/integration-keys";

export default function IntegrationsPage() {
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
  return <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-6">
    <header><h1 className="flex items-center gap-2 text-2xl font-bold"><Plug className="shrink-0" />Integrações</h1><p className="mt-2 text-sm text-muted-foreground">Gerencie o acesso de publicadores e outras ferramentas ao DMFlow neste workspace.</p></header>
    <section aria-label="Como funcionam as integrações" className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 rounded-lg border border-border bg-card p-4"><h2 className="font-semibold">Para que serve a API?</h2><p className="text-sm">A API permite que outra ferramenta converse com o DMFlow. Um publicador pode consultar suas instâncias do Instagram, validar um fluxo, cadastrar uma automação e consultar o resultado do cadastro.</p><p className="text-sm text-muted-foreground">Exemplo: depois de publicar um post, a ferramenta envia o ID da publicação, a palavra “DM” e o fluxo com seu link de compra. O DMFlow cadastra o gatilho para esse post. A chave gerada abaixo autoriza esse acesso.</p></div>
      <div className="space-y-2 rounded-lg border border-border bg-card p-4"><h2 className="font-semibold">Para que serve o webhook?</h2><p className="text-sm">O webhook recebe avisos de acontecimentos no Instagram. Quando alguém comenta ou envia uma mensagem, o Zernio avisa o DMFlow, que verifica os gatilhos configurados e inicia ou continua o fluxo correspondente.</p><p className="text-sm text-muted-foreground">Ele é configurado automaticamente ao conectar a instância pelo Zernio. Você não precisa gerar uma chave nesta tela para esse webhook funcionar.</p></div>
    </section>
    <div className="space-y-2 rounded-lg border border-border p-4"><h2 className="font-semibold">Como as duas partes trabalham juntas</h2><p className="text-sm">A ferramenta cadastra a automação pela API → alguém comenta “DM” no post → o Zernio envia o evento pelo webhook → o DMFlow executa o fluxo configurado.</p><p className="text-sm text-muted-foreground">Gerar uma chave libera o acesso da ferramenta. Para responder aos comentários, a instância precisa estar conectada e o gatilho daquele post precisa estar ativo.</p></div>
    <IntegrationKeys base={base} />
    <p className="text-sm text-muted-foreground">Para configurar chamadas e entender os webhooks, consulte a <a href="/documentation#autenticacao" className="text-primary underline">Documentação da integração</a>.</p>
  </div>;
}
