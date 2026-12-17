"""Render original dialogue offline with the Pocket TTS ONNX reference implementation.
Use only public preset states. No encoder, reference audio or network at runtime.
See README for the optional build inputs. Usage: dialogue.py [line-id ...]
"""
import json
from pathlib import Path
import subprocess
import sys
import os
import zlib

import numpy as np
import onnxruntime as ort

root = Path(__file__).resolve().parent.parent
repo = root / '.source/ptts'
sys.path.insert(0, str(repo))
from pocket_tts_onnx import PocketTTSOnnx


class Presets(PocketTTSOnnx):
    def _load_models(self):
        opts = self._make_session_options()
        opts.intra_op_num_threads = 2
        for key in ('text_conditioner', 'flow_lm_main', 'flow_lm_flow', 'mimi_decoder'):
            path = self.bundle_dir / self._model_file(key)
            setattr(self, key, ort.InferenceSession(str(path), sess_options=opts, providers=self.providers))


def trim(audio, frequency):
    assert np.all(np.isfinite(audio))
    mask = np.flatnonzero(abs(audio) > max(.004, abs(audio).max() * .022))
    if not len(mask):
        raise ValueError("Empty take")
    return audio[max(0, mask[0]-int(.072*frequency)):mask[-1]+int(.145*frequency)]


def normalize(audio):
    return np.asarray(audio * min(0.88 / max(abs(audio).max(), .04),
                                  .122 / max(np.sqrt(np.mean(audio**2)), .003)), dtype='<f4')


# A retry for a take that speech recognition did not hear correctly: DIALOGUE_SALT=n changes the seed
# and writes to .source/takes-sn. The salts used are recorded in scripts/inputs/radio-seeds.json.
SALT = os.environ.get('DIALOGUE_SALT', '')


def render(model, line_id, who, line, target):
    rate = model.sample_rate
    state = repo / f'languages/{model.language}/embeddings/{who}.safetensors'
    np.random.seed(zlib.crc32((line_id+who+SALT).encode()) & 0xffffffff)
    if line_id == 'count':
        blocks = []
        for word in line[:-1].split(', '):
            spoken = trim(model.generate(text=word.capitalize()+'.', voice=state), rate)
            # All calls begin at the corresponding mission second.
            frame = np.zeros(rate, dtype=np.float32)
            frame[:min(rate, spoken.size)] = normalize(spoken[:rate])
            blocks.append(frame)
        audio = np.concatenate(blocks)
    else:
        audio = normalize(trim(model.generate(text=line, voice=state), rate))
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(rate),
                    '-ac','1','-i','-','-b:a','56k',str(target)],input=audio.tobytes(),check=True)
    print(line_id, who, round(len(audio)/rate, 2), flush=True)


if __name__ == '__main__':
    engine = Presets(models_dir=str(repo/'onnx'), device='cpu', temperature=.58, lsd_steps=3)
    lines = json.loads((root/'src/data/radio.json').read_text())
    # Further wordings of a call (src/data/variants.json): variant n is the take line-n, n from 2.
    for key, words in json.loads((root/'src/data/variants.json').read_text()).items():
        for n, text in enumerate(words[1:], 2):
            lines[f'{key}-{n}'] = [lines[key][0], text]
    casts = {
        'us': {'CDR':'javert','CMP':'george','LMP':'michael','Houston':'marius','Launch':'jean','Recovery':'jean','Public affairs':'jean'},
        'gb': {'CMP':'charles','LMP':'paul'},
        'ca': {'LMP':'azelma'},
        'de': {'LMP':'juergen'},
        'fr': {'LMP':'estelle'},
        'es': {'LMP':'lola'},
        'it': {'LMP':'giovanni'},
        'nl': {'LMP':'daan'},
        'pt': {'LMP':'rafael'},
    }
    for variant, roles in casts.items():
        for key, (role, script) in lines.items():
            out = root / f'.source/takes{"-s"+SALT if SALT else ""}/{variant}/{key}.mp3'
            if role not in roles or (len(sys.argv)>1 and key not in sys.argv[1:]):
                continue
            if len(sys.argv)==1 and out.exists():
                continue
            render(engine, key, roles[role], script, out)
