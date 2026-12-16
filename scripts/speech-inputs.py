"""Verify or restore one optional offline speech toolchain at a time.

Run 'python3 scripts/speech-inputs.py intercom --fetch' before rebuilding
the Pocket TTS takes. Without --fetch this only checks the local cache.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
CACHE = HERE.parent / '.source'
MODELS = json.loads((HERE / 'inputs/speech-models.json').read_text())


def matches(path, spec):
    if not path.is_file() or path.stat().st_size != spec['size']:
        return False
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest() == spec['sha256']


def stage(spec, fetch):
    path = CACHE / spec['file']
    if matches(path, spec):
        return
    if not fetch:
        raise SystemExit(f'Missing or modified {path}. Use --fetch to restore the pinned version.')
    path.parent.mkdir(exist_ok=True, parents=True)
    pending = path.with_suffix(path.suffix + '.part')
    if pending.exists() and pending.stat().st_size >= spec['size'] and not matches(pending, spec):
        pending.unlink()
    if not matches(pending, spec):
        print('Restoring', spec['file'], flush=True)
        subprocess.run(['curl', '--fail', '--location', '--silent', '--show-error',
                        '--retry', '4', '--retry-all-errors', '--connect-timeout', '10',
                        '--speed-time', '30', '--speed-limit', '1000', '--continue-at', '-',
                        '--output', str(pending), spec['url']], check=True)
    if not matches(pending, spec):
        raise SystemExit(f'Unexpected size or digest for {path.name}. Kept existing files untouched.')
    pending.replace(path)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('group', choices=MODELS)
    parser.add_argument('--fetch', action='store_true')
    args = parser.parse_args()
    group = MODELS[args.group]
    for entry in group:
        stage(entry, args.fetch)
    print(f'{args.group} verified {len(group)} files')
