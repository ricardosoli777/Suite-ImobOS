"""Copia a referência verificada e executa comandos apenas no laboratório local."""
import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
LAB = ROOT / '.local-mp004'
APPS = {'klead': 'KLEAD-main/KLEAD-main', 'oferta': 'ofertaativa-main/ofertaativa-main',
        'dmflow': 'DmFlow-main/DmFlow-main', 'madison': 'madison-main/madison-main', 'studio': 'volktra-editor-main'}
BASELINE = json.loads((ROOT / 'docs/fase-001/evidencias/baseline-files.json').read_text('utf-8-sig'))['files']


def original_hashes(copy=False):
    for record in BASELINE:
        path = ROOT / record['path']
        content = path.read_bytes()
        if hashlib.sha256(content).hexdigest() != record['sha256']:
            raise RuntimeError(f'Original difere do inventário: {record["path"]}')
        if copy:
            for app, source in APPS.items():
                if record['path'].startswith(source + '/'):
                    target = LAB / app / path.relative_to(ROOT / source)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with target.open('xb') as output:
                        output.write(content)
                    break
    print(f'{len(BASELINE)} originais verificados', flush=True)


def run(app, phase, command):
    directory = (LAB / app).resolve()
    assert directory.is_relative_to(LAB.resolve())
    cwd = directory / {'klead': 'dashboard/backend', 'oferta': 'backend', 'klead-ui': 'dashboard/frontend'}.get(app, '')
    if app == 'klead-ui':
        cwd = LAB / 'klead/dashboard/frontend'
    if app.startswith('madison-'):
        package = app.removeprefix('madison-')
        group = 'apps' if package in {'cli','landing','scheduler','server','web'} else 'infra' if package == 'worker' else 'packages'
        cwd = LAB / 'madison' / group / package
    state = LAB / 'state' / app
    state.mkdir(parents=True, exist_ok=True)
    keys = {'SYSTEMROOT','WINDIR','PATH','PATHEXT','COMSPEC','SYSTEMDRIVE','PROGRAMFILES','PROGRAMFILES(X86)','OS','PROCESSOR_ARCHITECTURE'}
    env = {key: val for key, val in os.environ.items() if key.upper() in keys}
    for k in ['HOME','USERPROFILE','APPDATA','LOCALAPPDATA','TMP','TEMP','XDG_CACHE_HOME','XDG_CONFIG_HOME','XDG_DATA_HOME']:
        env[k] = str(state)
    env.update(CI='true', NODE_ENV='test', NEXT_TELEMETRY_DISABLED='1', PYTHONUTF8='1',
               NPM_CONFIG_CACHE=str(LAB/'npm-cache'), NPM_CONFIG_USERCONFIG=str(LAB/'empty.npmrc'),
               NPM_CONFIG_GLOBALCONFIG=str(LAB/'empty-global.npmrc'), NPM_CONFIG_AUDIT='false', NPM_CONFIG_FUND='false',
               UV_CACHE_DIR=str(LAB/'uv-cache'), UV_PYTHON_DOWNLOADS='never',
               PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD='1', PYTEST_DISABLE_PLUGIN_AUTOLOAD='1')
    command = [part.replace('{LAB}', str(LAB)).replace('{WORKSPACE}', str(ROOT)) for part in command]
    if not phase.startswith('install'):
        env['NODE_OPTIONS'] = '--require "'+(LAB/'loopback.cjs').as_posix()+'"'
        env['PYTHONPATH'] = str(LAB/'guard')
        if app == 'studio' and phase.startswith('suite-junction'):
            env['NODE_OPTIONS'] += ' --require "'+(LAB/'junction.cjs').as_posix()+'"'
        if app == 'dmflow' and phase == 'build-fonts':
            env['MP004_BUILD_FONTS'] = '1'
    env['PATH'] = str(LAB/'tooling/node_modules/.bin') + os.pathsep + env.get('PATH', '')
    if command[0].endswith('.cmd'):
        command = [env['COMSPEC'], '/d', '/c', subprocess.list2cmdline(command)]
    with (LAB / f'{app}-{phase}.log').open('wb') as log:
        process = subprocess.run(command, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
    print(app, phase, 'exit', process.returncode, flush=True)
    return process.returncode


if sys.argv[1] == 'prepare':
    LAB.mkdir(exist_ok=False)
    (LAB/'.gitignore').write_text('*\n', encoding='ascii')
    (LAB/'guard').mkdir()
    (LAB/'empty.npmrc').touch()
    (LAB/'empty-global.npmrc').touch()
    (LAB/'loopback.cjs').write_text('''const net = require('node:net');
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const [options] = net._normalizeArgs(args);
  const host = options.host || 'localhost';
  const font = process.env.MP004_BUILD_FONTS === '1' && ['fonts.googleapis.com', 'fonts.gstatic.com'].includes(host);
  if (!font && !options.path && !['localhost', '127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(host)) {
    throw new Error('MP-004: rede externa bloqueada');
  }
  return connect.apply(this, args);
};
''', encoding='utf-8')
    (LAB/'junction.cjs').write_text('''const fs = require('node:fs');
const path = require('node:path');
const symlink = fs.symlinkSync;
const state = path.join(__dirname, 'state', 'studio') + path.sep;
const modules = path.join(__dirname, 'studio', 'node_modules');
fs.symlinkSync = function (target, destination, type) {
  try { return symlink.apply(this, arguments); } catch (error) {
    if (error.code !== 'EPERM' || path.resolve(target) !== modules
        || !path.resolve(destination).startsWith(state) || path.basename(destination) !== 'node_modules'
        || type !== 'junction') throw error;
    fs.cpSync(target, destination, { recursive: true, verbatimSymlinks: false });
  }
};
''', encoding='utf-8')
    (LAB/'guard/sitecustomize.py').write_text('''import sys
def guard(event, args):
    if event == 'socket.connect' and isinstance(args[1], tuple):
        if args[1][0] not in ('localhost', '127.0.0.1', '::1', '::ffff:127.0.0.1'):
            raise OSError('MP-004: rede externa bloqueada')
sys.addaudithook(guard)
''', encoding='utf-8')
    original_hashes(copy=True)
elif sys.argv[1] == 'verify':
    original_hashes()
else:
    raise SystemExit(run(sys.argv[1], sys.argv[2], sys.argv[3:]))
