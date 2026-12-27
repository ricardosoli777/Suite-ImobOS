"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2, X } from "lucide-react";
import { useRef } from "react";
import { api } from "@/lib/api";
import { useFlowEditorStore } from "@/stores/flow-editor.store";
import { Button } from "@/components/ui/button";
import { BUILTIN_VARIABLES, VariablePicker } from "@/components/ui/variable-picker";
import { WebhookSettings } from "./webhook-settings";
import { MediaPicker } from "./media-picker";
import { RouterInspector } from "./router-inspector";

type ButtonOption = { label: string; next?: string; url?: string; trackedLinkId?: string; followGate?: boolean; followProfile?: boolean };
type TrackedLink = { id: string; label: string };

const selectClass =
  "rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary";

// Painel de propriedades — abre quando um node é selecionado no canvas.
// Cada tipo de node tem seus próprios campos.
export function NodeInspector() {
  const { nodes, selectedNodeId, updateNodeData, deleteNode, selectNode } = useFlowEditorStore();
  const node = nodes.find((n) => n.id === selectedNodeId);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const { data: trackedLinks } = useQuery({
    queryKey: ["tracked-links"],
    queryFn: () => api.get<TrackedLink[]>("/tracked-links"),
  });

  // Campos capturados por nodes "Capturar resposta" no fluxo inteiro viram
  // variáveis disponíveis também (ex: {{email}} depois de um node que captura
  // "email") — mesma lógica de campo customizado do ManyChat.
  const captureVariables = nodes
    .filter((n) => n.data.type === "capture" && n.data.field)
    .map((n) => ({ key: String(n.data.field), label: String(n.data.field) }));
  const availableVariables = [...BUILTIN_VARIABLES, ...captureVariables];

  if (!node) {
    return (
      <div className="hidden w-72 shrink-0 border-l border-border bg-card p-4 text-sm text-muted-foreground md:block">
        Selecione um node no canvas pra editar.
      </div>
    );
  }

  const type = node.data.type as string;
  const otherNodes = nodes.filter((n) => n.id !== node.id);
  const options = (node.data.options as ButtonOption[] | undefined) ?? [];

  function updateOption(index: number, patch: Partial<ButtonOption>) {
    if (!node) return;
    const next = options.map((o, i) => (i === index ? { ...o, ...patch } : o));
    updateNodeData(node.id, { options: next });
  }

  function addOption() {
    if (!node) return;
    updateNodeData(node.id, { options: [...options, { label: "", next: "" }] });
  }

  function setOptionAction(index: number, action: "next" | "url" | "trackedLink" | "followProfile") {
    // Um botão só tem uma ação: vai pra outro node (postback), abre um link
    // externo direto, ou abre um link rastreado (RF14) — trocar o tipo limpa
    // os campos que não se aplicam mais.
    if (action === "followProfile") updateOption(index, { next: undefined, trackedLinkId: undefined, url: undefined, followGate: undefined, followProfile: true });
    else if (action === "url")
      updateOption(index, { next: undefined, trackedLinkId: undefined, followGate: undefined, followProfile: undefined, url: "" });
    else if (action === "trackedLink")
      updateOption(index, { next: undefined, url: undefined, followGate: undefined, followProfile: undefined, trackedLinkId: "" });
    else updateOption(index, { url: undefined, trackedLinkId: undefined, followProfile: undefined, next: "" });
  }

  function optionActionKind(opt: ButtonOption): "next" | "url" | "trackedLink" | "followProfile" {
    if (opt.followProfile) return "followProfile";
    if (opt.trackedLinkId !== undefined) return "trackedLink";
    if (opt.url !== undefined) return "url";
    return "next";
  }

  function removeOption(index: number) {
    if (!node) return;
    updateNodeData(
      node.id,
      { options: options.filter((_, i) => i !== index) },
    );
  }

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex max-h-[65%] min-w-0 w-full flex-col gap-3 overflow-y-auto border-t border-border bg-card p-3 shadow-[0_-8px_24px_rgba(0,0,0,0.16)] md:static md:max-h-none md:w-72 md:shrink-0 md:border-l md:border-t-0 md:p-4 md:shadow-none">
      <div className="sticky top-[-0.75rem] z-10 -mx-3 -mt-3 flex items-center justify-between border-b border-border bg-card px-3 py-2 md:hidden">
        <span className="text-sm font-semibold">Propriedades do bloco</span>
        <Button size="sm" variant="ghost" onClick={() => selectNode(null)} aria-label="Fechar propriedades"><X size={18} /></Button>
      </div>
      <p className="text-xs font-medium uppercase text-muted-foreground">{type}</p>

      {(type === "message" || type === "buttons") && (
        <label className="flex flex-col gap-1 text-sm">
          Texto
          <textarea
            ref={textRef}
            className="min-h-[80px] rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            value={(node.data.text as string) ?? ""}
            onChange={(e) => updateNodeData(node.id, { text: e.target.value })}
          />
          <VariablePicker
            variables={availableVariables}
            fieldRef={textRef}
            value={(node.data.text as string) ?? ""}
            onChange={(v) => updateNodeData(node.id, { text: v })}
          />
        </label>
      )}

      {type === "capture" && (
        <label className="flex flex-col gap-1 text-sm">
          Pergunta (o que o bot envia antes de esperar a resposta)
          <textarea
            ref={promptRef}
            className="min-h-[80px] rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            value={(node.data.prompt as string) ?? ""}
            onChange={(e) => updateNodeData(node.id, { prompt: e.target.value })}
          />
          <VariablePicker
            variables={availableVariables}
            fieldRef={promptRef}
            value={(node.data.prompt as string) ?? ""}
            onChange={(v) => updateNodeData(node.id, { prompt: v })}
          />
          <span className="mt-1">Salvar resposta no campo</span>
          <span>Formato da resposta</span>
          <select className={selectClass} value={String(node.data.validation ?? "text")} onChange={(e) => updateNodeData(node.id, { validation: e.target.value })}>
            {[["text", "Texto livre"], ["email", "E-mail"], ["phone", "Telefone"], ["number", "Número"], ["currency", "Moeda (R$)"], ["date", "Data"], ["options", "Opções"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {node.data.validation === "options" && <input className={selectClass} placeholder="Opções separadas por vírgula" value={((node.data.choices as string[]) ?? []).join(", ")} onChange={(e) => updateNodeData(node.id, { choices: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />}
          <span>Mensagem para resposta inválida</span>
          <input className={selectClass} value={String(node.data.invalidMessage ?? "")} onChange={(e) => updateNodeData(node.id, { invalidMessage: e.target.value })} placeholder="Confira o formato e tente novamente." />
          <span>Máximo de tentativas</span>
          <input className={selectClass} type="number" min={1} max={20} value={Number(node.data.maxAttempts ?? 3)} onChange={(e) => updateNodeData(node.id, { maxAttempts: Number(e.target.value) })} />
          <span>Após atingir o limite</span>
          <select className={selectClass} value={String(node.data.invalidNext ?? "")} onChange={(e) => updateNodeData(node.id, { invalidNext: e.target.value || undefined })}>
            <option value="">Encerrar com erro registrado</option>
            {otherNodes.map((n) => <option key={n.id} value={n.id}>{String(n.data.label ?? n.id)}</option>)}
          </select>
          <input
            className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            placeholder="ex: email, telefone"
            value={(node.data.field as string) ?? ""}
            onChange={(e) => updateNodeData(node.id, { field: e.target.value })}
          />
        </label>
      )}

      {["buttons", "message", "image", "audio", "video"].includes(type) && (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-center justify-between">
            <span>Botões (CTA) — opcional</span>
            <Button size="sm" variant="ghost" onClick={addOption}>
              <Plus size={14} /> Adicionar
            </Button>
          </div>
          {options.map((opt, i) => (
            <div key={i} className="flex flex-col gap-1 rounded-[var(--radius)] border border-border p-2">
              <div className="flex items-center gap-1">
                <input
                  className="min-w-0 flex-1 rounded-[var(--radius)] border border-border bg-background p-1.5 text-sm outline-none focus:ring-2 focus:ring-primary"
                  placeholder="Texto do botão"
                  value={opt.label}
                  onChange={(e) => updateOption(i, { label: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => removeOption(i)}
                  className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-danger"
                  aria-label="Remover botão"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <select
                className="rounded-[var(--radius)] border border-border bg-background p-1.5 text-xs outline-none focus:ring-2 focus:ring-primary"
                value={optionActionKind(opt)}
                onChange={(e) => setOptionAction(i, e.target.value as "next" | "url" | "trackedLink" | "followProfile")}
              >
                <option value="next">Vai para node do fluxo</option>
                <option value="followProfile">Abre meu perfil para seguir</option>
                <option value="url">Abre link externo (URL)</option>
                <option value="trackedLink">Abre link rastreado (com clique/CTR)</option>
              </select>
              {opt.followProfile ? <p className="text-xs text-muted-foreground">Usa o perfil da conta conectada ao gatilho.</p> : opt.trackedLinkId !== undefined ? (
                <select
                  className="rounded-[var(--radius)] border border-border bg-background p-1.5 text-xs outline-none focus:ring-2 focus:ring-primary"
                  value={opt.trackedLinkId}
                  onChange={(e) => updateOption(i, { trackedLinkId: e.target.value })}
                >
                  <option value="">Escolha um link rastreado...</option>
                  {(trackedLinks ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              ) : opt.url !== undefined ? (
                <input
                  className="rounded-[var(--radius)] border border-border bg-background p-1.5 text-xs outline-none focus:ring-2 focus:ring-primary"
                  placeholder="https://..."
                  value={opt.url}
                  onChange={(e) => updateOption(i, { url: e.target.value })}
                />
              ) : (
                <select
                  className="rounded-[var(--radius)] border border-border bg-background p-1.5 text-xs outline-none focus:ring-2 focus:ring-primary"
                  value={opt.next ?? ""}
                  onChange={(e) => updateOption(i, { next: e.target.value })}
                >
                  <option value="">Vai para... (escolha um node)</option>
                  {otherNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {(n.data.label as string) ?? n.id}
                    </option>
                  ))}
                </select>
              )}
              {opt.trackedLinkId !== undefined && !trackedLinks?.length && (
                <span className="text-xs text-muted-foreground">
                  Nenhum link rastreado criado ainda — crie um em &ldquo;Links rastreados&rdquo; primeiro.
                </span>
              )}
              {opt.next !== undefined && (
                <label className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={opt.followGate ?? false}
                    onChange={(e) => updateOption(i, { followGate: e.target.checked })}
                  />
                  Exigir seguir a conta antes de liberar
                </label>
              )}
            </div>
          ))}
          {options.length === 0 && (
            <p className="text-xs text-muted-foreground">Nenhum botão ainda — clique em &ldquo;Adicionar&rdquo;.</p>
          )}
          <Button size="sm" variant="ghost" onClick={() => updateNodeData(node.id, { options: [{ label: "Quero seguir", followProfile: true }, { label: "Já sigo", next: options.find(option => option.followGate && option.next)?.next || String(node.data.next ?? ""), followGate: true }] })}>Configurar Quero seguir / Já sigo</Button>
          {options.some(option => option.followGate && !option.next) && <p role="alert" className="text-xs text-danger">O botão Já sigo precisa de um destino. Escolha o próximo bloco em “Vai para...” para ele aparecer na DM e liberar o caminho após a confirmação.</p>}
          {options.some((o) => o.followProfile) && <p className="text-xs text-muted-foreground">Quero seguir abre o perfil da conta desta automação. A pessoa segue no Instagram e volta para tocar em Já sigo. Abrir o perfil não libera conteúdo.</p>}
          {options.some((o) => o.url !== undefined || o.trackedLinkId !== undefined) && (
            <p className="text-xs text-muted-foreground">
              Com botão de link (externo ou rastreado), a Meta limita a 3 botões por mensagem (mistura link + node
              é permitida).
            </p>
          )}
        </div>
      )}

      {(type === "image" || type === "audio" || type === "video") && (
        <MediaPicker key={node.id} kind={type} assetId={node.data.assetId as string | undefined} legacy={Boolean(node.data.url)} onChange={(patch) => updateNodeData(node.id, patch)} />
      )}

      {type === "webhook" && (
        <label className="flex flex-col gap-1 text-sm">
          URL
          <span className="text-xs text-muted-foreground">Falhas interrompem o fluxo ou seguem para o caminho de erro configurado.</span>
          <select className={selectClass} value={String(node.data.errorNext ?? "")} onChange={(e) => updateNodeData(node.id, { errorNext: e.target.value || undefined })}>
            <option value="">Erro: interromper e registrar</option>
            {otherNodes.map((n) => <option key={n.id} value={n.id}>Erro: {String(n.data.label ?? n.id)}</option>)}
          </select>
          <input
            className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            value={(node.data.url as string) ?? ""}
            onChange={(e) => updateNodeData(node.id, { url: e.target.value })}
          />
        </label>
      )}
      {type === "webhook" && <WebhookSettings key={node.id} data={node.data} onChange={(patch) => updateNodeData(node.id, patch)} />}

      {type === "tag" && (
        <label className="flex flex-col gap-1 text-sm">
          Tag
          <select className={selectClass} value={String(node.data.operation ?? "add")} onChange={(e) => updateNodeData(node.id, { operation: e.target.value })}>
            <option value="add">Adicionar sem duplicar</option><option value="remove">Remover</option>
          </select>
          <input
            className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            value={(node.data.tag as string) ?? ""}
            onChange={(e) => updateNodeData(node.id, { tag: e.target.value })}
          />
        </label>
      )}

      {type === "delay" && (
        <label className="flex flex-col gap-1 text-sm">
          Esperar
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              className="w-20 rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
              value={(node.data.duration as number) ?? 1}
              onChange={(e) => updateNodeData(node.id, { duration: Number(e.target.value) })}
            />
            <select
              className={`flex-1 ${selectClass}`}
              value={(node.data.unit as string) ?? "minutes"}
              onChange={(e) => updateNodeData(node.id, { unit: e.target.value })}
            >
              <option value="seconds">segundos</option>
              <option value="minutes">minutos</option>
              <option value="hours">horas</option>
            </select>
          </div>
          <span className="text-xs text-muted-foreground">
            O fluxo pausa de verdade nesse tempo (agendado via fila) antes de seguir pro próximo node.
          </span>
        </label>
      )}

      {type === "router" && <RouterInspector nodeId={node.id} />}
      {type === "condition" && (
        <div className="flex flex-col gap-3 text-sm">
          <label className="flex flex-col gap-1">
            Campo do contato a checar
            <input
              className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
              placeholder="ex: email (campo salvo num node Capturar)"
              value={(node.data.field as string) ?? ""}
              onChange={(e) => updateNodeData(node.id, { field: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            Operador
            <select className={selectClass} value={String(node.data.operator ?? "equals")} onChange={(e) => updateNodeData(node.id, { operator: e.target.value })}>
              {[["equals", "É igual a"], ["not_equals", "É diferente de"], ["contains", "Contém"], ["gt", "Maior que"], ["lt", "Menor que"], ["gte", "Maior ou igual"], ["lte", "Menor ou igual"], ["empty", "Campo vazio"], ["has_tag", "Possui tag"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            Valor de comparação
            <input
              className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
              placeholder="valor de comparação"
              value={(node.data.equals as string) ?? ""}
              onChange={(e) => updateNodeData(node.id, { equals: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            Se verdadeiro, vai para
            <select
              className={selectClass}
              value={(node.data.thenNext as string) ?? ""}
              onChange={(e) => updateNodeData(node.id, { thenNext: e.target.value })}
            >
              <option value="">Escolha um node...</option>
              {otherNodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {(n.data.label as string) ?? n.id}
                </option>
              ))}
            </select>
          </label>
          <label>Combinar condições<select className={selectClass} value={String(node.data.combinator ?? "and")} onChange={(e) => updateNodeData(node.id, { combinator: e.target.value })}><option value="and">Todas (E)</option><option value="or">Qualquer uma (OU)</option></select></label>
          {((node.data.rules as { field: string; operator: string; value: string }[]) ?? []).map((rule, index, rules) => <div className="flex flex-col gap-1 rounded border p-2" key={index}>
            <input className={selectClass} aria-label={`Campo da condição ${index + 1}`} placeholder="Campo" value={rule.field} onChange={(e) => updateNodeData(node.id, { rules: rules.map((item, i) => i === index ? { ...item, field: e.target.value } : item) })} />
            <select className={selectClass} value={rule.operator} onChange={(e) => updateNodeData(node.id, { rules: rules.map((item, i) => i === index ? { ...item, operator: e.target.value } : item) })}>{[["equals", "Igual"], ["contains", "Contém"], ["gt", "Maior"], ["lt", "Menor"], ["empty", "Vazio"], ["has_tag", "Possui tag"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <input className={selectClass} aria-label={`Valor da condição ${index + 1}`} placeholder="Valor" value={rule.value} onChange={(e) => updateNodeData(node.id, { rules: rules.map((item, i) => i === index ? { ...item, value: e.target.value } : item) })} />
            <button onClick={() => updateNodeData(node.id, { rules: rules.filter((_, i) => i !== index) })}>Remover condição</button>
          </div>)}
          <button onClick={() => updateNodeData(node.id, { rules: [...((node.data.rules as object[])?.length ? node.data.rules as object[] : [{ field: node.data.field ?? "", operator: node.data.operator ?? "equals", value: node.data.equals ?? "" }]), { field: "", operator: "equals", value: "" }] })}>Combinar outra condição</button>
          {!!(node.data.rules as unknown[])?.length && <p className="text-xs text-muted-foreground">A lista de condições acima substitui a comparação simples.</p>}
          <label className="flex flex-col gap-1">
            Se falso, vai para
            <select
              className={selectClass}
              value={(node.data.elseNext as string) ?? ""}
              onChange={(e) => updateNodeData(node.id, { elseNext: e.target.value })}
            >
              <option value="">Escolha um node...</option>
              {otherNodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {(n.data.label as string) ?? n.id}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <hr className="mt-auto border-border" />
      {type === "end" && <label className="text-sm"><input type="checkbox" checked={node.data.handoff === true} onChange={(e) => updateNodeData(node.id, { handoff: e.target.checked })} /> Transferir para atendimento humano ao finalizar</label>}
      <button
        type="button"
        onClick={() => {
          deleteNode(node.id);
          selectNode(null);
        }}
        className="flex items-center justify-center gap-2 rounded-[var(--radius)] border border-danger/30 py-2 text-sm text-danger hover:bg-danger/10"
      >
        <Trash2 size={14} /> Excluir este node
      </button>
    </div>
  );
}
