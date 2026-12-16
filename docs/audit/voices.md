# Mission audio and the transcript

[Listen to the four comparisons](http://127.0.0.1:4197/listen.html) · [Open the game](http://127.0.0.1:4197/) · [Radio selection](../../src/sound/missionVoices.ts)

## Which words are historical?

The first implementation used short, event-triggered dialogue. A player can retry a docking attempt, cross a threshold early, skip a coast or steer outside the flown path. A continuous tape can announce success during a failed approach. Extra game hints also have no equivalent on the flight recording. Those are the reasons the game initially departed from the air-to-ground transcript.

The speaker menu offers three combinations. A fresh installation enables both authentic voices and AI guidance.

| Setting | Historical events with a matching clip | Extra guidance |
| --- | --- | --- |
| Authentic mission voices off | Scripted game lines, locally rendered with Pocket TTS | Scripted game lines |
| Authentic mission voices | Recorded calls, labeled **Tape** | Written guide captions |
| Authentic mission voices and AI voices for game guidance | The same recorded calls | Optional, explicitly labeled **AI** recreations of the crew roles |

[The index](../../src/data/archive.json) contains 73 recorded excerpts from 24 reels, from the countdown through the recovery calls after splashdown. Each carries the reel, cut times, speaker identification, ground elapsed time and a reading of the words. Some have background chatter, overlapping voices or an uncertain syllable. The bracketed article in the first-step caption records the transcription uncertainty. The landing exchange plays successive calls from Aldrin, Armstrong and Duke. The game cues these to the player's landing. Actual mission times are retained on the source links. Long stretches of radio traffic are omitted.

[The guidance list](../../src/data/guidance.json) holds 44 extra game cues aligned to the [game script](../../src/data/radio.json). Five cues that once had a recreation now have a tape instead (`maxq`, `rise`, `rejoin`, `inverted`, `water`), and the recreations were removed. Four script keys have no recreation. With historical audio on they resolve to guide text if called. The AI badge remains visible even if radio captions are disabled. A muted or unavailable guidance recording can still produce a guide caption.

Press **I** during flight and scroll to **Radio log**. The first time is the simulated event time. A linked GET points to the historical cut. An interrupted transmission does not add the rest of a queued conversation. The game stores the source IDs as each call is delivered. Skipped events and older saves with no source IDs show **Flight cue**. Changing the sound options no longer rewrites the previous entries.

## What you hear on a jump

The **first jump** plays a real laugh only if you turn on “Replay the hatch laugh on the first jump” in Settings. It is off by default, because Armstrong laughed at the hatch, not on a jump. Aldrin joked about leaving the hatch unlocked as he came out of Eagle. The [Lunar Surface Journal at GET 109:41:53](https://www.apollojournals.org/alsj/a11/a11.step.html#1094153) identifies Armstrong laughing, as does [NASA’s technical air-to-ground transcript](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11transcript_tec.html) at 04 days 13 hours 41 minutes 53 seconds. [Listen to the cut](https://www.apollojournals.org/alsj/a11/a11a1091545-1101226.mp3#t=1565.594,1566.32) from 1,565.594 to 1,566.320 seconds on the Public Affairs reel. The [documented jumps around 109:44:28–109:44:55](https://www.apollojournals.org/alsj/a11/a11.step.html#1094428) fall in a gap between calls. The available audio gives no evidence of a cheer then.

The game labels this 726 ms excerpt **Tape replay · Armstrong**. If interrupted commentary resumes, the radio immediately shows the current words and retains the earlier source underneath for the balance of 2.15 seconds. This source remains visible with captions off. The log records the player's takeoff time separately from the original laugh's GET. Turning off authentic voices disables this replay and the three short AI reactions.

On the **second jump** the pilot has a scripted comment. With authentic voices on and AI guidance off it is text only. With both options on, later jumps can play **AI · CDR**. The three local clips are a “Woo!” on jump 3 (767 ms), a chuckle on 5 (693 ms) and a “Whoa!” on 8 (575 ms). The pattern repeats every nine jumps. The local Qwen3-TTS process used the commander reference at 541.15–550.62 seconds on the same reel. The files and their MP3 tags identify the results as synthetic. These short sounds are separate from the 49 guidance lines.

The [mixer](../../src/audio.ts) prepares each clip during crouch. A missing reaction, a decode finishing more than 400 ms after takeoff or an urgent call makes the reaction yield. Only the first replay can pause ordinary speech. It preserves the keyed audio buffer and sample offset, fades down over 9 ms and starts the laugh after 13 ms. The final 115 ms of a call is protected. The music continues on the same source. Later remarks yield to a busy channel, and short reactions are spaced at least four audio seconds apart. A seek, mute or reload cannot replay a previous jump. **Test radio** parks speech while it plays the preview and discards an interrupted reaction.

## Tapes added after the audit

The [realism audit](../reports/20261216-realism-audit.md) found calls that were invented, missing or heard at the wrong moment. Twenty-five recordings were added for them (1.2 MB). The [page for listening](tapes-to-hear.md) lists each file with its reel and times. Nobody has listened to them yet. Each was checked by speech recognition (Whisper large-v3, with Whisper medium as a second opinion for the doubtful ones) on the finished cut and on the same reel widened by 1.2 s each way. A cut stays only if the words match the transcript and no word crosses a boundary.

- Twenty calls exist only as tapes: `clock`, `towerClear`, `staging`, `skirt`, `visual`, `goStaging`, `seco`, `separated`, `wings`, `alarm1201`, `dust`, `abortStage`, `desolation`, `president`, `honor`, `arrays`, `aria`, `dsky`, `hornet`, `feet1500`. With authentic voices off the game says nothing for them, because the scripted fallback would be an invented sentence.
- Five tapes replace a scripted line that was wrong or never called: `maxq` (the public affairs comment, not a Houston call to the crew), `rise` (Houston's clearance for takeoff, never called before), `rejoin` (Collins's remark after the hard dock), `inverted` (Swim 1 reporting stable 2) and `water` (the stable 1 report). The scripted line stays for flights without tapes.
- Each call plays at its recorded second, once, at any pace and after a restore. The tests cover this. The final climb count (`abortStage`) is the last five seconds of the count because the game ignites the engine as the player presses launch. The clearance (`rise`) is spoken when the ascent checks begin, because the game skips the twelve hours between.
- Where the game compresses time so that two calls would collide, one is chosen. At the launch press the count wins over Houston's clearance. Aldrin's "40 feet" call plays alone, because the next real calls ("30 feet", "20 feet") overlap Duke's "30 seconds" and the touchdown.
- Left out because the words could not be confirmed: Armstrong's "Sep complete" (3:17:06), his "P64" (102:41:35, under the public affairs commentary), Aldrin's "24, 25, 26, throttle up" (102:33:25), the Splashdown call (195:18:18), Armstrong's reading of the splashdown point (195:12:31) and his reply to Hornet, and the second half of Aldrin's drift call (102:45:25, "20 feet, down a half"). No audio exists for Collins's "Burn! A good one." or the crew's talk about craters at 076:05, which are onboard-only. No audio of the pad dialogue matches the two boarding lines.

## Recordings and recreated voices

- Tape sources are the [Apollo 11 Flight Journal](https://www.apollojournals.org/afj/ap11fj/index.html) and [Lunar Surface Journal](https://www.apollojournals.org/alsj/a11/a11.html). The latter includes [surface audio](https://www.apollojournals.org/alsj/a11/a11.step.html) and material credited to the Honeysuckle Creek recording work of Colin Mackellar. See the journals for their full source and contributor credits.
- The source cuts are decoded to mono 24 kHz PCM. The export removes DC, fades the first and last 200 samples, bounds peak and RMS level, and encodes 64 kbit/s MP3. A 5.39 s gap in the laser-reflector report is omitted. Its cut boundaries are recorded in the index. No additional radio distortion is applied to the speech.
- The optional [Quindar tones](https://www.apollojournals.org/alsj/quindar.html) model ground-loop keying. [The mixer](../../src/sound/quindar.ts) uses a 250 ms, 2,525 Hz start and a 250 ms, 2,475 Hz release around selected ground calls. These are added for the listener. Crew speech and the public affairs countdown do not receive that pair. The tone edges are tapered to avoid speaker clicks. Loss of the ground signal drops queued uplinks while the onboard intercom can continue.
- The comparison player has four independent takes per speaker. A is a recorded excerpt. B is a generated reading of the same text. C is an audition of additional game guidance. D is the Pocket TTS intercom reading. Use **Play both**, the individual buttons or keys 1–4. The [McCandless comparison](http://127.0.0.1:4197/listen.html#capcom) retains the accepted delivery of “over”. Historical flight mode uses the recording for this clearance.
- Recreation auditions and guidance were rendered locally on Apple silicon with the Qwen3-TTS 12 Hz 1.7B Base model in 8-bit form. They use the book project's local MLX workflow. Playback needs no ML service, reference library, remote machine or Internet connection. The clips are identified as synthetic in the comparison UI and in audio metadata. No affiliation or endorsement is implied. Release and publicity clearances have not been established. See [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/) before distributing the package externally.

## Reproduce the checks

Run in the repository root. The first command compares against the original local source reels. Add `--fetch` to resume any missing source downloads. Use `--write` only to rebuild the archive from those sources. The checks do not synthesize voices.

```sh
python3 scripts/recordings.py
node --import tsx --test tests/voices.test.ts
node scripts/check-jump-audio.mjs http://127.0.0.1:4197/
node scripts/check-voices.mjs http://127.0.0.1:4197/
node scripts/check-listen.mjs http://127.0.0.1:4197/listen.html
node scripts/check-sound.mjs http://127.0.0.1:4197/
```

In the 16 December offline Chrome check the laugh interrupted the powder description and the original audio buffer resumed at 0.817 s on desktop. Both 320 × 568 and 568 × 320 touch emulations resumed at 0.887 s. These offsets depend on the timing of the jump. The score kept the same playing source. Attribution remained visible for 2.15–2.20 s, including the run with captions off. The test also covers slow, cancelled and failed decodes, protected first-step audio, a second leap during the resumed call, sound checks, zero volume, mute, rewind and reload. Phone checks use browser emulation on a Mac.

On 16 December, Python 3.11.11, NumPy 2.4.6 and ffmpeg 7.1.1 on a second Mac verified **73 recordings** from the 24 input reels. Seventy-two matched byte for byte. The laugh had decoded waveform correlation 1.000000 and matched byte for byte under NumPy 1.26.4. The [source digests](recordings.sha256) cover all 24 reels. Floating-point reductions and MP3 metadata may differ across installations. If hashes differ, the script checks duration and decoded waveform correlation. This establishes recording provenance. It does not certify every caption, the identity of a faint overlapping speaker or how closely any AI voice resembles a real person.
