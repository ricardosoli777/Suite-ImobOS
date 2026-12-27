"""Gera o backlog em ordem topológica sem renumerar os IDs históricos."""
from pathlib import Path
import json

root=Path(__file__).resolve().parent.parent
tasks=json.loads((root/'_evidence/backlog.json').read_text('utf-8'))
by={t['id']:t for t in tasks}
restantes=set(by);ordenados=[];feitos=set()
prioridade={'M':0,'O':1,'F':2}
while restantes:
    prontos=[by[k] for k in restantes if set(by[k]['dependencies'])<=feitos]
    if not prontos:raise ValueError('Ciclo ou dependência ausente no backlog')
    t=min(prontos,key=lambda x:(prioridade[x['classification']],x['id']))
    ordenados.append(t);feitos.add(t['id']);restantes.remove(t['id'])
classe={'M':'Obrigatória','O':'Opcional','F':'Futura'}
counts={c:sum(t['classification']==c for t in tasks) for c in classe}
texto=['# Backlog executivo de implementação','',f'Versão MP-1.1-pt-BR. Todas as {len(tasks)} tarefas aguardam autorização específica: {counts["M"]} obrigatórias, {counts["O"]} opcionais e {counts["F"]} futura. Prioridades P0/P1/P2 e complexidades S/M/L/XL preservam sua classificação técnica. Nenhuma tarefa de implementação foi executada.','', 'MP-085–090 incorporam decisões posteriores de Rica sobre Gemini/catálogos/Gmail/Resend. Os IDs anteriores foram preservados. A coluna Ordem segue dependências topológicas; a numeração do ID não é ordem automática nem autorização de execução. Nenhuma tarefa obrigatória depende de opcional/futura.','', 'Aprovação do plano não autoriza implantação/publicação. Idioma principal: pt-BR. Identificadores e contratos de máquina mantidos.','', '| Ordem | ID | Aplicativo | Classe | Prioridade | Complexidade | Descrição | Dependências |','|---|---|---|---|---|---|---|---|']
for i,t in enumerate(ordenados,1):texto.append(f'| {i} | {t["id"]} | {t["application"]} | {classe[t["classification"]]} | {t["priority"]} | {t["complexity"]} | {t["description"]} | {", ".join(t["dependencies"]) or "Nenhuma"} |')
texto+=['','## Contratos individuais','']
for t in ordenados:
    texto += [f'### {t["id"]} — {t["description"]}','',f'- Aplicativo: {t["application"]}.',f'- Classificação: {classe[t["classification"]]}. Prioridade: {t["priority"]}. Complexidade: {t["complexity"]}.',f'- Dependências: {", ".join(t["dependencies"]) or "Nenhuma"}.','- Estado: PLANEJADA — AGUARDA AUTORIZAÇÃO ESPECÍFICA.',f'- Riscos: {t["risks"]}.',f'- Critérios de aceite: {t["acceptance"]}.',f'- Testes: {t["tests"]}.',f'- Reversão: {t["rollback"]}.','','Arquivos envolvidos:','']
    for f in t['files']:texto.append(f'- {"EXISTENTE" if f["state"]=="existing" else "PREVISTO"}: `{f["path"]}`.')
    texto.append('')
texto+=['## Catálogos e revisão','','[Backlog estruturado](_evidence/backlog.json) · [Ferramentas selecionadas](_evidence/tool-selection.json) · [Revisão visual](review.html). A versão anterior está preservada em before-tool-selection.json.']
(root/'08-execution-backlog.md').write_text('\n'.join(texto)+'\n',encoding='utf-8')
(root/'_evidence/execution-order.json').write_text(json.dumps({'version':'MP-1.1-pt-BR','order':[t['id'] for t in ordenados],'classification':counts},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'Backlog gerado: {len(tasks)} tarefas em ordem topológica.')
