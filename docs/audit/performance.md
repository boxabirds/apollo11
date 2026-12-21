# Continuous flight and rendering checks

The [offline flight check](../../scripts/check-flight.mjs) starts with an empty Chrome profile, waits for the service worker to verify the cache, disables networking and reloads. It uses the normal controls and adaptive mission time from boarding to recovery. It records the mission clock and animation frame intervals without jumping chapters. Page intervals include browser scheduling, simulation, rendering and presentation delays. A headless run cannot measure physical display scan-out.

## Present and photography

On 21 December 2026, headless Chrome on the M5 Max ran build `c7b86371cd35a50` from the offline cache. The browser used separate disposable profiles. A phone-sized viewport and emulated touch exercise the mobile interface. Physical phone behaviour and audio quality still require device checks.

The full **Present** run on `c7b86371cd35a50` lasted 50 min 27 s from the access arm to the final recovery frame. The separate Auto play setting was off when the menu opened. All 40 phases ran in order, including the two transfer charts, 13 surface jobs, both dockings and flotation after an inverted splashdown. There were no commands after starting, no holds, clock reversals, saves or browser errors. At the end the picture remained visible without an interactive mission report. Both score cues fired. The [flight check](../../scripts/check-flight.mjs) records game events and cannot judge the sound mix.

This run recorded 43,579 frame intervals at 2,560 × 1,664, with four antialiasing samples. The median interval was 66.7 ms and the 95th percentile was 133.3 ms. The average was 14.4 frames/s. The machine was also running CPU tests, so this is a continuity check under load. The surface took 28 min 13 s. Eagle touched down at T+102:45:40 with a vertical velocity of −0.51 m/s. The recovery sequence began at T+195:18:35.

