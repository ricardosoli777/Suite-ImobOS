"""Verify planning artifacts without importing or executing application code."""
from pathlib import Path
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit
import hashlib, json, re, subprocess

root=Path(__file__).resolve().parent.parent
repo=root.parents[1]
baseline=json.loads((repo/'docs/fase-001/evidencias/baseline-files.json').read_text('utf-8-sig'))
tasks=json.loads((root/'_evidence/backlog.json').read_text('utf-8-sig'))
official=json.loads((root/'_evidence/official-source.json').read_text('utf-8-sig'))
errors=[]
changes=[]
for f in baseline['files']:
    p=repo/f['path']
    if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=f['sha256']: changes.append(f['path'])
if changes: errors.append({'originalFilesChanged':changes})
keys=['id','application','description','priority','classification','dependencies','files','complexity','risks','acceptance','tests','rollback','status']
ids={t['id']:t for t in tasks}
for index,t in enumerate(tasks,1):
    if t['id']!=f'MP-{index:03}': errors.append('Nonsequential task '+t['id'])
    if any(k not in t or t[k] is None for k in keys): errors.append('Missing contract '+t['id'])
    for dep in t['dependencies']:
        if dep not in ids or dep==t['id']: errors.append('Invalid dependency '+t['id']+' '+dep)
        elif t['classification']=='M' and ids[dep]['classification']!='M': errors.append('Mandatory depends on optional/future '+t['id'])
    for f in t['files']:
        if f['state']=='existing' and not (repo/f['path']).exists(): errors.append('Missing existing file '+t['id']+' '+f['path'])
    if t['status']!='PLANNED_AWAITING_TASK_AUTHORIZATION': errors.append('Incorrect execution status '+t['id'])
states={}
def visit(task_id):
    if states.get(task_id)==1:errors.append('Dependency cycle at '+task_id);return
    if states.get(task_id)==2:return
    states[task_id]=1
    for dependency in ids[task_id]['dependencies']:
        if dependency in ids:visit(dependency)
    states[task_id]=2
for task_id in ids:visit(task_id)
execution=json.loads((root/'_evidence/execution-order.json').read_text('utf-8'))['order']
if len(execution)!=len(ids) or set(execution)!=set(ids):errors.append('Invalid execution order membership')
positions={task_id:index for index,task_id in enumerate(execution)}
for task in tasks:
    for dependency in task['dependencies']:
        if dependency in positions and positions[dependency]>=positions[task['id']]:errors.append('Invalid topological dependency order '+task['id'])
ancestors=set()
def gather(task_id):
    if task_id in ancestors:return
    ancestors.add(task_id)
    for dependency in ids[task_id]['dependencies']:
        if dependency in ids:gather(dependency)
gather('MP-080')
uncovered=[t['id'] for t in tasks if t['classification']=='M' and t['id'] not in ancestors]
if uncovered:errors.append('Mandatory tasks absent from release dependency graph: '+','.join(uncovered))
official_bad=[]
for f in official['files']:
    body=f['content'].encode('utf-8')
    digest=hashlib.sha1(b'blob '+str(len(body)).encode()+b'\0'+body).hexdigest()
    if digest!=f['expectedSha']: official_bad.append(f['path'])
if official_bad: errors.append({'officialIdentityMismatch':official_bad})
required=['00-master-plan.md','01-scope-matrix.md','02-architecture.md','03-infrastructure-matrix.md','04-design-system-plan.md','05-authentication.md','06-api-integrations.md','07-installer-spec.md','08-execution-backlog.md','09-testing-and-rollback.md','10-release-checklist.md','review.html']
for name in required:
    if not (root/name).is_file(): errors.append('Missing deliverable '+name)

class Links(HTMLParser):
    def __init__(self): super().__init__();self.links=[];self.ids=[];self.scripts=[];self.current=None
    def handle_starttag(self,tag,attrs):
        attr=dict(attrs)
        if 'href' in attr:self.links.append(attr['href'])
        if 'id' in attr:self.ids.append(attr['id'])
        if tag=='script':self.current=[]
    def handle_endtag(self,tag):
        if tag=='script' and self.current is not None:self.scripts.append(''.join(self.current));self.current=None
    def handle_data(self,data):
        if self.current is not None:self.current.append(data)
parser=Links();parser.feed((root/'review.html').read_text('utf-8'))
html_text=(root/'review.html').read_text('utf-8')
if '<html lang="pt-BR">' not in html_text: errors.append('HTML principal deve declarar pt-BR')
for marker in ['Aprovação pendente.','Tema claro','Tema escuro','Critérios de aceite','Planejada — aguarda autorização específica','tarefas exibidas']:
    if marker not in html_text:errors.append('Texto pt-BR ausente: '+marker)
for marker in ['One suite.','Approval pending.','All tasks await authorization.','Create with Studio','No implementation authorized.']:
    if marker in html_text:errors.append('Texto de interface em inglês remanescente: '+marker)
for i,script in enumerate(parser.scripts):
    p=root/f'_evidence/review-script-{i}.js'
    p.write_text(script,encoding='utf-8')
    result=subprocess.run(['node','--check',str(p)],capture_output=True,text=True)
    if result.returncode: errors.append(result.stderr)
