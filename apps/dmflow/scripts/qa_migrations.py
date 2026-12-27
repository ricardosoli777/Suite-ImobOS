"""Apply all migrations in a disposable PostgreSQL database on the authorized VPS.

No production database is modified. Credentials are read locally, never printed.
Usage: python scripts/qa_migrations.py --credentials <private SSH file>
"""
import argparse
import base64
import json
import re
from pathlib import Path

import paramiko

parser = argparse.ArgumentParser()
parser.add_argument("--credentials", required=True)
args = parser.parse_args()
private = Path(args.credentials).read_text(encoding="utf-8-sig")
host = re.search(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", private).group()
user = re.search(r"LOGIN:\s*(\S+)", private, re.I).group(1)
password = re.search(r"Senha:\s*(.+)", private, re.I).group(1).strip()
root = Path(__file__).resolve().parents[1]
paths = sorted((root / "packages/db/prisma/migrations").glob("*/migration.sql"))
fixtures = """
INSERT INTO workspaces(id,name) VALUES ('qa-w','QA');
INSERT INTO instagram_accounts(id,"workspaceId","appId","appSecret","verifyToken","pageAccessToken","igUserId","igUsername","graphApiVersion","updatedAt") VALUES ('qa-ig','qa-w','','','','','qa-own','qa','v21.0',NOW());
INSERT INTO zernio_connections(id,"workspaceId","profileId","accountId","instagramAccountId","updatedAt") VALUES ('qa-z','qa-w','qa-profile','qa-remote','qa-ig',NOW());
INSERT INTO contacts(id,"workspaceId","instagramAccountId",igsid,"lastInboundAt") VALUES ('qa-c','qa-w','qa-ig','commenter',NOW()),('qa-d','qa-w','qa-ig','sender',NOW());
INSERT INTO flows(id,"workspaceId",name,definition,"updatedAt") VALUES ('qa-f','qa-w','Original','{"start":"end","nodes":[{"id":"end","type":"end"}]}',NOW());
INSERT INTO flow_runs(id,"contactId","flowId","currentNode",status,context,"updatedAt") VALUES ('qa-r','qa-d','qa-f','end','waiting','{"originCommentId":"qa-comment"}',NOW());
INSERT INTO events_raw(id,"workspaceId",payload) VALUES ('qa-e1','qa-w','{"event":"comment.received","account":{"accountId":"qa-remote"},"comment":{"author":{"id":"commenter"}}}'),('qa-e2','qa-w','{"event":"message.received","account":{"accountId":"qa-remote","platform":"instagram"},"conversation":{"id":"qa-conv"},"message":{"platform":"instagram","direction":"incoming","sender":{"id":"sender"}}}');
"""
assertions = """
INSERT INTO users(id,email) VALUES ('qa-user','qa-disposable@example.invalid');
INSERT INTO flows(id,"workspaceId",name,definition,state,generation,"updatedAt") VALUES ('qa-draft','qa-w','Draft','{"start":"end","nodes":[{"id":"end","type":"end","position":{"x":0,"y":0}}]}','draft','{"summary":"QA"}',NOW());
INSERT INTO flow_generations(id,"workspaceId","userId","requestKey","requestHash",phase,"flowId",model,provider,"updatedAt") VALUES ('qa-gen','qa-w','qa-user','qa-key','hash','completed','qa-draft','mock','openai',NOW());
DO $$ BEGIN
 IF (SELECT state <> 'ready' FROM flows WHERE id='qa-f') THEN RAISE EXCEPTION 'legacy flow not ready'; END IF;
 IF (SELECT state <> 'draft' OR generation->>'summary' <> 'QA' OR definition->'nodes'->0->'position'->>'x' <> '0' FROM flows WHERE id='qa-draft') THEN RAISE EXCEPTION 'draft persistence failed'; END IF;
 BEGIN
  INSERT INTO flow_generations(id,"workspaceId","userId","requestKey","requestHash",model,provider,"updatedAt") VALUES ('qa-duplicate','qa-w','qa-user','qa-key','hash','mock','openai',NOW());
  RAISE EXCEPTION 'idempotency uniqueness not enforced';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 IF (SELECT "lastPrivateInboundAt" IS NOT NULL FROM contacts WHERE id='qa-c') THEN RAISE EXCEPTION 'comment incorrectly authorizes DM'; END IF;
 IF (SELECT "lastPrivateInboundAt" IS NULL FROM contacts WHERE id='qa-d') THEN RAISE EXCEPTION 'incoming DM evidence lost'; END IF;
 IF (SELECT "lastInboundAt" IS NULL FROM contacts WHERE id='qa-c') THEN RAISE EXCEPTION 'historical timestamp lost'; END IF;
 IF (SELECT "automationPaused" FROM contacts WHERE id='qa-d') THEN RAISE EXCEPTION 'unexpected pause'; END IF;
 IF NOT (SELECT context ? 'definitionSnapshot' FROM flow_runs WHERE id='qa-r') THEN RAISE EXCEPTION 'legacy snapshot missing'; END IF;
 IF (SELECT context->>'originCommentId' <> 'qa-comment' FROM flow_runs WHERE id='qa-r') THEN RAISE EXCEPTION 'legacy context lost'; END IF;
END $$;
"""
old = [path for path in paths if path.parent.name < "20261101"]
new = [path for path in paths if path.parent.name >= "20261101"]
sql = "\n".join(path.read_text(encoding="utf-8-sig") for path in old) + fixtures + "\n".join(path.read_text(encoding="utf-8-sig") for path in new) + assertions
encoded = base64.b64encode(sql.encode()).decode()
remote = f'''
import base64,json,subprocess,uuid
container=subprocess.check_output(['docker','ps','--filter','name=dmflow_dmflow-postgres','--format','{{{{.ID}}}}'],text=True).strip().splitlines()[0]
user=subprocess.check_output(['docker','exec',container,'printenv','POSTGRES_USER'],text=True).strip()
database='dmflow_qa_'+uuid.uuid4().hex
def psql(db,sql):
 return subprocess.run(['docker','exec','-i',container,'psql','-U',user,'-d',db,'-v','ON_ERROR_STOP=1'],input=sql,capture_output=True,text=True,timeout=90)
created=False
try:
 result=psql('postgres','CREATE DATABASE '+database+';')
 if result.returncode: raise RuntimeError('Cannot create isolated QA database')
 created=True
 result=psql(database,base64.b64decode('{encoded}').decode())
 if result.returncode: raise RuntimeError(result.stderr[-2000:])
 print(json.dumps({{'migrations':'passed','backfill_fixtures':'passed','draft_persistence':'passed','generation_unique_key':'passed','database':'isolated disposable QA','production_data_modified':False}}),flush=True)
 holder=subprocess.Popen(['docker','exec','-i',container,'psql','-U',user,'-d',database,'-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
 holder.stdin.write("BEGIN; SELECT pg_advisory_xact_lock(hashtextextended('dmflow:qa',0))::text;\\n\\echo LOCKED\\nSELECT pg_sleep(1); COMMIT;\\n")
 holder.stdin.flush()
 while True:
  line=holder.stdout.readline()
  if not line: raise RuntimeError('QA lock holder failed')
  if 'LOCKED' in line: break
 contender=psql(database,"SET lock_timeout='100ms'; SELECT pg_advisory_xact_lock(hashtextextended('dmflow:qa',0))::text;")
 holder.communicate(timeout=10)
 if contender.returncode == 0 or 'lock timeout' not in contender.stderr: raise RuntimeError('QA concurrency guard failed')
 print(json.dumps({{'postgres_contact_lock':'contention verified'}}),flush=True)
finally:
 if created:
  result=psql('postgres','DROP DATABASE '+database+';')
  if result.returncode: raise RuntimeError('QA database cleanup failed: '+database)
  print(json.dumps({{'cleanup':'complete'}}),flush=True)
'''
client = paramiko.SSHClient()
client.load_system_host_keys()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
try:
    client.connect(host, username=user, password=password, look_for_keys=False, allow_agent=False, timeout=20)
    command = "echo " + base64.b64encode(remote.encode()).decode() + " | base64 -d | python3"
    _, stdout, stderr = client.exec_command(command, timeout=150)
    output, error = stdout.read().decode(), stderr.read().decode()
    status = stdout.channel.recv_exit_status()
    print(output, end="")
    if status:
        print(json.dumps({"error": error.replace(password, "[REDACTED]")[-2200:]}))
        raise SystemExit(status)
finally:
    client.close()
