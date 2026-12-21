# Resuming Apollo 11

[**Decisions for the owner**](decisions.md) · [Five moonwalk views](audit/moonwalk-views.jpg)

Start with the first lines and latest feedback rows in [the plan](plan.md), then check `git status --short` and `git log --oneline -20`. The baseline `9fa7b1c` is the whole pre-existing game including original music, offline assets and procedural model recipes. The repository is local. A commit can precede installation on the two local servers.

## Policy for astronaut motion and objects

The owner requires realistic motion whenever astronauts work with objects, including **collisions and gravity**. This applies to both crew members, every tool and each viewpoint. The task clock can tell the crew when to reach. A grasp, fixture, joint or supporting surface must explain how the object moves.

- Evaluate physical changes at 60 Hz against a 16.67 ms frame budget on the M2 Air. The owner prioritises this over testing every animation at several display rates.
- Check the approach, finger closure, support under load, handover and release. A missed grip leaves the object on its support. Unsupported objects retain their momentum and respond to local gravity.
- Include worn gear, especially the projecting camera, when checking the hands, sleeves, the other astronaut, the lander, tools and terrain. Distinguish intended contact from penetration.
- Check the actual moving geometry at working speed and in close-up, including a missed grasp and a loss of support. Keep player controls, replay, pause, time links and retry consistent with the same action.

## Present, photography and boot motion on 21 December 2026

