"""Preserva blobs fornecidos localmente e separa código histórico de mídia remota."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import zlib

root = Path(__file__).resolve().parents[3]
archive = root / '.local-provenance'
evidence = root / 'docs/master-plan/_evidence'
env = dict(os.environ, GIT_NO_LAZY_FETCH='1')
source_suffixes = set('.md .txt .mjs .cjs .js .ts .tsx .jsx .css .html .json .yaml .yml .toml .sh .ps1 .bat .sql .py .xml .ini .svg .patch .diff .map .lock .gitignore .dockerignore .gitattributes'.split())
source_names = {'LICENSE', 'NOTICE', 'COPYING', 'Dockerfile', 'Makefile'}
data = json.loads((evidence / 'mp-003-provenance.json').read_text('utf-8'))
for module, source in [('madison', 'madison-main/madison-main'), ('studio', 'volktra-editor-main')]:
    record = next(m for m in data['modules'] if m['module'] == module)
    repo = archive / f'{module}.git'
    for row in record['files']:
        assert row['status'] == 'igual', row['path']
        content = (root / source / row['path']).read_bytes()
        blob = f'blob {len(content)}\0'.encode() + content
        oid = hashlib.sha1(blob).hexdigest()
        assert oid == row['remoteGitEntry'][2]
        dest = repo / 'objects' / oid[:2] / oid[2:]
        dest.parent.mkdir(exist_ok=True)
        if not dest.exists():
            dest.write_bytes(zlib.compress(blob))
    def git(*args):
        return subprocess.check_output(['git', '-C', str(repo), *args], env=env)
    names = {}
    for commit in git('rev-list', '--all').decode().splitlines():
        for entry in git('ls-tree', '-r', '-z', commit).split(b'\0'):
            if not entry:
                continue
            metadata, raw_path = entry.split(b'\t', 1)
            mode, kind, oid = metadata.decode().split()
            if kind == 'blob':
                names.setdefault(oid, set()).add(raw_path.decode('utf-8'))
    missing = {line[1:] for line in git('rev-list', '--objects', '--all', '--missing=print').decode().splitlines() if line.startswith('?')}
    def is_source(path):
        return Path(path).suffix.lower() in source_suffixes or Path(path).name in source_names
    selected = sorted(oid for oid in missing if oid in names and all(is_source(p) for p in names[oid]))
    (archive / f'{module}-text-wants.txt').write_text(''.join(oid+'\n' for oid in selected), encoding='ascii')
    (archive / f'{module}-withheld.json').write_text(json.dumps({oid: sorted(names.get(oid, [])) for oid in sorted(missing - set(selected))}, ensure_ascii=False, indent=2), encoding='utf-8')
    print(module, 'blobs ausentes:', len(missing), 'textuais:', len(selected), 'outros:', len(missing)-len(selected))
