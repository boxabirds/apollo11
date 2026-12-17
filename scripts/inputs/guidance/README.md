# Making the AI guidance takes again

Tool pins (installed on 17 December 2026 on an Apple M5 Max, Python 3.11.11): `mlx-audio==0.6.12`, `mlx==0.32.5`, `transformers==5.27.1`, `safetensors==0.8.0`, `numpy==2.4.6`. The full list is `requirements-lock.txt`. It was the current release of mlx-audio on that day. Model files: `guidance` in `../speech-models.json` (pinned revision and SHA-256), weights are safetensors, loaded from the local folder, no remote code.

```sh
python3 scripts/speech-inputs.py guidance --fetch
uv venv tts-env --python 3.11 && uv pip install --python tts-env/bin/python -r scripts/inputs/guidance/requirements-lock.txt
tts-env/bin/python scripts/guidance.py --reels <folder with the NASA reel mp3s> --out <folder> [--salt N] <line> ...
```

`scripts/guidance.py` clones a voice from one reference cut per role (`takes.json`, key `referenceCuts`). The Launch and Test conductor roles use a cut of the public affairs commentator, reel `a11_0000000`, 84.1 to 94.8 s ("Downrange one mile, altitude three, four miles now. Velocity 2,195 feet per second."). The sampling settings are those of the first 49 takes. The seed is crc32(line + role + salt).

The first 49 takes were made by an earlier workflow whose tool versions were not recorded. They had hand-chosen edit points, so takes made with `guidance.py` differ in method (automatic trimming, same level as `scripts/recordings.py`). The takes made on 17 December are in `takes-2026-12-17.json`. They were checked with Whisper large-v3 against their text. Nobody has listened.
