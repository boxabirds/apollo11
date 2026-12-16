# Mission audio and the transcript

[Listen to the four comparisons](http://127.0.0.1:4197/listen.html) · [Open the game](http://127.0.0.1:4197/) · [Radio selection](../../src/sound/missionVoices.ts)

## Which words are historical?

The first implementation used short, event-triggered dialogue. A player can retry a docking attempt, cross a threshold early, skip a coast or steer outside the flown path. A continuous tape can announce success during a failed approach. Extra game hints also have no equivalent on the flight recording. Those are the reasons the game initially departed from the air-to-ground transcript.

The speaker menu now offers three choices.

| Setting | Historical events with a matching clip | Extra guidance |
| --- | --- | --- |
| Default intercom | Scripted game lines, locally rendered with Pocket TTS | Scripted game lines |
| Authentic mission voices | Recorded calls, labeled **Tape** | Written guide captions |
| Authentic mission voices and AI voices for game guidance | The same recorded calls | Optional, explicitly labeled **AI** recreations of the crew roles |

[The index](../../src/data/archive.json) contains 47 recorded excerpts from 20 reels, from the countdown through drogue descent. Each carries the reel, cut times, speaker identification, ground elapsed time and a reading of the words. These are excerpts. Some have background chatter, overlapping voices or an uncertain syllable. The bracketed article in the first-step caption records the transcription uncertainty. The landing exchange plays successive calls from Aldrin, Armstrong and Duke. The game cues these to the player's landing. Actual mission times are retained on the source links. Long stretches of radio traffic are omitted.

[The guidance list](../../src/data/guidance.json) holds 49 extra game cues aligned to the [game script](../../src/data/radio.json). Four unused script keys have no recreation. With historical audio on they resolve to guide text if ever called. Generated guidance defaults off. When enabled, its source badge remains visible even if radio captions are disabled. A muted or unavailable guidance recording can still produce a guide caption.

Press **I** during flight and scroll to **Radio log**. The first time is the simulated event time. A linked GET points to the historical cut. An interrupted transmission does not add the rest of a queued conversation. The game stores the source IDs as each call is delivered. Skipped events and older saves with no source IDs show **Flight cue**. Changing the sound options no longer rewrites the previous entries.

## Recordings and recreated voices

- Tape sources are the [Apollo 11 Flight Journal](https://www.apollojournals.org/afj/ap11fj/index.html) and [Lunar Surface Journal](https://www.apollojournals.org/alsj/a11/a11.html). The latter includes [surface audio](https://www.apollojournals.org/alsj/a11/a11.step.html) and material credited to the Honeysuckle Creek recording work of Colin Mackellar. See the journals for their full source and contributor credits.
- The source cuts are decoded to mono 24 kHz PCM. The export removes DC, fades the first and last 200 samples, bounds peak and RMS level, and encodes 64 kbit/s MP3. A 5.39 s gap in the laser-reflector report is omitted. Its cut boundaries are recorded in the index. No additional radio distortion is applied to the speech.
- The optional [Quindar tones](https://www.apollojournals.org/alsj/quindar.html) model ground-loop keying. [The mixer](../../src/sound/quindar.ts) uses a 250 ms, 2,525 Hz start and a 250 ms, 2,475 Hz release around selected ground calls. These are added for the listener. Crew speech and the public affairs countdown do not receive that pair. The tone edges are tapered to avoid speaker clicks. Loss of the ground signal drops queued uplinks while the onboard intercom can continue.
- The comparison player has four independent takes per speaker. A is a recorded excerpt. B is a generated reading of the same text. C is an audition of additional game guidance. D is the default synthetic intercom reading. Use **Play both**, the individual buttons or keys 1–4. The [McCandless comparison](http://127.0.0.1:4197/listen.html#capcom) retains the accepted delivery of “over”. Historical flight mode uses the recording for this clearance.
- Recreation auditions and guidance were rendered locally on Apple silicon with the Qwen3-TTS 12 Hz 1.7B Base model in 8-bit form. They use the book project's local MLX workflow. Playback needs no ML service, reference library, remote machine or Internet connection. The clips are identified as synthetic in the comparison UI and in audio metadata. No affiliation or endorsement is implied. Release and publicity clearances have not been established. See [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/) before distributing the package externally.

## Reproduce the checks

Run in the repository root. The first command compares against the original local source reels. Add `--fetch` to resume any missing source downloads. Use `--write` only to rebuild the archive from those sources. The checks do not synthesize voices.

```sh
python3 scripts/recordings.py
node --import tsx --test tests/voices.test.ts
node scripts/check-voices.mjs http://127.0.0.1:4197/
node scripts/check-listen.mjs http://127.0.0.1:4197/listen.html
node scripts/check-sound.mjs http://127.0.0.1:4197/
```

On 16 December, Python 3.12.8, NumPy 2.5.5 and ffmpeg 7.1.1 reproduced all **47 files byte for byte**. The [source digests](recordings.sha256) cover the 20 input reels. Floating-point reductions and MP3 metadata may differ across installations. If hashes differ, the script checks duration and decoded waveform correlation and reports how many files matched exactly. This establishes recording provenance. It does not certify every caption, the identity of a faint overlapping speaker or how closely any AI voice resembles a real person.
