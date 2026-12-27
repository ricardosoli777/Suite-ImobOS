"use client";
import { routerIssues, routerOperators, type RouterRoute, type RouterRule } from "@dmflow/flow-core";
import { useFlowEditorStore } from "@/stores/flow-editor.store";
import { Button } from "@/components/ui/button";

const names: Record<string, string> = { equals: "Igual", not_equals: "Diferente", contains: "Contém", not_contains: "Não contém", gt: "Maior", lt: "Menor", gte: "Maior ou igual", lte: "Menor ou igual", empty: "Vazio", not_empty: "Preenchido", has_tag: "Possui tag", not_has_tag: "Não possui tag" };
const input = "w-full rounded border border-border bg-background p-2 text-xs";
const newRule = (): RouterRule => ({ field: "", dataType: "text", operator: "equals", value: "", caseSensitive: false });
export function RouterInspector({ nodeId }: { nodeId: string }) {
  const { nodes, updateNodeData } = useFlowEditorStore();
  const node = nodes.find(node => node.id === nodeId)!;
  const routes: RouterRoute[] = node.data.routes ?? [];
  const update = (id: string, patch: Partial<RouterRoute>) => updateNodeData(nodeId, { routes: routes.map(route => route.id === id ? { ...route, ...patch } : route) });
  const move = (index: number, offset: number) => { const next = [...routes]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; updateNodeData(nodeId, { routes: next }); };
  const destination = (value: string, onChange: (value: string) => void, label: string) => <label className="flex flex-col gap-1 text-xs">{label}<select className={input} value={value} onChange={e => onChange(e.target.value)}><option value="">Conecte um bloco</option>{nodes.filter(n => n.id !== nodeId).map(n => <option key={n.id} value={n.id}>{n.data.label || n.id}</option>)}</select></label>;
  return <div className="flex flex-col gap-4">
    <p className="text-xs text-muted-foreground">A ordem importa: só a primeira rota correspondente será executada. Se nenhuma corresponder, segue pelo padrão.</p>
    <datalist id={`router-fields-${nodeId}`}>{nodes.filter(n => n.data.type === "capture" && n.data.field).map(n => <option key={n.id} value={n.data.field} />)}</datalist>
    {routes.map((route, index) => <section key={route.id} className="flex flex-col gap-2 rounded border border-border p-2">
      <label className="text-xs">Nome da rota<input className={input} value={route.name} onChange={e => update(route.id, { name: e.target.value })} /></label>
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Subir ${route.name}`}>↑</Button>
        <Button size="sm" variant="ghost" disabled={index === routes.length - 1} onClick={() => move(index, 1)} aria-label={`Descer ${route.name}`}>↓</Button>
        <Button size="sm" variant="ghost" onClick={() => updateNodeData(nodeId, { routes: routes.filter(r => r.id !== route.id) })}>Remover rota</Button>
      </div>
      <label className="text-xs">Combinar condições<select className={input} value={route.mode} onChange={e => update(route.id, { mode: e.target.value as "and" | "or" })}><option value="and">Todas (E)</option><option value="or">Pelo menos uma (OU)</option></select></label>
      {route.conditions.map((rule, i) => {
        const change = (patch: Partial<RouterRule>) => update(route.id, { conditions: route.conditions.map((r, j) => j === i ? { ...r, ...patch } : r) });
        return <div key={i} className="flex flex-col gap-2 border-t border-border pt-2">
          <label className="text-xs">Tipo<select className={input} value={rule.dataType} onChange={e => { const dataType = e.target.value as RouterRule["dataType"]; change({ dataType, operator: routerOperators[dataType][0], value: dataType === "number" ? 0 : "" }); }}><option value="text">Texto</option><option value="number">Número</option><option value="field">Campo</option><option value="tag">Tag</option></select></label>
          {rule.dataType !== "tag" && <label className="text-xs">Campo<input className={input} list={`router-fields-${nodeId}`} value={rule.field ?? ""} onChange={e => change({ field: e.target.value })} /></label>}
          <label className="text-xs">Operador<select className={input} value={rule.operator} onChange={e => change({ operator: e.target.value })}>{routerOperators[rule.dataType].map(op => <option key={op} value={op}>{names[op]}</option>)}</select></label>
          {rule.dataType !== "field" && <label className="text-xs">{rule.dataType === "tag" ? "Tag" : "Valor"}<input className={input} value={String(rule.value ?? "")} onChange={e => change({ value: e.target.value })} /></label>}
          {rule.dataType === "text" && <label className="text-xs"><input type="checkbox" checked={rule.caseSensitive ?? false} onChange={e => change({ caseSensitive: e.target.checked })} /> Diferenciar maiúsculas</label>}
          <Button size="sm" variant="ghost" onClick={() => update(route.id, { conditions: route.conditions.filter((_, j) => j !== i) })}>Remover condição</Button>
        </div>;
      })}
      <Button size="sm" variant="secondary" disabled={route.conditions.length >= 20} onClick={() => update(route.id, { conditions: [...route.conditions, newRule()] })}>Adicionar condição</Button>
      {destination(route.next ?? "", next => update(route.id, { next: next || undefined }), "Destino da rota")}
    </section>)}
    <Button size="sm" disabled={routes.length >= 20} onClick={() => updateNodeData(nodeId, { routes: [...routes, { id: crypto.randomUUID(), name: `Rota ${routes.length + 1}`, mode: "and", conditions: [newRule()] }] })}>Adicionar rota</Button>
    {destination(node.data.defaultNext ?? "", next => updateNodeData(nodeId, { defaultNext: next || undefined }), "Destino padrão (obrigatório)")}
    {!!routerIssues(node.data).length && <ul role="alert" className="text-xs text-danger">{routerIssues(node.data).map((issue, i) => <li key={i}>{issue}</li>)}</ul>}
  </div>;
}
