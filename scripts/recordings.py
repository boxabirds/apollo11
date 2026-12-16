"""Recover the mission excerpts from the NASA reels in archive.json.

Run with Python 3, NumPy and ffmpeg. Default mode compares the encoded
audio to the local reels without writing to public/. Use --fetch to
resume missing reels and --write to rebuild the selected archive clips.
"""
import argparse
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
REELS = ROOT / '.source/mission-audio'
OUT = ROOT / 'public/assets/radio/archive'
CUTS = json.loads((ROOT / 'src/data/archive.json').read_text())
RATE = 24000


def obtain(name, folder, fetch):
    source = folder / (name + '.mp3')
    if source.is_file():
        return source
    if not fetch:
        raise FileNotFoundError(f'{source} is missing. Use --fetch to resume downloads.')
    folder.mkdir(parents=True, exist_ok=True)
    section = 'alsj/a11/' if name.startswith('a11a') else 'afj/ap11fj/audio/'
    url = 'https://www.apollojournals.org/' + section + source.name
    pending = source.with_suffix('.part')
    subprocess.run(['curl', '--fail', '--location', '--continue-at', '-',
                    '--retry', '6', '--retry-all-errors', '--connect-timeout', '10',
                    '--speed-time', '15', '--speed-limit', '1400',
                    '--output', str(pending), url], check=True)
    os.replace(pending, source)
    return source


def decode(filename, offset=None, duration=None):
    seek = [] if offset is None else ['-ss', str(offset), '-t', str(duration)]
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', *seek, '-i', str(filename),
                                   '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'])
    return np.frombuffer(raw, dtype='<f4')


def cut(reel, spec):
    start, end = spec['start'], spec['end']
    sig = decode(reel, start, end - start).copy()
    if abs(len(sig) / RATE - (end - start)) > 0.015:
        raise ValueError(f'Unexpected reel duration in {reel}')
    if 'pause' in spec:
        left, right = [round((t - start) * RATE) for t in spec['pause']]
        if not 300 <= left < right <= len(sig) - 300:
            raise ValueError('Pause crosses the cut boundary')
        sig[left-300:left] *= np.linspace(1, 0, 300)
        sig[right:right+300] *= np.linspace(0, 1, 300)
        sig = np.r_[sig[:left], sig[right:]]
    sig -= sig.mean()
    ramp = np.sin(np.linspace(0, np.pi/2, 200))**2
    sig[:200] *= ramp
    sig[-200:] *= ramp[::-1]
    rms = np.sqrt(np.mean(sig * sig))
    if not np.isfinite(rms) or rms < 1e-6:
        raise ValueError('Missing audio')
    # Keep the scale calculation in float32 on both NumPy 1 and 2.
    sig *= min(np.float32(.86) / max(abs(sig)), np.float32(.115) / rms)
    return sig


def render(path, label, spec, pcm):
    annotation = (spec['met'] + ' · ' + spec['reel'] + ' '
                  + str(spec['start']) + '–' + str(spec['end']) + ' s')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ar', str(RATE), '-ac', '1',
                    '-f', 'f32le', '-i', '-', '-ar', str(RATE), '-b:a', '64k',
                    '-metadata', 'title=NASA Apollo 11 · ' + label,
                    '-metadata', 'artist=' + spec['voice'],
                    '-metadata', 'comment=' + annotation, str(path)],
                   check=True, input=pcm.tobytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch', action='store_true', help='Resume missing source reels')
    parser.add_argument('--write', action='store_true', help='Replace game archive files after checking all cuts')
    parser.add_argument('--reels', type=Path, default=REELS)
    parser.add_argument('keys', nargs='*', help='Cue IDs from src/data/archive.json (default all)')
    args = parser.parse_args()
    selected = args.keys or list(CUTS)
    for key in selected:
        if key not in CUTS:
            parser.error(f'Unknown key {key}')
    exact, checked, digests = 0, 0, {}
    recorded = (ROOT / 'docs/audit/recordings.sha256').read_text().splitlines()
    expected = {name: code for code, name in (row.split() for row in recorded)}
    with TemporaryDirectory(dir=ROOT) as folder:
        for key in selected:
            spec = CUTS[key]
            reel = obtain(spec['reel'], args.reels, args.fetch)
            if reel not in digests:
                digests[reel] = hashlib.sha256(reel.read_bytes()).hexdigest()
                if expected.get(reel.name) != digests[reel]:
                    print(f'Updated source file {reel.name}. Verify the cue times before release.')
            name = key + '.mp3'
            staged = Path(folder) / name
            data = cut(reel, spec)
            render(staged, key, spec, data)
            if not args.write:
                target = OUT / name
                if target.read_bytes() == staged.read_bytes():
                    exact += 1
                else:
                    # Different encoders or ID3 tags need not be byte-identical.
                    a, b = decode(staged), decode(target)
                    if abs(len(a) - len(b)) > 2:
                        raise ValueError(f'Duration mismatch for {key}')
                    n = min(len(a), len(b))
                    similarity = np.corrcoef(a[:n], b[:n])[0, 1]
                    if not np.isfinite(similarity) or similarity < 0.998:
                        raise ValueError(f'Waveform mismatch for {key} ({similarity:.6f})')
                    print(f'{key} waveform correlation {similarity:.6f}')
            checked += 1
        if args.write:
            OUT.mkdir(parents=True, exist_ok=True)
            for key in selected:
                name = key + '.mp3'
                os.replace(Path(folder) / name, OUT / name)
    for reel, digest in sorted(digests.items()):
        print(digest, reel.name)
    print(f'{checked} cuts from {len(digests)} reels', 'rebuilt' if args.write else f'verified ({exact} byte identical)')


if __name__ == '__main__':
    main()
