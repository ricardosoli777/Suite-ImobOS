"""Exercise generation persistence/concurrency in a disposable PostgreSQL DB.

Uses local compiled backend and a simulated provider. No real LLM calls,
messages, triggers, production data, or credential values in output.
"""
import argparse
import base64
import json
import os
import re
import select
import socketserver
import subprocess
import threading
import uuid
from pathlib import Path
from urllib.parse import quote
import paramiko

parser = argparse.ArgumentParser()
parser.add_argument("--credentials", required=True)
args = parser.parse_args()
private = Path(args.credentials).read_text(encoding="utf-8-sig")
host = re.search(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", private).group()
user = re.search(r"LOGIN:\s*(\S+)", private, re.I).group(1)
password = re.search(r"Senha:\s*(.+)", private, re.I).group(1).strip()
root = Path(__file__).resolve().parents[1]
client = paramiko.SSHClient()
client.load_system_host_keys()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
server = None
database = "dmflow_qa_" + uuid.uuid4().hex
created = False
try:
    client.connect(host, username=user, password=password, look_for_keys=False, allow_agent=False, timeout=20)
    def remote(command, data=None):
        stdin, stdout, stderr = client.exec_command(command, timeout=90)
        if data is not None:
            stdin.write(data)
            stdin.flush()
            stdin.channel.shutdown_write()
        result = stdout.read().decode()
        if stdout.channel.recv_exit_status():
            raise RuntimeError("Remote QA operation failed")
        return result
    pg = remote('docker ps --filter name=dmflow_dmflow-postgres --format "{{.ID}}"').strip().splitlines()[0]
    backend = remote('docker ps --filter name=dmflow_backend --format "{{.ID}}"').strip().splitlines()[0]
    configuration = json.loads(remote("docker inspect " + pg))[0]
    pg_env = dict(v.split("=", 1) for v in configuration["Config"]["Env"] if "=" in v)
    db_user = pg_env["POSTGRES_USER"]
    assert re.fullmatch(r"[a-zA-Z0-9_]+", db_user)
    def sql(db, data):
        return remote("docker exec -i " + pg + " psql -U " + db_user + " -d " + db + " -v ON_ERROR_STOP=1", data)
    sql("postgres", "CREATE DATABASE " + database + ";")
    created = True
    migrations = "\n".join(p.read_text(encoding="utf-8-sig") for p in sorted((root / "packages/db/prisma/migrations").glob("*/migration.sql")))
    sql(database, migrations + "\nINSERT INTO workspaces(id,name) VALUES ('qa-w','QA'); INSERT INTO users(id,email) VALUES ('qa-u','qa@example.invalid');")
    relay = "const s=require('net').connect(5432,'dmflow-postgres',()=>{process.stdin.pipe(s);s.pipe(process.stdout)});s.on('error',()=>process.exit(1));s.on('close',()=>process.exit());process.stdin.on('end',()=>s.end())"
    encoded = base64.b64encode(relay.encode()).decode()
    relay_command = 'docker exec -i ' + backend + ' node -e "eval(Buffer.from(\'' + encoded + '\',\'base64\').toString())"'
    class Tunnel(socketserver.BaseRequestHandler):
        def handle(self):
            channel = client.get_transport().open_session()
            channel.exec_command(relay_command)
            try:
                while True:
                    ready, _, _ = select.select([self.request, channel], [], [], 30)
                    if not ready: break
                    if self.request in ready:
                        data = self.request.recv(65536)
                        if not data: break
                        channel.sendall(data)
                    if channel in ready:
                        data = channel.recv(65536)
                        if not data: break
                        self.request.sendall(data)
            finally:
                channel.close()
    class Server(socketserver.ThreadingTCPServer):
        daemon_threads = True
        allow_reuse_address = True
    server = Server(("127.0.0.1", 0), Tunnel)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    environment = {**os.environ, "DATABASE_URL": "postgresql://" + quote(db_user, safe="") + ":" + quote(pg_env["POSTGRES_PASSWORD"], safe="") + "@127.0.0.1:" + str(server.server_address[1]) + "/" + database + "?connection_limit=4&connect_timeout=30&pool_timeout=30"}
    code = r"""
const {getPrisma}=require('@dmflow/db');const p=getPrisma();
const provider=require('./backend/dist/lib/flow-ai-provider');
const {reserveGeneration,processGeneration}=require('./backend/dist/lib/flow-generation');
const req={provider:'openai',model:'gpt-6.1-sol',description:'Pergunte interesse e escolha caminho X ou padrão',requestKey:'00000000-0000-4000-8000-000000000001'};
provider.availableModels=async()=>[req.model];
provider.generateWithProvider=async()=>({usage:{input_tokens:10,output_tokens:20},value:{name:'QA',summary:'QA mock',warnings:[],pending:[],definition:{start:'ask',nodes:[{id:'ask',type:'capture',field:'interest',prompt:'Interesse?',next:'r'},{id:'r',type:'router',routes:[{id:'x',name:'X',mode:'and',conditions:[{field:'interest',dataType:'text',operator:'equals',value:'X'}],next:'x'}],defaultNext:'end'},{id:'x',type:'message',text:'X',next:'end'},{id:'end',type:'end'}]}}});
(async()=>{const jobs=await Promise.all([reserveGeneration('qa-w','qa-u',req),reserveGeneration('qa-w','qa-u',req)]);
if(jobs[0].job.id!==jobs[1].job.id||jobs.filter(j=>j.created).length!==1)throw Error('concurrent duplicate');
await processGeneration(jobs[0].job.id,'qa-w',req,'test-private-key',{info:()=>{}});
const job=await p.flowGeneration.findUniqueOrThrow({where:{id:jobs[0].job.id}});
if(job.phase!=='completed'||!job.flowId)throw Error('generation did not complete');
const flow=await p.flow.findUniqueOrThrow({where:{id:job.flowId}});
if(flow.state!=='draft'||!flow.definition.nodes.every(n=>n.position)||flow.definition.nodes.find(n=>n.id==='r').routes[0].next!=='x')throw Error('draft graph persistence');
if(await p.postTrigger.count({where:{flowId:flow.id}})||await p.flowRun.count({where:{flowId:flow.id}}))throw Error('unexpected activation');
if(JSON.stringify([job,flow]).includes('test-private-key'))throw Error('key persisted');
console.log(JSON.stringify({concurrent_idempotency:'passed',draft_router_layout_persistence:'passed',triggers:0,executions:0,key_persisted:false,provider:'simulated',database:'isolated QA'}));
})().catch(e=>{console.log(JSON.stringify({qa:'failed',code:e.code,type:e.name,message:String(e.message).replace(/postgres(?:ql)?:\/\/[^\s)]+/g,'[database]').slice(-1200)}));process.exitCode=1}).finally(()=>p.$disconnect());
"""
    result = subprocess.run(["node", "-e", code], cwd=root, env=environment, capture_output=True, text=True, timeout=120)
    print(result.stdout, end="")
    if result.returncode: raise SystemExit(result.returncode)
finally:
    if server:
        server.shutdown()
        server.server_close()
    if created:
        sql("postgres", "DROP DATABASE " + database + " WITH (FORCE);")
        print(json.dumps({"cleanup": "complete", "production_data_modified": False}))
    client.close()
