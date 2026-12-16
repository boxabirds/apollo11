"""Optional build step. Render original crew dialogue with local Kokoro-82M."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from kokoro_onnx import Kokoro
base=Path(__file__).resolve().parent.parent
voice={'CMP':'am_michael','LMP':'am_echo','Houston':'am_eric','Launch':'am_onyx'}
model=Kokoro(str(base/'.source/kokoro.onnx'),str(base/'.source/voices.bin'))
for key,(who,line) in json.loads((base/'src/data/radio.json').read_text()).items():
    path=base/f'public/assets/radio/{key}.mp3'
    if path.exists() and key not in sys.argv:continue
    samples,sr=model.create(line,voice=voice[who],speed=0.97 if key=='count' else 1.08,lang='en-us')
    if key=='count':
        parts=[]
        for word in line[:-1].split(', '):
            block,_=model.create(word+'.',voice=voice[who],speed=1.1,lang='en-us')
            samples0=np.zeros(sr,dtype=np.float32)
            samples0[:min(sr,len(block))]=block[:sr]
            parts.append(samples0)
        samples=np.concatenate(parts)
    samples=np.asarray(samples,dtype=np.float32)*(.85/max(.2,np.max(np.abs(samples))))
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-ar','22050','-b:a','48k',str(path)],input=samples.tobytes(),check=True)
    print(key,round(len(samples)/sr,2),flush=True)