Build `b30a2b327869ea4` is installed on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). Both origins passed all 1,524 HTTP digest checks. TypeScript, the production build and all 1,181 automated tests passed. [Headless playback checks](audit/performance.md#present-and-photography) cover the animated tracks, the speed fade, time links, photo downloads and star stability. The full unattended flight on `c7b86371cd35a50` took 50 min 27 s through all 40 phases. After the final ankle and ladder changes, we checked the whole guided moonwalk at 60 Hz and repeated the presentation and photo controls offline.

- [Watch the first step](http://127.0.0.1:4197/?present&t=109:24:13) or [bend the boot in Learn](http://127.0.0.1:4197/?learn=overshoe). The [suit notes](audit/suits.md#lunar-overshoes) explain which dimensions are measured, how the cover fits and how to test the rim clearance. The 9.4-second clip and three stills are in `artifacts/checks/overshoe/` in this checkout.
- [Start Present at the tower](http://127.0.0.1:4197/?present). **Esc** or a long press pauses. Resume, take a photo, copy a link at this time or return to the menu. Press **H** from a flight or presentation to freeze the scene and save a clean local PNG. **Tab** still hides the live controls. [All controls](../README.md#watch-and-take-photos).
- [Watch Eagle land](http://127.0.0.1:4197/?present&t=102:45:32). [The dust and probe checks](audit/erosion.md#engine-cutoff-during-present-on-21-december) support quick clearing and three probes. The leg carrying the ladder has no probe.

## Translunar coast and docking on 21 December 2026

[Try the outward coast](http://127.0.0.1:4197/?chapter=outward) and leave the speed on Auto. [Four views from the flight](audit/translunar-coast.jpg) show Earth receding from the window to the chart. Window and exterior share a lens and [one globe assembled from six Apollo 11 frames](audit/blue-marble.md#one-receding-earth-on-21-december). The chart keeps Earth receding even on a 32:9 screen. The camera moves the last edge of Earth out of frame before closing in on Columbia. The photos leave gaps, so the texture includes fixed reconstructed areas. **B** opens the photograph on demand. **Esc** returns to flight.

The 27-second silent clip is on disk at `artifacts/checks/translunar-coast.mp4` in this checkout. The [measurements](audit/blue-marble.md#reproducing-the-flight-checks) cover the full transition.

Both approaches keep the docking keys visible. Tap **E** to close, **Q** to slow down or back away, **A / D** to move left or right, and **W / S** to move up or down. Watch Closing against Target speed. **Esc** gives the task back. The grey handback reads **Computer has control**. The [braking test](../scripts/check-braking.mjs) covers keyboard and simultaneous touch input.

## Cabin training on 21 December 2026

[How to fly the first job](audit/guidance-computer.md) · [Check the original programs](audit/guidance-computer.md#reproduce-the-comparison) · [Remaining cabin work](plan.md#hard-mode-fly-the-cabin-controls)

Build `4cecb50999e1364` was installed on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). All 1,524 manifest files verified on both origins. All 1,169 automated tests passed, along with TypeScript and the [Earth and Moon calibration checks](audit/blue-marble.md). The [cabin checks](audit/guidance-computer.md#headless-browser-checks-on-21-december) and [offline update test](audit/performance.md#updating-an-installed-flight) identify the build used for each test.

The [continuous offline flights](audit/performance.md#flights-with-the-guidance-computer) passed on Medium in `4cecb50999e1364` and on Hard in `1ce8d2459c6df7f`. Both completed 40 phases and 13 moonwalk tasks in Auto play. The headless runs averaged about 14 fps. Visible playback and a physical phone remain untested.

Use 4197 to try the chapters without touching a flight on 4196. Starting a new flight replaces the autosave on that origin.

[Medium](http://127.0.0.1:4197/?chapter=loi&level=medium) and [Hard with Cabin controls](http://127.0.0.1:4197/?chapter=loi&level=hard&cabin=1) both open at lunar orbit insertion. Hard also has **Computer training** on the start and pause screens. The first 24 exercises cover 118 steps. **Help** during a computer request also offers practice on a copy while the flight stays paused. For the complete comparison with yaAGC run `node --import tsx scripts/check-computer.mjs --native`. The older WebAssembly reference lacks the radar interrupt for P63 ignition.

The owner settled [1–5 and 12](decisions.md). Start with Columbia entering lunar orbit. **Cabin controls** is opt-in under Hard. Teach the full guidance computer with in-flight help. A late burn fails the task. Keep the deadline fixed and retry from just before the action. Every task must be repeatable. [Medium](training.md) gives the player the engine steering test and ignition with one handover. The split screen remains a separate optional prototype. For every owner choice assign a stable number and give **Problem**, **Solution** and **Proposed actions** in the decisions file.

## Surface work on 21 December 2026

The preceding surface build `f77486cc63f8f0b` was checked on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). All 1,091 tests passed. All 1,521 files in the offline manifest verified on both origins. Continue testing headlessly while the owner uses the browser.

- [All three offline flights](audit/performance.md#21-december-2026) passed on this build. Keyboard, emulated touch and Auto play finished all 40 phases and 13 moonwalk tasks. Auto play needed no input. The headless runs averaged 14 fps. Visible pacing and a physical phone remain unverified.
- Open [Inspect Eagle](http://127.0.0.1:4197/?eva=inspection) and select **Views** or press **Shift+C**. [Compare both helmets, Together and both follow views](audit/moonwalk-views.jpg). **C** cycles the available views, **V** toggles a helmet, and **Tasks** changes the walker. The player chooses whom to follow by default. [Director](audit/surface-record.md#optional-director-on-21-december) can change the subject after a task. The owner confirmed manual changes with **C**.
- [Camera motion](audit/surface-record.md#camera-motion-on-21-december), `a3462af`. Helmet views stay on the scene between photographs and keep manual look controls live. The follow camera approaches the table smoothly. The Director picks up the pilot at the hatch, leaves the flag salute and follows the sampling bag without a jump.
- Lunar orbit, `cb25858` and `d31af97`. [All 28,920 camera paths](audit/window-flight.md#lunar-map-on-21-december) passed after the fix for a flip during large pans. At normal Adaptive speed, returning from a fixed speed in lunar orbit leaves 2.5 seconds for the camera to reach the map. All 1,084 tests passed. The offline map and moonwalk camera checks passed on desktop and in touch emulation.
- Visual realism, `fc46500` and `1d065c9`. [The lunar data camera](audit/asset-scan/D.md#lunar-data-camera-on-21-december) now has a trigger, magazine S and a rail support. `9aac04f` checks large pan and zoom changes from all five crew views. The [offline moonwalk](audit/surface-record.md#five-moonwalk-views-on-20-december) reached return with all 13 jobs done, the forward hatch sealed, 579 m walked and 3,252 footprints.
- Visual realism, `df0ab14`. [Columbia after entry](audit/asset-scan/B.md#columbia-after-entry-on-21-december) uses the flight’s heat history.
- Visual realism, `cb75f4d` and `a1ecd54`. [Eagle’s footpads](audit/asset-scan/D.md#footpads-on-21-december) have folded covers and displace soil. The [window check](audit/erosion.md#looking-through-the-window-on-21-december) passed on three viewports.
- Visual realism, `9bc5b2c`. [Eagle’s blankets](audit/asset-scan/B.md#eagles-blankets-on-21-december) and [the two sides of the collector](audit/asset-scan/D.md#solar-wind-foil-on-21-december) are installed. [Close-ups](audit/asset-scan/foil-scenes.jpg). The desktop and touch camera runs passed.
- Visual realism, `e5bf87c`. [Columbia’s thermal tape and hatch](audit/asset-scan/B.md#columbia-on-21-december) now reflect the Earth and Moon. [Image comparison](audit/asset-scan/columbia-comparison.jpg). `2326af9` aligns the [lighting checks](audit/lighting.md#orbital-check-on-21-december) with the flight. Both builds passed offline on desktop and portrait.
- Visual realism, `4445f75`. [Soil relief, small stones and tread shadows](audit/asset-scan/D.md#soil-at-boot-height-on-21-december) are installed. [Five camera examples and the picker](audit/moonwalk-views.jpg). The 13-job headless replay of `b4c3fd3b3f94877` reached the sealed hatch after 579 m and 3,263 prints.
- Visual realism, `7c7a11d`. [Three levels of cast shadow](audit/asset-scan/D.md#cast-shadows-on-21-december) cover the working area during a camera change.
- W5, `f624ff6`. At [Inspect Eagle](http://127.0.0.1:4197/?eva=inspection), **Tasks** offers [Walk as pilot](audit/surface-record.md#walking-handovers-on-21-december) within 6 m. **Views** stays independent.
- W4, `d697c5f`. Use **C** to cycle views. By default you choose when to switch astronauts. In **Views**, choose a 20 or 30 second minimum for [automatic changes](audit/surface-record.md#optional-director-on-21-december). The Director waits for a task to end and for that much time to pass on the mission clock.
- W3, `bb9134b`. [Both helmets](audit/surface-record.md#helmet-optics-on-21-december) show curved reflections. Switching views also works while paused.
- W2, `539986a`. **Tasks** or **Shift+T** shows the [crew checklists](audit/surface-record.md#two-cuff-checklists-on-21-december), also in [Learn](http://127.0.0.1:4197/?learn=surface-checklist). `5365bc9` fixes the staff rest, `8315a15` the final scoop close-up, and `93301ac` the touch test at the basalt.
- W1(g), `8ebfe9a`. At the [equipment bay](http://127.0.0.1:4197/?eva=station) the pilot works at the table and carries the [solar wind collector](audit/surface-record.md#the-collector-and-the-tv-panorama-on-21-december) while the commander pans with the TV camera.
- W1(f), `f810f0f`. [Bulk sample](http://127.0.0.1:4197/?eva=bulk) and [first core](http://127.0.0.1:4197/?eva=cores) now include [both cable encounters](audit/surface-record.md#two-encounters-with-the-tv-cable-on-21-december).
- `c420089` follows the Little West release. The pilot finishes moving his arms before boarding, both new articles have short names, and light from the engines leaves the stage behind it selectable. Pausing music during its first read keeps it available on resume. See [checks](audit/surface-record.md#checks-after-little-west).
- W1(e), `3002790`. [Little West and box 1004](http://127.0.0.1:4197/?eva=crater), [film recovery after the basalt](http://127.0.0.1:4197/?eva=basalt) and [bag through the hatch](http://127.0.0.1:4197/?chapter=landed). [Evidence, estimates and checks](audit/surface-record.md#little-west-the-film-and-the-hatch-on-21-december).
- During the surface walk **Views** and **Shift+C** open the selector when the pilot is out. **C** cycles the available cameras. **V** switches to and from a helmet. The camera and the walking controls are independent.

## Surface work on 20 December 2026

Build `981244f49dba879` was installed on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). Both served all 1,514 offline files with matching digests. Continue using headless browsers while the owner uses the browser.

- W1(d), `4e9545f`. [Try the mobility trial and soil kicks](http://127.0.0.1:4197/?eva=bulk). [Evidence and verification](audit/surface-record.md#mobility-and-the-bulk-sample-on-20-december). All 147 focused tests passed. W1(e) followed on 21 December.
- W1(c), `c527d7a`. [Play the science survey](http://127.0.0.1:4197/?eva=science). [Record and verification](audit/surface-record.md#the-science-photographs-on-20-december).
- Five views, `100f370`. In [Inspect Eagle](http://127.0.0.1:4197/?eva=inspection) open **Views** or press **Shift+C** for either helmet, overhead together, or separate follow shots when apart. [Controls and tests](audit/surface-record.md#five-moonwalk-views-on-20-december). The complete suite passed 1,009 of 1,009 on `50769f4` before the science survey. Camera selection leaves walking control with the commander. The owner asked for these views during W1(c), so this part of W3 and W4 came forward.
- W1(a), `948a039`, adds [Inspect Eagle](http://127.0.0.1:4197/?eva=inspection) between bulk sample collection and the science bay. See [evidence, choices and limits](audit/surface-record.md#playable-inspection-on-20-december). The commander's hand and the pilot's hand both meet the one camera. The return via the table is a reconstruction.
- TypeScript and 107 focused tests passed. Headless WebGPU checked the inspection through the offline menu, all six stops and the direct URL at desktop and portrait sizes. A subsequent offline desktop run completed all 13 tasks and reached return.
- W1(b), `0a2ee0d`, adds [descent photography and the first minutes together](http://127.0.0.1:4197/?eva=station). [The notes](audit/surface-record.md#the-first-minutes-together-on-20-december) cover estimates and tested behaviour. TypeScript and the final 43 focused tests passed. The first full run passed 996 of 1,000. Two earlier saves needed explicit dismount setups and two tests ran out of time before reaching the flag. All 14 tests in the four affected files passed after the setup and duration fixes in `0cf0edf` and `ab32436`. No physical phone or listening test. W1(c) is next.

## Headless checks and installation on 20 December 2026

Build `4a19359798759d2` is installed on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). All 1,514 offline files matched on each port. Keep browser testing headless while the owner uses the browser.

- `154b065` adjusts Adaptive launch weather and exhaust. All 985 tests passed on that revision. See the [headless measurements](audit/performance.md#adaptive-launch-follow-up) for frame times and resolution. Visible pacing remains unverified.
- `d887212` fixes the cap, crane, deflector and concrete. The combined build passed TypeScript, 34 focused tests and a second overlapping selection of 78 tests. Headless Chrome checked the cockpit and pad against the previous models, then switched Adaptive to Native and back and reached S-II without WebGPU errors. The full flight results below apply to the baseline. The flag follows the deployed equipment panel as described in [scan D](audit/asset-scan/D.md).
- The [surface record](audit/surface-record.md) covers W0 including the sample containers, Little West timing, flag and all magazine S exposures. Next is W1(a), the inspection and two cameras. The middle exchange can use the MESA as a reconstruction. The film leaves the precise gesture unclear.

## Baseline verified on 20 December 2026

Build `1d19a635a4ab45b` was installed on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). All 1,514 files in the offline manifest matched over HTTP on both origins. The original live build was `9664e035bf44ca8`, reproduced from `292cf19`. Steps 3 and 4 in [the plan](plan.md#current-work) have new results. The earlier handover below is historical.

- Space now resumes a paused walk and closing the hatch keeps the selected camera. Run `node scripts/check-seated.mjs` against 4197. The Tab hint and C cycle passed in Chrome.
- All 980 tests and the three online full flights passed. See [flight results and launch measurements](audit/performance.md#20-december-2026). No listening test or physical phone check was done. Extreme camera offsets and the fast transfer spin remain open.
- At baseline the next step was visible launch profiling on the M2 Air. Keep the signed-off lab shaders frozen. Use the visible window for player-facing results and run one browser at a time. The earlier no-browser rule is for helpers sharing the checkout. The M2 profiling runs used a separate export.
- The approved order after launch performance is the obvious asset faults, W0 and W1 historical groundwork, W2 to W5 two-astronaut play, broader visual realism and finally Hard mode. Keep the owner decisions in the earlier notes open.

## Handover on 20 December 2026

**Read in this order:** [the plan](plan.md) rows 5m to 5r and the two sections below the table (Hard mode: fly the cabin controls; Moonwalk fidelity and two astronauts), then this section, then [helper-rules.md](helper-rules.md) (how work is done and landed here), then `git log --oneline -40`. Build `a58f50f9c5c1a04` or later is installed on [4196](http://127.0.0.1:4196/) from `dist/`.

### How the work is run
- The owner works with a lead session that sends read-and-build helpers into clean working trees and lands their work one at a time. The scripts are in `scripts/work/`; the rules in [helper-rules.md](helper-rules.md). Working trees, screenshots and test logs live in `.work/` (gitignored, so they can vanish: anything worth keeping is committed). Never create git branches; commit on `main`. Every commit ends with the two trailer lines in the existing commits.
- The Mac overloads easily: one full suite at a time, browsers only on `quintus` (ssh alias), one Chrome at a time.
- The first live-gas simulation (uncommitted for a while) was superseded by the cloud lab and reverted from the shared checkout on 20 December; the last copy is in `.work/ml-gas`, not in git.

### Landed on 17 December (all on `main`)
Countdown radio check no longer cut off (512b8b5); the reflector from the Earth side, bootprint photography, the helmet-clear camera (1d1e290); the interstage ring and tower in real time, orbit music from the third stage, Space pauses (5b47d3b); the walking keys stay on the screen (b7ec8db); five spoken variants of "You have the controls" (ba29707); Credits, GitHub and Discord links on the home screen, the pointer hides while keys or drags steer, the one-time Learn hint, the pitch-match guidance and sidebar emphasis, named TV broadcasts (4f1328e); the cabin crew's 73 timed tasks and the 97:42 disappearance fix (9e212c5); the Hard-mode roadmap (a92ea28) and the moonwalk plan (d977f88); the TV camera set-up (7a9c28a).

### Pending at the time of the 20 December handover

The list below records the previous starting point. Use the [current plan](plan.md#current-work) for progress since then and the [numbered decisions](decisions.md) for any questions to the owner.
1. **Launch smoke: the cloud lab's look is in the game (baf87f0, 20 December).** The owner approved the standalone cloud lab (`lab/`, tuned "Owner v1" values in `src/data/owner-lighting-v1.json`). Its shading code is **frozen**: the owner's parameters only mean something on that exact code, so `src/gpu/cloudLook/*.wgsl` are the lab's files cut over unchanged, pinned by `tests/cloud-shared.test.ts` against the frozen copy in [docs/research/cloud-lab-signed-off-20261217](research/cloud-lab-signed-off-20261217/). Do not edit them; change the host side only (`src/gpu/launchCloud.ts`, `cloudGovernor.ts`, `src/world/cloudHost.ts`). At the lab's inputs the game's cloud pass gives identical pixels (`scripts/check-cloud-parity.mjs`, run on quintus). The game's tone map stays ACES, so fire-lit smoke reads 12 to 17% brighter than the lab's AgX; if the owner finds that too bright it is one constant. **Frame rate, the open problem:** the owner's target is 60 fps on their Mac, an Apple M2 MacBook Air (10-core GPU, 2560x1664). Measured there with `scripts/measure-launch-fps.mjs` (headless Chrome, real time from the count): the old game at Native quality runs 35 to 51 fps; the new smoke with the governor on 27 to 59, and about 50 to 63 at Adaptive quality. A governor now follows the frame interval and lowers the cloud's resolution, steps and volume rate, and at its lowest level the new smoke costs no more than the old. The rest of the frame is the problem: per pass on the M2, scene objects 6 to 7 ms, the sky's weather camera 4.5 to 9 ms, engine plumes about 3 ms, sky about 2.5 ms, post and late particles about 2 ms, plus unexplained 0.4 to 0.9 s hitches every 3 to 6 s between T+0 and T+15 and heavy load in Chrome's GPU process (per-pass table and raw numbers in the 20 December helper report; the scripts are `scripts/measure-launch-fps.mjs` and `scripts/measure-pass-times.mjs`). Proposed, awaiting the owner: find the hitches with a Chrome trace; draw the weather camera at phone size on integrated GPUs or every other frame while the view moves (changes the sky's look); cap the scene's render scale at 2x pixel ratio on this class of GPU (about 0.75, to be measured) or use 2x MSAA instead of 4x; draw the plumes and smoke compose at half resolution with a depth-aware upsample. Not checked: a visible, vsynced Chrome window; phones; how levels 2 to 5 look while their volumes lag a frame or two.
2. **Asset realism scan, five families, 90 findings, 31 high.** Reports in [docs/audit/asset-scan/](audit/asset-scan/) (A launch hardware, B spacecraft, C crew and suits with faces first, D lunar surface, E space and entry). Five causes shared by many rows: low-sun lighting on the Moon (one 2048 shadow map over 28 m, no small relief), metals and foils with no metallic look, one shape reused everywhere (rocks, faces, service arms), invented or missing source detail, and data resolution. Nothing has been fixed yet except by other rows. **Faces:** the cause is not the texture; the comm cap pokes through both eye sockets (C F1), and one bumpy face serves seven people. Proposed order: the cheap sure fixes (the eyeless cap, the upside-down flag decal on the descent stage after checking photographs, the crane jib length and flame deflector height from the press kit, the concrete "plywood" projection fault), then the lunar low-sun lighting, then metals and foils. Open for the owner: whether to model the real crew's likenesses (NASA portraits S69-31739, S69-31742, S69-31743 exist; the likeness policy was not read), and the order after the first three.
3. **Moonwalk fidelity and two astronauts**: plan row 5r, phases W0 to W6. Nothing built beyond the TV set-up. Start with W0 (verify the record).
4. **Hard mode: fly the cabin controls**: plan row 5q, phases H0 to H10, six owner decisions D1 to D6 in [roadmap-cabin-controls.md](roadmap-cabin-controls.md). Not started, on hold behind the plan's step 4.
5. **Credits**: [src/data/credits.json](../src/data/credits.json). The music is credited to Julian Harris, terms not stated. 40 or so rows say "licence not recorded" (NASA, LROC, USGS, JPL material and the speech models), and the project has no licence file of its own. Open for the owner: the music's and the game's licence, whether to look up the published terms, and whether to delete `public/assets/world/sky.webp` (nothing loads it; from Poly Haven's Kloofendal 38d Partly Cloudy (Pure Sky) 4k HDRI, CC0, cut on 15 Dec 2026).
6. **Recordings nobody has heard**: 30 voice takes, the cabin and suit sounds, 40 variant takes of "You have the controls", and 21 TV set-up radio lines that exist as text only (`tvRadio` in `src/flight/tvDeploy.ts`, offsets on reel a11a1091545-1101226).
7. **Small owner decisions waiting**: the names "Watch" and "Present" on the home screen (the difference: Present is Watch with only the picture, input locked, not saved); the "matched" pitch tolerance (0.2 degrees, a placeholder), whether the tick flashes, whether Easy's 0.42 degree limit widens; "Center the orange ring" on the docking card clashes with orange meaning "yours"; whether Columbia gets its own TV camera for the 10:32, 33:59 and 55:09 broadcasts (the 30:28 test and the 78:20 broadcast are not on the timeline).
8. **Other audit rows still open**: see the status report. Notably R6 (service module and attitude jets draw opaque white cones), L64 (the Mach 1 collar), E33 (thigh pocket), E66 (documented samples) and the ten radio-word rows that were rewritten but never listened to.

### Things that were not checked
No audio has been heard. Space as a pause key and the Tab hint were tested as code, not with a real keypress. The TV set-up, the cabin crew, the credits dialog, the pointer hiding, the Learn hint and the new task guidance were checked in headless Chrome on `quintus` or by tests only; the owner has not reported on them. Nothing was tried on a phone. Phone and the M2 frame budgets were not measured for the cloud port.

## Handover on 16 December 2026 at 11:07 UTC

The user asked to stop after the camera corrections, update the plan and leave a clean handover. Build `939dc9ab8ca1150` is installed locally on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). 4196 is the main flight. 4197 isolates chapter tests, local storage, settings and the service worker from that flight. Both serve identical content. [Voice comparisons](http://127.0.0.1:4197/listen.html) live on the same origin. Temporary lab servers and test browser sessions were closed. No remote deployment or push was made.

For a visual check open the [outward](http://127.0.0.1:4197/?chapter=outward) or [inward](http://127.0.0.1:4197/?chapter=inward) chapter. Approve the midcourse correction once, leave speed on Auto and wait for the director. On the outward leg the camera looks through the side window, moves through the glass, tracks Earth, pulls out to the rotating Earth–Moon frame and returns to the vehicle for Earthset. The return begins over the receding Moon. The wide shot lasts 5.85 seconds. [Total timings and projection](audit/orbits.md#6-time-graphics-and-verification-limits) include the camera travel. V reverses cabin views, C cycles cameras and Shift-drag pans.

### Commits worth reading

- `d5a37f2` and `18fc21f` remove the previous-frame blend and move the exterior camera in 3D. Keep explicit timeline seeks distinct from directed transitions.
- `1bf3cb3`, `b9300f2`, `05ad172` add [the window apertures and reversible path](audit/window-flight.md). The director passes a virtual eye through solid glass. Extreme manual offsets and all nearby geometry have limited coverage.
- `671c30c`, `b1899a0`, `912618b`, `2b364c2`, `7a2706d`, `c59d1d4`, `40b03a6` connect the transfer clock, map and arrival. In `src/world/navigation.ts`, the ray to the ship clears the lunar horizon, the departure stays in frame and the destination remains visible on approach. The map is SVG linework projected over the live WebGPU scene.
- `78d41be`, `56036d3`, `6dd3f07`, `281e731` place [dated Earth imagery](audit/blue-marble.md) on the globe and align the lunar lighting. The weather outside the two exposures, spacecraft roll, glass thicknesses and near-limb response are approximations.
- `7cb37d6`, `420a196`, `e5933cf`, `e83f9cf` cover [the shared surface mesh, swept contacts, guidance and checks](audit/rocks.md). Scripted tool tasks still prescribe horizontal paths. Mixed rock and soil contacts suppress the full footprint. The collision hull is conservative around recesses.
- `79a67ce` records the jump reaction sources and replay checks. The introductory and first-walk panels have independent preferences.

### Checks on the release

- TypeScript passed. The following 44 tests passed, including the Auto and Fast 60 Hz transfer sweeps and the four lunar overview moves. See `b285073`, `edf0342` and `2f5ca04`.
- Chrome WebGPU completed both transfers offline at 1512 × 900 and 390 × 844 with touch emulated. Temporary captures were cleared. The commands below recreate them in `artifacts/checks/departures/`. The camera tests run against the production distribution. The portable ZIP previously passed independent loopback, byte-range and digest checks on all 1,436 assets. The ZIP is now absent. Regenerate it only if a separate portable copy is needed.

```sh
npm run check
node --import tsx --test tests/{journey,transfer,camera-path,windowFlight,orbit-audit}.test.ts
PORT=4197 node scripts/check-departures.mjs
TOUCH=1 PORT=4197 node scripts/check-departures.mjs
node scripts/check-portable.mjs
```

### Next session

1. Start with the [plan](plan.md). Run the complete test suite and [full offline flights](audit/performance.md) on the new build, one GPU run at a time. Prior complete flights and fullscreen results describe an earlier build. The 60 fps walking sample is short and used adaptive resolution. A real phone remains unverified.
2. Review camera interruptions during mid-transfer rate changes, very large pan offsets, gallery entry and return, and the beginning of crew ingress. Manual gallery photo selection and explicit mission seeks still change contexts immediately. Inspect the dark lunar approach on an actual display.
3. Check the gallery’s Learn entry and return path, including the article for each date. The shader and picker support the disk. The guide wiring from the gallery needs verification. Keep the unresolved engineering assumptions in the audits visible when reporting fidelity.

## Local development

The project runs with Node and npm. Installed packages are already present here. For a fresh clone use `npm ci`. The offline copy runs without installing packages. The WebGPU game needs Chrome or another WebGPU browser on a secure origin such as localhost. `npm run dev` runs Vite. `npm run models` regenerates the bundled procedural Sculta assets when recipes change.

Run `npm run check` for types, `node --import tsx --test tests/journey.test.ts` for a focused test or `npm test` for the suite. `npm run build` creates the rehearsal, asset hashes and offline worker, then publishes to `dist/`. `npm run play` serves that folder at [4196](http://127.0.0.1:4196/). Use `PORT=4197 npm run play` from this project if another origin is needed with the same files. Both server processes read the same `dist/` directory. A successful build updates both origins. No mirror or file synchronization is needed.

Compare `data-bundle` on both served index pages with the plan. The game keeps snapshots and preferences per origin. Use disposable browser profiles for testing so a saved mission stays intact. The Playwright scripts use Chrome. For example, run `PORT=4197 node scripts/check-briefings.mjs` and repeat with `TOUCH=1`. `npm run portable` produces a self-contained copy. `node scripts/check-portable.mjs` verifies it.

### Disk cleanup and versioned inputs

Both `.source/` and `.local/` were cleared on 16 December. A rebuild with neither directory present produced the same `939dc9ab8ca1150` release. All 1,436 HTTP responses matched their digests on each port. Both servers now support MP3 byte ranges. The desktop and mobile voice comparison checks passed for all 16 tracks. The separate server origins keep browser saves independent.

[Versioned inputs and restoration instructions](../scripts/inputs/README.md) cover the OpenSim and JPL inputs (`d794db3`), Earth and Cape maps (`6b093c3`), lunar data (`1d643b4`, `cdc916f`), pinned speech dependencies (`17c308b`) and lossless synthetic dialogue masters (`fea4e41`). The final game assets are in Git. Restore the large external datasets and models only when regenerating the corresponding assets. The previous scratch labs and temporary screenshots are gone.

`5ec40aa` releases staging copies after successful publication. A normal build leaves about 2.7 MiB under `.local/`, chiefly the optional rehearsal cache. `82e4bff` sends the voice comparison check to 4197 and stores its screenshots in `artifacts/checks/listen/`. Preserve `dist/` for current players.
