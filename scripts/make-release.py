#!/usr/bin/env python3
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import json
import subprocess

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / 'mcp-app-server/package.json').read_text())['version']
PREFIX = 'mcp-app-server/vendor/drawio-webapp'
OUTPUT = ROOT.parent / f'drawio-mcp-editor-snapshot-{VERSION}.zip'

tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')
folder = 'drawio-mcp-editor'
with ZipFile(OUTPUT, 'w', ZIP_DEFLATED, compresslevel=6) as archive:
    for name in tracked:
        if name and not name.startswith(PREFIX + '/') and 'node_modules' not in Path(name).parts:
            archive.write(ROOT / name, f'{folder}/{name}')
digest = hashlib.sha256()
with OUTPUT.open('rb') as stream:
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        digest.update(chunk)
OUTPUT.with_suffix('.zip.sha256').write_text(f'{digest.hexdigest()}  {OUTPUT.name}\n')
print(OUTPUT)
