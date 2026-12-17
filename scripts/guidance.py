"""Render the AI guidance lines with the local Qwen3-TTS Base model (mlx-audio, Apple silicon).
Restore the model first: python3 scripts/speech-inputs.py guidance --fetch. The tool versions are in
scripts/inputs/guidance/README.md. Reference cuts come from the public NASA reels (see
scripts/inputs/guidance/takes.json and the Launch cut below). Nothing leaves the machine.

Usage: guidance.py --reels DIR --out DIR [--salt N] line ...
Each take is trimmed to its speech, levelled as scripts/recordings.py does, and encoded as 64 kbit/s MP3.
The seed is crc32(line + role + salt), so a take can be made again.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import zlib

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RATE = 24000
# Sampling settings of the first 49 takes (scripts/inputs/guidance/takes.json).
SETTINGS = dict(temperature=.65, top_p=.91, repetition_penalty=1.075, max_tokens=145)
# The launch commentator: public affairs at about T+1 minute, 10.6 s, no other voice.
LAUNCH = dict(reel='a11_0000000', start=84.1, end=94.8,
              transcript='Downrange one mile, altitude three, four miles now. Velocity 2,195 feet per second.')


def references():
    cuts = json.loads((ROOT / 'scripts/inputs/guidance/takes.json').read_text())['referenceCuts']
    cuts['Launch'] = LAUNCH
    cuts['Test conductor'] = LAUNCH
    return cuts


def cut_wav(reels, spec, path):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(spec['start']), '-t', str(spec['end'] - spec['start']),
                    '-i', str(reels / (spec['reel'] + '.mp3')), '-ac', '1', '-ar', str(RATE), str(path)], check=True)


def trim(audio):
    mask = np.flatnonzero(abs(audio) > max(.004, abs(audio).max() * .022))
    return audio[max(0, mask[0] - int(.072 * RATE)):mask[-1] + int(.145 * RATE)]


def level(sig):
    sig = sig - sig.mean()
    ramp = np.sin(np.linspace(0, np.pi / 2, 200)) ** 2
    sig[:200] *= ramp
    sig[-200:] *= ramp[::-1]
    rms = np.sqrt(np.mean(sig * sig))
    return (sig * min(np.float32(.86) / max(abs(sig)), np.float32(.115) / rms)).astype('<f4')


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--reels', type=Path, required=True)
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--salt', default='')
    ap.add_argument('lines', nargs='+')
    args = ap.parse_args()
    import mlx.core as mx
    from mlx_audio.tts.utils import load_model
    model = load_model(str(ROOT / '.source/guide/qwen17'))
    radio = json.loads((ROOT / 'src/data/radio.json').read_text())
    # Further wordings of a call (src/data/variants.json) are the lines line-2, line-3 and so on.
    for key, words in json.loads((ROOT / 'src/data/variants.json').read_text()).items():
        for n, text in enumerate(words[1:], 2):
            radio[f'{key}-{n}'] = [radio[key][0], text]
    refs = references()
    args.out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        wavs = {}
        for line in args.lines:
            role, text = radio[line]
            if role not in wavs:
                wavs[role] = Path(folder) / (role.replace(' ', '_') + '.wav')
                cut_wav(args.reels, refs[role], wavs[role])
            seed = zlib.crc32((line + role + args.salt).encode()) & 0xffffffff
            mx.random.seed(seed)
            parts = [np.array(r.audio, dtype=np.float32) for r in model.generate(
                text=text, ref_audio=str(wavs[role]), ref_text=refs[role]['transcript'], lang_code='english', **SETTINGS)]
            pcm = level(trim(np.concatenate(parts)))
            target = args.out / (line + '.mp3')
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                            '-b:a', '64k', '-metadata', 'title=AI-generated guidance · ' + line,
                            '-metadata', 'artist=Synthetic flight crew',
                            '-metadata', 'comment=Game dialogue. This is a Qwen3-TTS recreation, not an Apollo recording.',
                            str(target)], check=True, input=pcm.tobytes())
            print(line, role, seed, round(len(pcm) / RATE, 2), flush=True)


if __name__ == '__main__':
    main()