- [Both transfer charts](../../scripts/check-presentation.mjs) kept the flight path and hid the interactive controls. Visible orange pixels increased from 1,334 to 1,971 outbound and 486 to 1,315 inbound. The speed multiplier crossed intermediate opacity values on the way back to zero. The clock appears on entry and for four viewing seconds at the Director’s key events. Esc and touch hold both paused, resumed, then returned to an unchanged saved mission.
- [Time links](../../scripts/check-presentation-time.mjs) opened at T+102:45:32.125, T−000:00:04, T+109:24:13 and T+045:00:00. The copied link reproduced the paused mission time to a millisecond. The manual copy fallback and rejection of an out-of-range time also passed. The link identifies a point in the guided flight. It cannot reproduce a player’s free walk, camera position or decisions.
- [Photo mode](../../scripts/check-photo.mjs) paused the mission and rendered from the original eye at the native pixel dimensions. Chrome downloaded 1,440 × 880 and 780 × 1,688 PNGs. Both matched the bare canvas exactly, including a repeat after a pan, zoom, roll and reset with the guide grid on. We checked a cockpit capture and the return to normal flight, a previously paused flight and a paused presentation. The exported image omits interface layers such as the navigation chart.
- [Boot inspection](../../scripts/check-overshoe.mjs) checked the separate Learn model and the heel, toe and cuff framing in Present. See the [suit and motion tests](suits.md#lunar-overshoes).

Build `b30a2b327869ea4` includes the final ankle and ladder changes. It passed all 1,181 automated tests. We repeated both transfer charts, the pause and fade checks, time links and local PNG downloads on that build. The separate boot check exercised the Learn controls and took photos at 15 mission times, from the crawl out to the climb back into Eagle. In the [60 Hz surface check](suits.md#check-the-fit) both crew completed the guided route without a detected crossing between the trouser cloth and the boots. The [boarding replay](../../scripts/check-boarding.mjs) reached cabin sealing after 94.40 simulated seconds on both desktop (1,895 samples) and touch emulation (1,894). The full launch-to-recovery timing above belongs to the earlier build.

### Moving stars

[The sky check](../../scripts/check-stars.mjs) pans across isolated catalogue stars in eighth-pixel increments over three horizontal pixels at fixed exposure. For each star it divides the range of the brightest pixel’s luminance by the mean peak. Here are medians for stars of visual magnitude 4 or brighter. The desktop subset contained 15 stars. The larger touch sample contained 29. Two frames with no camera motion matched at every tested scale.

| Internal render scale | Desktop before | Desktop after | Emulated touch after |
| --- | ---: | ---: | ---: |
| 100% | 24.1% | 0.7% | 1.9% |
| 76% | 15.7% | 5.7% | 6.4% |
| 54% | 15.9% | 1.6% | 3.9% |

A compact profile distributes the light over neighbouring samples. The post pass recognises stellar pixels and avoids shifting energy between them with edge smoothing and dithering. The trade-off is a slightly softer peak. Resampling at reduced resolution and the limited number of display levels for faint stars still permit small variations.

Run one headless Chrome at a time on `quintus` against port 4197. The final command uses **Present** from the home screen with the separate Auto play setting off.

```sh
node scripts/check-presentation.mjs
node scripts/check-presentation-time.mjs
node scripts/check-overshoe.mjs
node --import tsx scripts/check-boarding.mjs http://127.0.0.1:4197/
node scripts/check-photo.mjs
node scripts/check-stars.mjs
TOUCH=1 SIZE=2 CHECK_DIR=artifacts/checks/starlight-touch node scripts/check-stars.mjs
PRESENT=1 QUIET=1 CHECK_DIR=artifacts/checks/present-flight node --import tsx scripts/check-flight.mjs
```

## Desktop

The Apple M2 has ten GPU cores and 16 GB of unified memory. Each desktop test uses a fullscreen 1280 × 832 CSS pixel viewport at device pixel ratio 2, with the game set to High. The checks require a fixed **2560 × 1664** output throughout. Four coverage samples per pixel resolve solid silhouettes. The atmosphere and other auxiliary buffers may have separate resolutions. The game remains usable without the timestamp-query feature used by the optional [profiler](../../scripts/profile-flight.mjs).

| Build | Seconds | Intervals | Mean fps | 99th percentile | Over 25 ms | Longest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 49de22e88d1aeb7 | 1,651.8 | 98,347 | 59.54 | 16.8 ms | 758 | 150.0 ms |
| 43e19f9029b5573 | 1,651.5 | 99,027 | 59.96 | 16.8 ms | 69 | 33.4 ms |

| Sequence | First run fps | Second run fps | Second run over 25 ms |
| --- | ---: | ---: | ---: |
| Access arm | 55.23 | 59.95 | 1 |
| Hatch | 57.05 | 55.07 | 6 |
| S-IC ascent | 56.48 | 60.00 | 0 |
| Lunar surface | 59.33 | 60.00 | 0 |
| Entry | 59.46 | 58.31 | 56 |
| Splashdown | 60.00 | 60.00 | 0 |

The second build skips geometry outside the view and evaluates the distant atmosphere on a smaller grid for large outputs. The [pixel comparison](../../scripts/check-visibility.mjs) switches each optimization off while holding the scene fixed. In 25 desktop views, the visibility change produced zero changed pixels. With atmosphere resampling, fewer than 1% of pixels differed by more than eight levels in any colour channel. [Lighting and scattering checks](lighting.md) cover the underlying optical approximation.

The measured average is close to the 60 Hz target. Some frames still take two refreshes, especially during the plasma phase. The second flight landed at −0.517 m/s, covered 294 m during the surface expedition and reached the ocean at 8.676 m/s. Manual canopy release at 1.45 s left the capsule upright.

## Entry refinement after the second flight

The renderer now integrates unobstructed plasma on a grid half as wide and half as high as the output. It uses 40 intervals and adds seven when looking roughly along the flow. The full-resolution pass retraces rays next to solid silhouettes, so the heat shield can still clip the glow. The flight model computes heating independently of this sampling choice.

The [readback test](../../scripts/check-visibility.mjs) compared 14 native-resolution views to a 128-interval reference. Across the views, peak image RMS error in 8-bit channel levels fell from 2.885 to 1.776. The largest share of pixels with an error above eight levels in any channel fell from 2.632% to 0.837%. The reference checks the [same radiation and wake approximation](cm-control.md#heating-and-the-visible-wake) at higher sampling density.

A separate quiet run on build `b4da86f0154af04` sampled 16 short entry windows from 8 to 395 seconds into entry. Each reached 60 fps, with no frame interval over 20 ms in the measured windows. Full-flight numbers above include other sources of frame jitter.

## Touch

A separate profile uses a 412 × 892 CSS pixel viewport at device pixel ratio 2 with mobile layout, touch events and adaptive quality. It leaves canopy release to the crew so the recovery test exercises the other outcome. The GPU remains the Mac’s. Physical phone speed, temperature, memory pressure and browser compatibility need separate measurement.

Build `43e19f9029b5573` completed the touch route in 1,685.8 s, recording 100,992 intervals at 59.91 fps. The 99th percentile was 16.8 ms. There were 146 intervals above 25 ms and one above 100 ms, with a maximum of 116.8 ms. This run included screenshot captures. The capsule rolled over, the parachutes released after 7.12 s and the pump started after 13.22 s. With accelerated recovery, 41.45 s of motion covered 452.95 s of mission time before stable flotation.

## Reproduction

From the project root, serve the built application locally. Give each test its own output folder. For timing runs, close other GPU-heavy software.

```sh
CHECK_DIR=artifacts/flight-native QUIET=1 node --import tsx scripts/check-flight.mjs http://127.0.0.1:4197/
CHECK_DIR=artifacts/flight-touch TOUCH=1 AUTOMATIC_RECOVERY=1 node --import tsx scripts/check-flight.mjs http://127.0.0.1:4197/
CHECK_DIR=artifacts/flight-auto AUTO_PLAY=1 QUIET=1 node --import tsx scripts/check-flight.mjs http://127.0.0.1:4197/
node scripts/check-visibility.mjs http://127.0.0.1:4197/
PLASMA=1 CHECK_DIR=artifacts/flight-plasma node scripts/check-visibility.mjs http://127.0.0.1:4197/
```

## 21 December 2026

Build `f77486cc63f8f0b` passed three continuous offline flights on quintus (Apple M5 Max, headless Chrome, fullscreen, Easy). Each began at the access arm and reached the report with all 40 phases in order and all 13 surface tasks complete. The 1,091 automated tests passed and all 1,521 offline files verified on both local origins. The [surface camera checks](surface-record.md#camera-motion-on-21-december) exercise the separate pilot and commander views.

| Input | Physical pixels | Commands | Elapsed | Intervals | Mean fps | Over 100 ms | Longest |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Keyboard | 2560 × 1664 | 24 | 3,200.56 s | 44,916 | 14.034 | 10,814 | 200.0 ms |
| Emulated touch | 824 × 1784 | 23 | 3,210.59 s | 45,038 | 14.028 | 10,926 | 150.1 ms |
| Auto play | 2560 × 1664 | 0 | 3,028.10 s | 43,014 | 14.205 | 10,152 | 150.1 ms |

In all three, the median frame interval was 66.7 ms, the 95th percentile 133.3 ms and the 99th 133.4 ms. This is poor pacing in the headless environment. Its cause remains open. The earlier desktop numbers above came from a different machine and build. Visible playback, a physical phone and listening checks remain unverified.

Each landing reached the target within 0.02 m with a vertical velocity of −0.51 m/s. The three walks measured 579.265, 579.221 and 579.125 m. The flag, instruments, reflector and rock were all recorded. Total samples weighed 16.190 kg in each case. Docking speed was 0.031 m/s and ocean impact speed 8.68 m/s. All three righted Columbia and reached the report without losing clock order, browser warnings or a stale flight save. The unattended run recorded zero player prompts or holds.

Run the commands separately against a private copy. `QUIET` avoids screenshots during timing. The touch run leaves recovery to the crew.

```sh
QUIET=1 CHECK_DIR=artifacts/keys node --import tsx scripts/check-flight.mjs
TOUCH=1 AUTOMATIC_RECOVERY=1 QUIET=1 CHECK_DIR=artifacts/touch node --import tsx scripts/check-flight.mjs
AUTO_PLAY=1 QUIET=1 CHECK_DIR=artifacts/auto node --import tsx scripts/check-flight.mjs
```

### Flights with the guidance computer

[Hard with Cabin controls](guidance-computer.md#headless-browser-checks-on-21-december) and Medium have separate keyboard tests for the actions that the player owns. The continuous tests select Auto play and check each crew step, including the engine command, cutoff and return to P00. Both use 2560 × 1664 physical pixels.

| Build and level | Phases | Surface tasks | Commands | Elapsed | Intervals | Mean fps | Over 100 ms | Longest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `1ce8d2459c6df7f` Hard | 40 | 13 | 0 | 3,362.98 s | 49,218 | 14.635 | 10,962 | 150.1 ms |
| `4cecb50999e1364` Medium | 40 | 13 | 0 | 3,351.97 s | 48,309 | 14.412 | 10,935 | 150.1 ms |

In Hard the computer commanded ignition at GET 272,990.40 s and cutoff at 273,347.95 s. The crew completed all 42 checks. The earlier camera check measured 252 frames from the window to the start of the chart.

In Medium the crew completed 24 checks. The computer commanded ignition at GET 272,990.40 s and cutoff at 273,347.93 s. The [outward camera check](blue-marble.md#reproducing-the-flight-checks) followed Earth for 286 frames through the turn at the end of the chart. The long axis of the projected disc decreased from 27.35% to 3.71% of screen height. All frames used the Apollo 11 map.

Both offline flights reached the report without a backward clock step, a player prompt, a browser warning or a remaining flight save. As with the Easy flights, these are fullscreen headless measurements on quintus. The frame rates on a visible display and on a physical phone remain unverified.

```sh
LEVEL=hard AUTO_PLAY=1 QUIET=1 CHECK_DIR=artifacts/auto-hard node --import tsx scripts/check-flight.mjs
LEVEL=medium AUTO_PLAY=1 QUIET=1 CHECK_DIR=artifacts/auto-medium node --import tsx scripts/check-flight.mjs
```

### Updating an installed flight

The [offline check](../../scripts/check-offline.mjs) serves the actual build on a fresh local origin. It simulates an update with a failed download, a corrupt file and a correctly saved file. A reload during reconnection exposed a gap between receipt of new HTML and activation of its service worker. During that gap Chrome fetched the Moon and Earth textures and the 4.9 MiB flight checkpoints again. A request for the lunar map worker could also hang before its first response.

Build `4cecb50999e1364` uses [the verified cache for that page](../../src/offline.ts) during the change. If control changes before the lunar map worker sends its first response, the loader restarts that worker. Three successive runs of `node scripts/check-offline.mjs` passed the interruption, integrity, resume, reuse, repair, audio range, icon and shortcut checks. The three large files kept their original request counts. A separate network trace still showed requests for a small patch image, the flag and two fonts.

A second experiment used the actual previous release `1ce8d2459c6df7f` and then served `4cecb50999e1364` on that same origin. The changed Apollo 11 map was requested once. The Moon and flight checkpoint files were reused. Both the cached and normally fetched Earth map matched the SHA-256 in the new manifest. With the browser disconnected, a reload opened the outward chapter with the Apollo 11 map already present in the window.

## 20 December 2026

Build `1d19a635a4ab45b` passed 980 tests and three continuous Easy flights from the access arm through recovery in fullscreen headless Chrome on quintus. All ran online with fresh profiles, no chapter jumps, and no recorded browser warnings or errors. Touch used emulation. These runs establish mission completion. The remote renderer averaged only 14 fps across each flight.

| Input | Physical pixels | Seconds | Commands | Phases |
| --- | --- | ---: | ---: | ---: |
| Keyboard | 2560 × 1664 | 2613.61 | 24 | 40 |
| Touch | 824 × 1784 | 2627.41 | 23 | 40 |
| Auto | 2560 × 1664 | 2457.85 | 0 | 40 |

All three recorded 12 surface jobs, 16.190033 kg stowed, a vertical landing speed of −0.513 m/s, docking at 0.031 m/s and splashdown at 8.676 m/s. The interactive checks used the crew handover for docking and the heat shield turn. The touch flight also checked rollover and righting.

The first Auto and keyboard runs reached the end but failed an obsolete camera assertion. Both saved reports passed the updated verifier. It requires the two transfer window views alongside the three previous cabin views. Only touchdown and splashdown set one-shot music flags. The looping moonwalk track has no flag. This check does not establish audible playback. The first touch test tried to tap a transient sampler instruction after the crew had already acted. The check now waits for a second reading and verifies the job and action before tapping. The rerun passed end to end.

To reproduce, use the commands above with `ONLINE=1` and a different CHECK_DIR for each run. To verify a completed report, repeat its environment settings and set `RECHECK` to the path of its result.json. The browser stays closed during verification.

### M2 Air launch trace

The visible Chrome window used 1280 × 832 CSS pixels at 2×, with normal frame pacing. Each entry is mean fps over the stated mission-time interval. The last column covers only the first 15 seconds after liftoff. Adaptive used a render scale of 0.92. Native used 1.00.

| Graphics | T+0–5 | T+5–10 | T+10–15 | Worst interval |
| --- | ---: | ---: | ---: | ---: |
| Adaptive | 52 | 54 | 60 | 35.1 ms |
| Native, first run | 33 | 36 | 45 | 50.8 ms |
| Native, second run | 43 | 39 | 43 | 34.4 ms |

The countdown had a 1,238 ms gap in the first Native run. The second peaked at 34.4 ms. The first run followed a large trace capture. There is no evidence yet to assign that outlier to a particular cause.

In uncapped headless Chrome, Native showed gaps of 562 ms at T+4.98 and 536 ms at T+5.33. Chrome's renderer spent 543 and 522 ms respectively in `CommandBufferProxyImpl::WaitForGetOffset` while the GPU process waited in `IOSurfaceImageBacking::WaitForCommandsToBeScheduled::Dawn`. The renderer had run out of room to submit GPU commands. That localises the waits without identifying an individual rendering pass. Chrome filled its trace buffer before the 618 ms gap in the T+10–15 window. None of the three visible runs reproduced a half-second gap after liftoff. The sustained frame rate still misses the 60 fps target.

Use a disposable profile with the [launch script](../../scripts/measure-launch-fps.mjs). The trace option starts at T−1.5 and ends at T+16 to avoid filling the buffer during countdown. Allow about 2 GB for a capture. Compare changes under normal frame pacing and keep the signed-off cloud shaders unchanged.

```sh
VISIBLE=1 QUALITY=auto node scripts/measure-launch-fps.mjs http://127.0.0.1:4197/
VISIBLE=1 QUALITY=high node scripts/measure-launch-fps.mjs http://127.0.0.1:4197/
TRACE=.work/launch.json node scripts/measure-launch-fps.mjs http://127.0.0.1:4197/
```

### Adaptive launch follow-up

On the M2 Air, run `PACED=1 QUALITY=auto node scripts/measure-launch-fps.mjs http://127.0.0.1:4197/` with one headless Chrome at a time. The following runs used 1280 × 832 CSS pixels at device scale 2. The first and last runs used the launch changes alone, before the pad rebuild. Each column reports mean frames per second over a mission clock interval after liftoff.

| Run | 0–5 s | 5–10 s | 10–15 s | 25–35 s |
| --- | ---: | ---: | ---: | ---: |
| Adaptive launch A | 59 | 60 | 60 | 60 |
| Baseline A | 52 | 52 | 60 | 60 |
| Baseline B | 42 | 40 | 44 | 45 |
| Adaptive launch B | 59 | 60 | 60 | 60 |

Both launch runs had 95th percentile intervals of 16.7–16.8 ms and a worst interval of 33.4 ms. Machine load varied. Scene scale during the opening ten seconds was 0.84–0.92 on the first launch run and 0.58 on the repeat. This measures Adaptive's trade of detail for cadence. Visible performance and sustained Native performance remain open.

On desktop Adaptive the first second below 58 fps in countdown or S-IC switches the weather texture from 704 × 432 to 416 × 256. Staging or selecting Native restores it. The lab shaders stay unchanged. The smaller sky looked slightly softer. Headless comparisons at 2, 5, 10 and 15 seconds showed no obvious plume bleed around the pad or rocket. With smoke fixed at level 2 and scale 0.84, alternating 12-frame blocks with and without shared free plume rays gave estimated GPU times of 18.3 → 17.9, 18.6 → 17.4 and 15.3 → 13.9 ms over the first three intervals. The frame rate difference at fixed settings was small.

Run `node scripts/check-launch-weather.mjs http://127.0.0.1:4197/` for a deterministic headless check of the weather bindings across graphics changes and staging.

With the pad and cap changes included, build `4a19359798759d2` averaged 59 fps in countdown and 60 fps in each of the four post-liftoff windows in one more paced headless run. The scene scale was 0.92 in the first ten seconds and reached 1.00 by the last window. The longest sampled post-liftoff interval was 16.8 ms. The windows contained 301, 299, 146 and 60 samples respectively as mission time accelerated.
