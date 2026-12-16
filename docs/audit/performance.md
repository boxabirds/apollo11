# Continuous flight and rendering checks

The [offline flight check](../../scripts/check-flight.mjs) launches Chrome on this Mac, lets the service worker finish verifying the local cache, disables networking in the browser context and reloads the game. It flies Easy through normal controls with adaptive mission time, logs the mission clock next to animation frame intervals, and requires all 40 phases and the twelve lunar operations in sequence. No chapter jumps. The browser runs headless. These are page frame intervals, which include scheduling, simulation, graphics and presentation delays. They cannot measure physical display scan-out.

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
