"""Localiza a página e o gerador documental; não altera a interface dos aplicativos."""
from pathlib import Path
import json

root=Path(__file__).resolve().parent.parent
p=root/'_evidence/render_review.py'
s=p.read_text('utf-8-sig')
pares={
 'Master plan':'Plano mestre','Scope by application':'Escopo por aplicativo','Architecture':'Arquitetura','Infrastructure':'Infraestrutura','Design system':'Design System','Authentication & SSO':'Autenticação e SSO','API integrations':'Integrações de APIs','Installer specification':'Especificação do instalador','Execution backlog':'Backlog executivo','Testing & rollback':'Testes e reversão','Release checklist':'Checklist de liberação',
 'CHAPTER {i:02}':'CAPÍTULO {i:02}','Markdown source ↗':'Documento Markdown ↗','Dependencies:':'Dependências:','"None"':'"Nenhuma"','Files and ownership':'Arquivos e responsabilidade',
 '<html lang="en">':'<html lang="pt-BR">','Implementation master plan':'Plano mestre de implementação','Skip to content':'Ir para o conteúdo','Implementation / MP-1.0':'Implementação / MP-1.0-pt-BR','Review chapters':'Capítulos do plano','Overview':'Visão geral','Dashboard proposal':'Proposta do dashboard','84 task contracts':'84 contratos de tarefas','Owner review':'Revisão de Rica','No implementation authorized.':'Implementação não autorizada.','Complete suite':'Suíte completa','Switch color theme':'Alternar tema de cores','Light theme':'Tema claro','Dark theme':'Tema escuro',
 'One suite.<br>A complete implementation plan.':'Uma suíte.<br>Um plano completo de implementação.',
 'Existing applications, one modular monorepo and one VPS. A reviewable path from audited source to a tested installation, with independent applications and preserved business logic.':'Aplicativos existentes, um monorepo modular e uma VPS. Um caminho verificável da fonte auditada à instalação homologada, preservando a independência e as regras de negócio.',
 'Numbered task contracts':'Tarefas numeradas','Mandatory tasks':'Tarefas obrigatórias','Optional + future':'Opcionais + futura','Planning chapters':'Capítulos do planejamento','Approval pending.':'Aprovação pendente.',
 'This is a planning document and an interactive visual proposal. No applications, migrations, dependencies, DNS records or deployments were changed. Plan approval does not authorize executing all tasks.':'Este documento e sua proposta visual são de planejamento. Nenhum aplicativo, migração, dependência, DNS ou implantação foi alterado. Aprovar o plano não autoriza executar todas as tarefas.',
 'DESIGN REVIEW / EXISTING TOKENS v0.2':'REVISÃO VISUAL / TOKENS EXISTENTES v0.2','Screen & component mapping ↓':'Mapeamento de telas e componentes ↓','The dashboard before implementation.':'O dashboard antes da implementação.',
 'A proposed shared shell using the official design-system foundation. The five categories keep their official Portuguese labels and order. Select a category to review its module context.':'Proposta de navegação compartilhada usando a fundação oficial do Design System. As cinco categorias mantêm a ordem definida. Selecione uma delas para revisar o contexto do módulo.',
 'VISUAL PROPOSAL':'PROPOSTA VISUAL','Suite navigation':'Navegação da suíte','YOUR WORKSPACE /':'SEU ESPAÇO DE TRABALHO /',
 'Create with Studio':'Crie com o Studio','Reuse the editor, media tools and creative engines in an authenticated VPS workspace.':'Reutilize o editor, as ferramentas de mídia e os motores criativos em um espaço autenticado na VPS.',
 '>Activity<':'>Atividade<','>Connection<':'>Conexão<','>Access<':'>Acesso<','Unavailable · no connected service':'Indisponível · nenhum serviço conectado','>Unverified<':'>Não verificada<','Configured after installation':'Configuração após a instalação','>Pending<':'>Pendente<','SSO and application roles':'SSO e permissões do aplicativo','Independent app · proposed module entry':'Aplicativo independente · acesso proposto',
 'The dashes and unavailable states are intentional: no fabricated customer, revenue, lead or production health metrics. This preview has no live provider connection or operational actions.':'Os traços e estados indisponíveis são intencionais: não há indicadores fictícios de clientes, receita, leads ou operação. Esta proposta não está conectada a provedores nem executa ações operacionais.',
 'TARGET & GATES':'OBJETIVO E CRITÉRIOS DE ACEITE','Architecture with explicit boundaries.':'Arquitetura com limites explícitos.','One domain':'Um domínio',
 'Dashboard at the root. Studio, CRM, Ads, DMFlow, Oferta Ativa and identity on subdomains of that same root.':'Dashboard na raiz. Studio, CRM, Ads, DMFlow, Oferta Ativa e identidade em subdomínios dessa mesma raiz.',
 'Independent data':'Dados independentes','One proposed PostgreSQL 18.7 image, isolated databases and roles. PG14/16 upgrades require compatibility and restore evidence.':'Uma imagem PostgreSQL 18.7 proposta, com bancos e perfis isolados. Atualizações PG14/16 exigem evidências de compatibilidade e restauração.',
 'Preserved workflows':'Fluxos preservados','KLEAD loses broadcasts only; SDR, AI, replies, roleta and history remain. Zernio intake is a separate mandatory workstream.':'KLEAD remove somente disparos em massa; preserva SDR, IA, respostas, roleta e histórico. Entrada Zernio é uma frente obrigatória separada.',
 'Existing design system':'Design System existente','Framework-local adapters, existing tokens and per-screen mapping. No application rewrite or second design system.':'Adaptadores por framework, tokens existentes e mapeamento individual de telas. Reutilizar os aplicativos e a fundação visual existentes.',
 'Central sign-in':'Login centralizado','Proposed Keycloak OIDC; local app sessions, backend roles and direct subdomain access. No mandatory Core runtime dependency.':'Keycloak OIDC proposto, sessões locais, perfis no backend e acesso direto por subdomínio. Os aplicativos não dependem do Core para funcionar.',
 'Blocked until verified':'Depende de homologação','Source rights/history, image digests, PG compatibility, live Zernio entitlement, Linux Studio and VPS capacity remain acceptance gates.':'Direitos/históricos, digests, compatibilidade PG, acesso real Zernio, Studio Linux e capacidade da VPS continuam como critérios bloqueantes.',
 'EXECUTION / OWNER AUTHORIZATION PER TASK':'EXECUÇÃO / AUTORIZAÇÃO DE RICA POR TAREFA','84 tasks. Every change has a contract.':'84 tarefas. Cada alteração tem um contrato.',
 'All tasks await authorization. Filter the list and expand any task for acceptance, files, tests, risks and rollback. Dependencies define execution order.':'Todas as tarefas aguardam autorização. Filtre e expanda para consultar aceite, arquivos, testes, riscos e reversão. As dependências definem a ordem técnica.',
 'Search tasks':'Buscar tarefas','ID, application or description':'ID, aplicativo ou descrição','Classification':'Classificação','All tasks':'Todas as tarefas','Mandatory (77)':'Obrigatórias (77)','Optional (6)':'Opcionais (6)','Future (1)':'Futura (1)','Reset filters':'Limpar filtros','84 tasks shown':'84 tarefas exibidas',' tasks shown':' tarefas exibidas',
 'COMPLETE PLAN':'PLANO COMPLETO','Eleven chapters, original evidence attached.':'Onze capítulos, com evidências originais.',
 'The full Markdown documents are embedded below. Wide inventories scroll horizontally. Native disclosures keep the executive backlog easy to inspect; chapter 08 retains the complete canonical version.':'Os documentos Markdown estão incluídos abaixo. Tabelas extensas têm rolagem horizontal. Expanda as tarefas para consultar seus contratos; o capítulo 08 mantém a versão canônica completa.',
 'Ready for owner review.':'Pronto para revisão de Rica.',
 'Approve or request adjustments to MP-1.0. Execution starts only with an explicitly authorized task ID. Image and compatibility proposals remain test gates, not passing results.':'Aprove ou solicite ajustes ao MP-1.0-pt-BR. A execução só começa com autorização explícita de uma tarefa. Imagens e compatibilidade continuam sujeitas à homologação.',
 'Verification evidence':'Evidências de verificação','Pinned official source':'Fonte oficial verificada','Structured backlog':'Backlog estruturado',
 'Manage ads with Madison':'Gerencie anúncios com o Madison','Preserve ad creation, company workspaces, scheduling and human approval.':'Preserve criação de anúncios, espaços de empresas, agendamento e aprovação humana.',
 'Build automation with DMFlow':'Crie automações com o DMFlow','Keep flows, contacts, jobs, social connections and workspace behavior.':'Preserve fluxos, contatos, tarefas, conexões sociais e funcionamento dos espaços de trabalho.',
 'Serve clients with KLEAD':'Atenda clientes com o KLEAD','Preserve SDR, AI, inbox, funnel, roleta and individual follow-up. Remove broadcasts; add Zernio lead intake.':'Preserve SDR, IA, inbox, funil, roleta e follow-up individual. Remova disparos em massa e adicione entrada de leads pelo Zernio.',
 'Prospect with Oferta Ativa':'Prospecte com o Oferta Ativa','Preserve dialing, contacts, attendance, roles and Asterisk telephony.':'Preserve discagem, contatos, atendimento, permissões e telefonia Asterisk.'
}
for a,b in sorted(pares.items(),key=lambda x:len(x[0]),reverse=True):s=s.replace(a,b)
old="    fields = ''.join(f'<dt>{esc(k.title())}</dt><dd>{esc(str(t[k]))}</dd>' for k in ['priority','complexity','risks','acceptance','tests','rollback','status'])"
new="    labels = {'priority':'Prioridade','complexity':'Complexidade','risks':'Riscos','acceptance':'Critérios de aceite','tests':'Testes','rollback':'Reversão','status':'Estado'}\n    fields = ''.join(f'<dt>{esc(labels[k])}</dt><dd>{esc(\"Planejada — aguarda autorização específica\" if k==\"status\" else str(t[k]))}</dd>' for k in labels)"
assert old in s
s=s.replace(old,new).replace('esc(f["state"].upper())','esc("EXISTENTE" if f["state"]=="existing" else "PREVISTO")')
p.write_text(s,encoding='utf-8')

for name in ['backlog.json']:
    p=root/'_evidence'/name;rows=json.loads(p.read_text('utf-8'))
    for row in rows:row['application']={'Infra':'Infraestrutura','OA':'Oferta Ativa','OA/KLEAD':'Oferta Ativa/KLEAD','Release':'Liberação','Suite QA':'Qualidade da suíte'}.get(row['application'],row['application'])
    p.write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Gerador localizado para pt-BR; identificadores e tokens preservados.')
