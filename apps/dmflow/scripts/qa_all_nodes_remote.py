"""Create/reuse an inert all-node audit draft over authorized Paramiko SSH."""
from pathlib import Path
import json, re, shlex
import paramiko
private = next(Path.home().glob("OneDrive/*/vps-231.txt")).read_text(encoding="utf-8-sig")
host = re.search(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", private).group()
user = re.search(r"LOGIN:\s*(\S+)", private, re.I).group(1)
password = re.search(r"Senha:\s*(.+)", private, re.I).group(1).strip()
c = paramiko.SSHClient(); c.load_system_host_keys(); c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(host, username=user, password=password, look_for_keys=False, allow_agent=False, timeout=20)
def remote(cmd, data=None):
    i,o,e = c.exec_command(cmd, timeout=90)
    if data:
        i.write(data); i.flush(); i.channel.shutdown_write()
    result=o.read().decode()
    if o.channel.recv_exit_status(): raise RuntimeError(e.read().decode())
    return result
try:
    container=remote('docker ps --filter name=dmflow_backend --format "{{.ID}}"').strip().splitlines()[0]
    definition=json.loads(Path("artifacts/qa/all-nodes-flow.json").read_text())
    script="""const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
const workspaces = await p.workspace.findMany({select:{id:true,name:true}});
const account=await p.instagramAccount.findFirst({where:{igUsername:'oricasoares'},select:{workspaceId:true}});
if (!account) throw Error('Workspace da conta conhecida nao encontrado');
const workspaceId=account.workspaceId;
const definition=DEFINITION;
const missing=[];
for (const [index,node] of definition.nodes.entries()) {
node.position={x:(index%3)*330,y:Math.floor(index/3)*240};
if (['image','audio','video'].includes(node.type)) {
const asset=await p.mediaAsset.findFirst({where:{workspaceId,kind:node.type},select:{id:true}});
if(asset) node.assetId=asset.id; else {delete node.assetId; missing.push(node.type);}
}
}
const name='Auditoria ? todos os 12 blocos ? 02/11/2026';
let flow=await p.flow.findFirst({where:{workspaceId,name}});
if(!flow) flow=await p.flow.create({data:{workspaceId,name,state:'draft',definition,generation:{source:'auditoria-codex',missingMedia:missing,externalWebhook:'placeholder; nao executar'}}});
const saved=await p.flow.findUniqueOrThrow({where:{id:flow.id},include:{_count:{select:{triggers:true,runs:true}}}});
console.log(JSON.stringify({id:saved.id,state:saved.state,nodeTypes:[...new Set(saved.definition.nodes.map(n=>n.type))],counts:saved._count,missingMedia:missing}));
})().finally(()=>p.$disconnect()).catch(e=>{console.error(e.message);process.exitCode=1});
""".replace("DEFINITION",json.dumps(definition))
    print(remote('docker exec -i '+shlex.quote(container)+' node',script))
finally: c.close()
