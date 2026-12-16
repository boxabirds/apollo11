# Rebuilding Apollo assets

A normal `npm run build` uses the committed game assets, music and source code. It works offline once npm dependencies are installed. No files from `.source/`, an earlier `.local/` or the portable ZIP are required. Run any optional regeneration commands below from the repository root. They can change tracked outputs.

## Local source material

| Files in this directory | Purpose | Regeneration |
| --- | --- | --- |
| `body/` | Rajagopal model, two marker trials, motion data and [source notes](body/README.txt) from [OpenSim models at d9b05d4](https://github.com/opensim-org/opensim-models/tree/d9b05d470b1a481c222372c85b75772faf8f7792) | `python3 scripts/anatomy.py` with NumPy |
| `ephemeris/` | Four original JPL Horizons responses for the Earth, Moon and Sun | `node scripts/horizons.mjs` and `node scripts/moon-motion.mjs` |
| `world/blue-marble.jpg` | NASA July Blue Marble Next Generation topography, 21,600 × 10,800 | `node scripts/earth.mjs` with GDAL and cwebp. Allow 700 MB of temporary space. |
| `world/*-utm.jpg` | USGS Cape launch pad and coast imagery in UTM zone 17N | `node scripts/cape.mjs` with GDAL |
| `world/clouds/*.jpg` | Four scenes of cloud, 526 km square at 250 m per pixel, from VIIRS on Suomi NPP (corrected reflectance, true colour): `cumulus` 12° S 115° W on 16 July 2021, `broken` 33° N 45° W on 20 January 2022, `closed` 21° S 82° W on 16 July 2021, `fibres` 8° N 140° E on 5 February 2020. Requested without a login from [NASA’s Global Imagery Browse Services](https://nasa-gibs.github.io/gibs-api-docs/) (GIBS), part of NASA’s Earth Science Data and Information System. Its documentation states no licence. It refers to NASA’s policy of full and open data sharing and asks for this acknowledgement. | `uv run --with numpy --with scipy --with pillow python scripts/cloud-tiles.py` writes `public/assets/world/cloud-tiles.webp`. Add `--fetch` to download the scenes again. |
| `world/tranquility.tif` | Lossless 1,024 × 1,024 crop of NAC_DTM_APOLLO11.TIF. The first sample is column 1017, row 8014, counting from zero. | `node scripts/terrain.mjs` with GDAL |
| `world/lroc8.tif` and `world/ldem.tif` | Losslessly compressed global lunar image and elevations | See lunar surveys below |
| `guidance/` | The 49 selected synthetic game masters and eight synthetic comparison takes in lossless mono FLAC. [Take metadata](guidance/takes.json) records the original prompts, roles, edit points and reference reel cuts. [Reaction metadata](guidance/reactions.json) identifies the three shipped reaction clips. | Use the masters directly when editing sound. Edit points count 24 kHz samples from zero, excluding the end sample. See [audio provenance](../../docs/audit/voices.md). |

The flight reads the final intercom, synthetic dialogue, historical audio and comparison clips in [public/assets/radio](../../public/assets/radio/) and [public/listen](../../public/listen/). These files are versioned independently of the tools that created them.

## Large upstream inputs

The following operations need internet after a cache cleanup. Versioned identifiers and SHA-256 digests live in Git. The large downloads are external and their availability depends on the upstream services. Restore only the set needed for the task.

- **Lunar surveys.** `node scripts/selene.mjs` restores 164 SLDEM and LROC PDS byte ranges to `.source/moon/`, approximately 448 MiB. The [request code](../selene.mjs) pins the product names and ranges. Each response must match [its digest](lunar-swaths.json). Run `node scripts/selene.mjs --check` to verify the cache offline before `node scripts/moon.mjs` and `node scripts/reflectance.mjs`.
- **Archival recordings.** `python3 scripts/recordings.py --fetch` restores and verifies the 20 source reels for the 48 game cuts using [the reel digests](../../docs/audit/recordings.sha256). Supply one or more cue IDs to limit downloads. Python, NumPy, FFmpeg and curl are required. Only `--write` replaces game audio. The extra recovery reference is identified separately in `guidance/takes.json`.
- **Speech tools.** `python3 scripts/speech-inputs.py intercom --fetch` restores the Pocket TTS files for [dialogue.py](../dialogue.py). Substitute `guidance` for the Qwen model files or `kokoro` for the legacy voice files. Omit `--fetch` for local verification. [The manifest](speech-models.json) lists the revision or release URL, byte count and SHA-256 for each file. Model files alone do not recreate the original rendering environment. Use the saved takes for exact playback.

## Verification on 16 December 2026

Regenerating the motion, ephemeris and world data in a separate directory produced 61 byte-identical files. All 448 intercom working copies matched their committed MP3s. The 57 FLAC masters decoded to the exact PCM of their source WAVs. The historical reel check matched 25 cuts byte for byte and the other 23 by waveform correlation of at least 0.998. All 164 cached lunar ranges and 39 speech files passed their digest checks before removal. Only a small speech file was downloaded again to smoke-test restoration.
