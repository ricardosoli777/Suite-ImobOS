"""Read credentials privately and inspect/deploy a verified release via Paramiko."""
import argparse
import re
from pathlib import Path
import paramiko

parser = argparse.ArgumentParser()
parser.add_argument('--credentials', required=True)
parser.add_argument('--command', required=True)
args = parser.parse_args()
private = Path(args.credentials).read_text(encoding='utf-8-sig')
host = re.search(r'\b(?:\d{1,3}\.){3}\d{1,3}\b', private).group()
user = re.search(r'LOGIN:\s*(\S+)', private, re.I).group(1)
password = re.search(r'Senha:\s*(.+)', private, re.I).group(1).strip()
client = paramiko.SSHClient()
client.load_system_host_keys()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
try:
    client.connect(host, username=user, password=password, look_for_keys=False, allow_agent=False, timeout=20)
    stdin, stdout, stderr = client.exec_command(args.command, timeout=300)
    print(stdout.read().decode(), end='')
    error = stderr.read().decode()
    if error: print(error, end='')
    raise SystemExit(stdout.channel.recv_exit_status())
finally:
    client.close()
