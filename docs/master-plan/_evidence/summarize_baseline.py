"""Resume logs do laboratório sem copiar seus dados ou mensagens de teste."""
import hashlib
import json
import re
from pathlib import Path
from xml.etree import ElementTree as ET

root = Path(__file__).resolve().parents[3]
lab = root / '.local-mp004'
evidence = Path(__file__).resolve().parent


def collect(path):
    data = path.read_bytes()
    content = re.sub(r'\x1b\[[0-9;]*m', '', data.decode('utf-8', 'replace'))
    totals = {}
    for key, value in re.findall(r'^ℹ (tests|pass|fail|skipped|cancelled) (\d+)', content, re.M):
        totals[key] = int(value)
    vitest = []
    for line in re.findall(r'^\s*Tests\s+(.+)$', content, re.M):
        values = {kind: int(value) for value, kind in re.findall(r'(\d+) (failed|passed|skipped)', line)}
        if values:
            vitest.append(values)
    filename = path.name
    return {'log': filename, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(),
            'nodeTotals': totals, 'vitestTotals': vitest,
            'vitestFiles': re.findall(r'^\s*Test Files\s+(.+)$', content, re.M),
            'nextCompileReported': 'Compiled successfully' in content,
            'nextBuildReportedRoutes': bool(re.search(r'Route \(app\)', content))}


originals = json.loads((root/'docs/fase-001/evidencias/baseline-files.json').read_text('utf-8-sig'))['files']
for item in originals:
    assert hashlib.sha256((root/item['path']).read_bytes()).hexdigest() == item['sha256'], item['path']
python = {}
for file in [lab/'klead.xml', lab/'oferta-async.xml']:
    suite = ET.parse(file).getroot().find('testsuite')
    counts = {key: int(suite.get(key, '0')) for key in ['tests','failures','errors','skipped']}
    counts['passed'] = counts['tests'] - counts['failures'] - counts['errors'] - counts['skipped']
    python[file.name] = counts
logs = [collect(path) for path in sorted(lab.glob('*.log'))]
result = {'task': 'MP-004', 'originalFilesVerified': len(originals), 'pythonJUnit': python,
          'platform': 'Windows', 'node': '24.13.0', 'rawLogsDirectory': '.local-mp004',
          'logs': logs, 'note': 'Sem totais de execução no log significa que não há conclusão contabilizável para essa tentativa.'}
(evidence/'mp-004-resultados.json').write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps(python, ensure_ascii=False))
for item in logs:
    if item['nodeTotals'] or item['vitestTotals']:
        print(item['log'], item['nodeTotals'] or item['vitestTotals'])
