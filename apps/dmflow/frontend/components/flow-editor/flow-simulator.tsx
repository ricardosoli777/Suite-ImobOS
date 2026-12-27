"use client";
import { useState } from "react";
import type { FlowDefinition } from "@/lib/flow-definition";
import { simulateFlow } from "@/lib/flow-simulator";
import { Button } from "@/components/ui/button";
export function FlowSimulator({ definition }: { definition: FlowDefinition }) {
  const [open, setOpen] = useState(false);
  const [replies, setReplies] = useState("");
  const [comment, setComment] = useState(true);
  const [follows, setFollows] = useState(true);
  const [webhookSuccess, setWebhookSuccess] = useState(true);
  const [log, setLog] = useState<string[]>([]);
  return <div><Button size="sm" onClick={() => setOpen(!open)}>Simular</Button>{open && <section className="fixed inset-x-3 top-20 z-50 flex max-h-[70dvh] flex-col gap-3 overflow-y-auto sm:absolute sm:inset-x-auto sm:right-4 sm:w-96 sm:max-w-[95vw] rounded border border-border bg-card p-4 shadow-lg">
    <p className="font-medium">Simulador local — sem mensagens reais</p>
    <p className="text-xs text-muted-foreground">Use uma resposta por linha. Para clicar, informe o nome exato do botão. A simulação não comprova entrega nem autorização do provedor.</p>
    <textarea aria-label="Respostas simuladas" className="min-h-24 rounded border bg-background p-2" value={replies} onChange={(e) => setReplies(e.target.value)} placeholder={'SIM\nJá segui'} />
    <label><input type="checkbox" checked={comment} onChange={(e) => setComment(e.target.checked)} /> Iniciar por comentário</label>
    <label><input type="checkbox" checked={follows} onChange={(e) => setFollows(e.target.checked)} /> Pessoa segue a conta</label>
    <label><input type="checkbox" checked={webhookSuccess} onChange={(e) => setWebhookSuccess(e.target.checked)} /> Webhook retorna sucesso</label>
    <Button size="sm" onClick={() => setLog(simulateFlow(definition, replies ? replies.split("\n") : [], { comment, follows, webhookSuccess }).log)}>Executar simulação</Button>
    <ol className="max-h-64 overflow-auto text-xs">{log.map((line, index) => <li className="py-1" key={index}>{line}</li>)}</ol>
  </section>}</div>;
}
