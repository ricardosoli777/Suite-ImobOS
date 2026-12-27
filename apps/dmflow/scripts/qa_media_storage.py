"""Verify the media SDK against an isolated temporary MinIO bucket over SSH.
Credentials stay in process memory. No production bucket is modified.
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
import paramiko

parser = argparse.ArgumentParser()
parser.add_argument("--credentials", required=True)
args = parser.parse_args()
private = Path(args.credentials).read_text(encoding="utf-8-sig")
host = re.search(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", private).group()
user = re.search(r"LOGIN:\s*(\S+)", private, re.I).group(1)
password = re.search(r"Senha:\s*(.+)", private, re.I).group(1).strip()
client = paramiko.SSHClient()
client.load_system_host_keys()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
server = None
try:
    client.connect(host, username=user, password=password, look_for_keys=False, allow_agent=False, timeout=20)
    def remote(command):
        _, out, err = client.exec_command(command, timeout=20)
        data = out.read().decode()
        if out.channel.recv_exit_status(): raise RuntimeError("Cannot inspect QA storage")
        return data
    container = remote('docker ps --filter name=dmflow_dmflow-minio --format "{{.ID}}"').strip().splitlines()[0]
    if not re.fullmatch(r"[a-f0-9]+", container): raise RuntimeError("Invalid container")
    configuration = json.loads(remote("docker inspect " + container))[0]
    storage_env = dict(entry.split("=", 1) for entry in configuration["Config"]["Env"] if "=" in entry)
    backend = remote('docker ps --filter name=dmflow_backend --format "{{.ID}}"').strip().splitlines()[0]
    if not re.fullmatch(r"[a-f0-9]+", backend): raise RuntimeError("Invalid backend container")
    transport = client.get_transport()
    # Relay through the existing internal network without publishing a port
    # or changing any running service. The short-lived node process forwards bytes.
    relay = "const s=require('net').connect(9000,'dmflow-minio',()=>{process.stdin.pipe(s);s.pipe(process.stdout)});s.on('error',()=>process.exit(1));s.on('close',()=>process.exit());process.stdin.on('end',()=>s.end())"
    encoded = base64.b64encode(relay.encode()).decode()
    relay_command = 'docker exec -i ' + backend + ' node -e "eval(Buffer.from(\'' + encoded + '\',\'base64\').toString())"'
    class Tunnel(socketserver.BaseRequestHandler):
        def handle(self):
            channel = transport.open_session()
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
    environment = {**os.environ, "MEDIA_STORAGE_ENDPOINT": "http://127.0.0.1:" + str(server.server_address[1]), "MEDIA_STORAGE_BUCKET": "dmflow-qa-" + uuid.uuid4().hex, "MINIO_ROOT_USER": storage_env["MINIO_ROOT_USER"], "MINIO_ROOT_PASSWORD": storage_env["MINIO_ROOT_PASSWORD"]}
    code = """
const {saveMedia,loadMedia,removeMedia,mediaStore,mediaBucket}=require('@dmflow/media');
const {DeleteBucketCommand}=require('@aws-sdk/client-s3');
(async()=>{const key='qa-workspace/probe.jpg', bytes=Buffer.from('dmflow-private-storage-qa');
try{await saveMedia(key,{bytes,contentType:'image/jpeg',extension:'jpg',optimized:false});
if(!(await loadMedia(key)).equals(bytes))throw new Error('storage bytes mismatch');
const response=await fetch(process.env.MEDIA_STORAGE_ENDPOINT+'/'+mediaBucket()+'/'+key);
if(response.status!==403)throw new Error('storage is not private');
console.log(JSON.stringify({storage:'passed',private:true,bytesPreserved:true}));
}finally{await removeMedia(key);await mediaStore().send(new DeleteBucketCommand({Bucket:mediaBucket()}));mediaStore().destroy();console.log(JSON.stringify({cleanup:'complete'}));}})().catch(()=>{console.log(JSON.stringify({storage:'failed'}));process.exitCode=1});
"""
    result = subprocess.run(["node", "-e", code], cwd=Path(__file__).resolve().parents[1], env=environment, capture_output=True, text=True, timeout=90)
    print(result.stdout, end="")
    if result.returncode: raise SystemExit(result.returncode)
except Exception as error:
    print(json.dumps({"storage": "failed", "errorType": type(error).__name__}))
    raise SystemExit(1)
finally:
    if server:
        server.shutdown(); server.server_close()
    client.close()