if len(parser.ids)!=len(set(parser.ids)):errors.append('Duplicate HTML ids')
broken=[]
for p in [*(root.glob('[0-9][0-9]-*.md')),root/'review.html']:
    links=parser.links if p.suffix=='.html' else re.findall(r'\[[^\]]*\]\(([^\s]+)\)',p.read_text('utf-8-sig'))
    for link in links:
        parts=urlsplit(link)
        if parts.scheme or parts.netloc:continue
        target=(p.parent/unquote(parts.path)).resolve() if parts.path else p
        if target==root/'_evidence/verification.json':continue
        if not target.exists():broken.append({'file':p.name,'link':link})
        if p.suffix=='.html' and not parts.path and parts.fragment and parts.fragment not in parser.ids:broken.append({'file':p.name,'anchor':parts.fragment})
if broken:errors.append({'brokenLinks':broken})
tokens=json.loads(next(f['content'] for f in official['files'] if f['path']=='packages/design-system/tokens.json'))
html=(root/'review.html').read_text('utf-8').lower()
for mode,palette in tokens['theme'].items():
    for key,value in palette.items():
        if value.lower() not in html:errors.append('Preview missing canonical token '+mode+'.'+key)
for key,value in tokens['moduleAccent'].items():
    if value.lower() not in html:errors.append('Preview missing accent '+key)
def lum(color):
    rgb=[int(color[i:i+2],16)/255 for i in [1,3,5]]
    rgb=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb]
    return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
def contrast(a,b):
    x,y=sorted([lum(a),lum(b)])
    return round((y+.05)/(x+.05),2)
ratios={}
for mode,p in tokens['theme'].items():
    ratios[mode]={f'{a}/{b}':contrast(p[a],p[b]) for a,b in [('text','background'),('muted','surface'),('primary','surface'),('onPrimary','primary')]}
    if any(r<4.5 for r in ratios[mode].values()): errors.append('Selected text token pair below AA '+mode)
counts={c:sum(t['classification']==c for t in tasks) for c in ['M','O','F']}
result={'checkedAt':datetime.now(timezone.utc).isoformat(),'scope':'Documentation/static HTML only; no application build, tests, migrations, installs or deployment. Local docs preview only.','requiredDeliverables':len(required),'originalSourceFilesChecked':len(baseline['files']),'originalFilesChanged':changes,'officialRef':official['ref'],'officialBlobsVerified':len(official['files']),'officialMismatches':official_bad,'backlogTasks':len(tasks),'classification':counts,'dependencyDAG':'PASS' if not any('dependency' in str(e).lower() for e in errors) else 'FAIL','contractFields':keys,'localLinksBroken':broken,'selectedTextContrastRatios':ratios,'staticChecks':'PASS' if not errors else 'FAIL','errors':errors,'browserChecks':'PENDING','runtimeQualification':'NOT_RUN_NOT_AUTHORIZED'}
snapshot=json.loads((root/'_evidence/before-tool-selection.json').read_text('utf-8'))
prior_tasks=json.loads(next(f['content'] for f in snapshot['files'] if f['path'].endswith('_evidence/backlog.json')))
invariant_fields=['id','priority','classification','dependencies','files','complexity','status']
for prior,current in zip(prior_tasks,tasks):
    for field in invariant_fields:
        if prior[field]!=current[field]:
            allowed={'MP-072':['MP-086','MP-087','MP-088','MP-089','MP-090'],'MP-075':['MP-085','MP-086','MP-087','MP-088','MP-089','MP-090']}
            if field!='dependencies' or current['id'] not in allowed or current[field]!=prior[field]+allowed[current['id']]:errors.append('Alteração histórica não prevista: '+current['id']+' '+field)
if len(tasks)!=90 or {t['id'] for t in tasks[84:]}!={f'MP-{n:03}' for n in range(85,91)}:errors.append('Complemento de tarefas MP-1.1 incorreto')
for marker in ['Gmail com senha de aplicativo','Gemini principal','sem limite dos cinco']:
    if marker not in html_text:errors.append('Decisão de ferramenta ausente na revisão: '+marker)
result['scope']='Fechamento documental MP-1.1: Gmail/Resend/Gemini/catálogos e ferramentas; sem testes/compilação/migração/instalação/implantação dos aplicativos.'
result['planVersion']='MP-1.1-pt-BR'
result['releaseMandatoryCoverage']='PASS' if not uncovered else uncovered
result['topologicalExecutionOrder']='PASS' if not any('dependency' in str(e).lower() for e in errors) else 'FAIL'
result['historicalTaskChanges']={'MP-072':'Acrescentar MP-086–090 antes de instalar a suíte completa','MP-075':'Acrescentar MP-085–090 antes da regressão completa'}
result['primaryLanguage']='pt-BR'
result['localeContractFieldsPreserved']=invariant_fields
result['localeChecks']='PASS' if not errors else 'FAIL'
result['staticChecks']='PASS' if not errors else 'FAIL'
result['browserChecks']={'status':'NOT_COMPLETED','reason':'Navegador integrado não alcançou o visualizador local e bloqueou protocolo file. Sem nova tentativa ou contorno. Revisão visual de Rica pelo arquivo entregue permanece pendente.'}
result['approval']='PENDENTE; implementação depende de autorização por tarefa.'
(root/'_evidence/verification.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(json.dumps(result,indent=2))
if errors:raise SystemExit(1)
