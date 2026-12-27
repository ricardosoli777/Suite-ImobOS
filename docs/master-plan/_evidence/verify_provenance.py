"""Compara cópias locais com árvores Git sem baixar o conteúdo dos blobs."""
import hashlib
import json
import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[3]
EVIDENCE = ROOT / 'docs/master-plan/_evidence'
LOCAL = ROOT / '.local-provenance'
ENV = dict(os.environ, GIT_NO_LAZY_FETCH='1', GIT_TERMINAL_PROMPT='0')
MODULES = {
    'klead': ('KLEAD-main/KLEAD-main', 'ricardosoli777/KLEAD'),
    'dmflow': ('DmFlow-main/DmFlow-main', 'ricardosoli777/DmFlow'),
    'oferta-ativa': ('ofertaativa-main/ofertaativa-main', 'ricardosoli777/ofertaativa'),
    'madison': ('madison-main/madison-main', 'zernio-dev/madison'),
    'studio': ('volktra-editor-main', 'o-dev-oculto/volktra-editor'),
}


def git(repo, *args):
    return subprocess.run(['git', '-C', str(repo), *args], env=ENV, check=True,
                          capture_output=True).stdout


def tree(repo, revision):
    entries = {}
    for entry in git(repo, 'ls-tree', '-r', '-z', revision).split(b'\0'):
        if entry:
            metadata, path = entry.split(b'\t', 1)
            mode, kind, oid = metadata.decode('ascii').split()
            entries[path.decode('utf-8')] = (mode, kind, oid)
    return entries


baseline = json.loads((ROOT / 'docs/fase-001/evidencias/baseline-files.json').read_text('utf-8-sig'))['files']
assert len(baseline) == 3505
for item in baseline:
    assert hashlib.sha256((ROOT / item['path']).read_bytes()).hexdigest() == item['sha256'], item['path']

results = []
for name, (local_root, remote) in MODULES.items():
    repo = LOCAL / f'{name}.git'
    head = git(repo, 'rev-parse', 'HEAD').decode().strip()
    assert git(repo, 'rev-parse', '--is-shallow-repository').strip() == b'false'
    git(repo, 'fsck', '--full', '--no-reflogs')
    local = {}
    for item in baseline:
        if item['path'].startswith(local_root + '/'):
            data = (ROOT / item['path']).read_bytes()
            oid = hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()
            local[item['path'][len(local_root)+1:]] = (oid, item['sha256'])
    commits = git(repo, 'rev-list', '--all').decode().splitlines()
    best = None
    exact = []
    for commit in [head, *(c for c in commits if c != head)]:
        remote_tree = tree(repo, commit)
        equal = sum(remote_tree.get(path, (None, None, None))[2] == oid for path, (oid, _) in local.items())
        distance = len(set(local) | set(remote_tree)) - equal
        if best is None or distance < best[0]:
            best = (distance, commit, remote_tree)
        if not distance:
            exact.append(commit)
    _, chosen, remote_tree = best
    rows = []
    for path in sorted(set(local) | set(remote_tree)):
        left = local.get(path)
        right = remote_tree.get(path)
        state = 'igual' if left and right and left[0] == right[2] else 'diferente' if left and right else 'só-local' if left else 'só-remoto'
        rows.append({'path': path, 'status': state, 'localSha256': left[1] if left else None,
                     'localGitBlob': left[0] if left else None, 'remoteGitEntry': right})
    counts = {state: sum(r['status'] == state for r in rows) for state in ['igual', 'diferente', 'só-local', 'só-remoto']}
    bundle = LOCAL / f'{name}.trees.bundle'
    if not bundle.exists():
        git(repo, 'bundle', 'create', '--version=3', str(bundle), '--all', '--filter=blob:none')
    git(repo, 'bundle', 'verify', str(bundle))
    refs = git(repo, 'for-each-ref', '--format=%(refname) %(objectname)').decode().splitlines()
    result = {'module': name, 'origin': f'https://github.com/{remote}', 'remoteHead': head,
              'comparedCommit': chosen, 'comparedTree': git(repo, 'rev-parse', f'{chosen}^{{tree}}').decode().strip(),
              'exactMatches': exact, 'commitsExamined': len(commits), 'refs': refs, 'counts': counts,
              'bundle': bundle.name, 'bundleSha256': hashlib.sha256(bundle.read_bytes()).hexdigest(),
              'bundleScope': 'Commits, árvores e referências, sem conteúdo histórico dos blobs', 'files': rows}
    results.append(result)
    print(name, len(commits), chosen[:12], counts, flush=True)

(EVIDENCE / 'mp-003-provenance.json').write_text(json.dumps({'baselineVerified': len(baseline), 'modules': results},
    indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
