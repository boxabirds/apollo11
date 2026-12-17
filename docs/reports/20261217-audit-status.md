# Status of the realism audit faults

17 December 2026 · Build checked: `4972762` (HEAD, "Replace the launch smoke with a solved fluid, replayed as 3D volumes") · Audit: [20261216-realism-audit.md](20261216-realism-audit.md), build `b3ec563`

This report gives the present state of each of the 228 faults that the audit rated "unacceptable" (77) or "mostly acceptable" (151). A fault counts as **fixed** only if an Apollo expert would now rate it acceptable or better, against the source the audit cites. **Partly** means a real improvement that still falls short of that. **Open** means nothing that matters has changed. **Superseded** means a later change made the request moot.

## How this was checked

- Code was read from a clean `git archive` of HEAD, not from the shared working tree, which holds other people's unfinished work. File and line references are to HEAD.
- The game was built from the same clean export in its own directory on quintus and run in headless Chrome (WebGPU, 1440×900, Easy, Auto play, authentic voices on unless stated). Screenshots and radio logs were taken through `?diagnostics&chapter=…` and `&eva=…`, with the clock moved through `window.flight`. The images are in `/tmp/ml-status/<L|C|M|E|R>/` on the owner's Mac. Like the audit's images, they are temporary and not in the repository.
- Commit messages, `docs/plan.md` and `docs/audit/*.md` were treated as claims. Each "fixed" row cites the code or picture that proves it.
- Radio timing was checked from the trigger times in `src/flight/mission.ts` and from the call log (`flight.s.log`) of live runs. **Nobody listened to any audio.** Every tape, AI line, engine fade and rotor sound is unheard.
- The mode with authentic voices off was checked in code only.
- Two test files were run at HEAD on quintus: `tests/landing-run.test.ts` and `tests/lander.test.ts` (19 of 19 pass). The full suite was not run.
- 89 rows could be checked only in code or tests, not on screen. Their "Checked" column says "code". Most are wording, Learn, timeline and radio-trigger rows, where the code is the thing itself. The ones where a picture would matter: L54 (tower yaw too small to see), L57 (deck spray hidden in the cloud), M64 ("UNITED STATES" panel, never seen close), M79 (flag falling at liftoff, out of frame), C35 and C36 (latches too small to judge), E20 and E21 (camera on the LEC and chest), E87 and E88 (the lope, worked out from constants, not watched).

## Counts

| Audit rating | Rows | Fixed | Partly | Open | Superseded |
|---|---:|---:|---:|---:|---:|
| Unacceptable | 77 | 58 | 10 | 9 | 0 |
| Mostly acceptable | 151 | 93 | 22 | 35 | 1 |
| **Total** | **228** | **151** | **32** | **44** | **1** |

| Part of the mission | Unacceptable: fixed / partly / open | Mostly acceptable: fixed / partly / open / superseded |
|---|---|---|
| Launch to Earth orbit (L) | 16 / 3 / 1 | 25 / 5 / 7 / 0 |
| Earth orbit and coasts (C) | 14 / 0 / 1 | 17 / 3 / 5 / 0 |
| Lunar orbit, landing, rendezvous (M) | 9 / 0 / 1 | 21 / 8 / 8 / 1 |
| Moonwalk (E) | 12 / 6 / 5 | 11 / 2 / 8 / 0 |
| Entry and shared content (R) | 7 / 1 / 1 | 19 / 4 / 7 / 0 |

19 unacceptable rows are still not fixed. Ten of them are on the moonwalk.

### Still unacceptable

| ID | Status | What is wrong now |
|---|---|---|
| L03 | partly | The caption now says "After leaving Earth orbit", but the picture still shows Columbia alone just above the clouds, as if in low orbit. |
| L52 | partly | The launch cloud is large and lit by the flame, but it hides the flame from 5 to 7 s, is lumpy and dark from far away, and thins by T+14 s. In progress (plan 5d). |
| L64 | partly | The Mach 1 collar is a few faint wisps at T+67 s, nothing like the white collar in KSC-69PC-397. |
| L91 | open | AI "Houston" still says "Columbia, Houston. Loud and clear on all three suits" before launch. Wrong station and wrong call sign. |
| C95 | open | Eight scripted Houston lines in `radio.json` still use "Columbia" while the ships are joined. |
| M84 | open | AI Collins still says "Eagle, I have you on radar" (`radio.json:248`). |
| E07 | open | There is no TV camera on the MESA and no TV picture of the ladder. |
| E22 | partly | The briefing discloses missing "photography excursions", but there is no photography at the mapped stations. |
| E23 | partly | The plaque has a timeline marker and a Learn article but is not drawn, unveiled or read. |
| E24 | open | There is no tripod, TV camera or cable anywhere. |
| E25 | partly | The President's call tapes play on time, but the commander is scooping the bulk sample and the men do not stand by the flag. |
| E33 | partly | The thigh pocket is cloth now, but it stands out like a deep pouch and sits 8 to 10 cm too high. |
| E43 | open | The flag still flies towards the south-west (measured yaw 0.770, as in the audit), not towards Eagle. |
| E44 | open | The pilot still salutes from the fly end while the commander holds the staff. |
| E66 | open | The documented samples are still one rock instead of about twenty (disclosed in Learn). |
| E87 | partly | The lope rises about 21 mm, calculated from the code constants. That is not yet a visible float. Not watched on screen. |
| E103 | partly | The foil is crinkled now but still reads as an orange and black blotch print, not brilliant amber foil. |
| R50 | partly | The real Stable 1 tape plays with authentic voices on. With them off the invented "Recovery… Welcome home" line still plays. |
| R73 | open | Scripted ground lines still say "Columbia" before launch, at service module separation and (voices off) elsewhere. Same fault as C95. |

### Found while checking (not audit rows)

- At service module separation the game replays the launch line "Guidance is internal. All systems go." as the heat-shield check (`src/flight/mission.ts:746` calls `this.call('ready','heatcheck')`). Seen in the call log at 194:49:13.
- The tape "Apollo 11 at 1,500 feet" plays at about 285 m (935 ft), because it is tied to the clock and not to the altitude.
- The real "cleared for takeoff" tape plays as the ascent chapter opens, about 111:39, which is 12½ hours before its time of 124:04:51 (`mission.ts:272-273`).
- An invented AI line, "Watch that horizontal drift.", plays in the normal Easy landing at 102:45:24 (`src/flight/pilot.ts:195`, `radio.json:188`).
- `src/learn/making.ts:120` said the crew stay in their seats on the coasts. Corrected (see C90).
- E05 (the LEC on the commander), which the owner expected to wait for the arm-movement decision, is already done: the strap runs from the hatch to his neck ring (`src/world/tether.ts`, commit 5dcabb5, image `E/land-7.jpg`).

## Unacceptable rows (77)

| ID | Detail | Status | Proof (HEAD 4972762) | Still missing | Checked |
|---|---|---|---|---|---|
| L03 | Columbia showcase caption | **partly** | src/ui/home.ts:6 caption "After leaving Earth orbit" (d212966); /tmp/ml-status/L/home-col.jpg | The picture still shows the CSM alone just above cloud tops, as from low orbit, with stars over a sunlit Earth. At separation (3:17 GET) Columbia was thousands of km out: draw Earth much smaller (whole disc), or show the CSM on the S-IVB | both |
| L13 | Frost and falling ice | **fixed** | src/world/launcher.ts:53-65 tankFrost; src/world/plumes.ts:122-140 iceShower (02ffbe2); falling flakes in /tmp/ml-status/L/t1.jpg, venting in ready.jpg | Frost on the white paint is subtle on screen; not compared side by side with KSC-69PC-442 | both |
| L14 | Modern ground around pad | **fixed** | scripts/cape1969.py (USDA CYS-1KK-113, 27 Dec 1969); public/assets/world/pad.webp viewed as /tmp/ml-status/L/pad1969.jpg: 39A and 39B, crawlerway, no hangar; Learn src/learn/launch.ts:200 (02ffbe2) | Colour is borrowed from present-day imagery (disclosed). Far ground beyond the frame is present-day | both |
| L16 | Pad floats when zoomed out | **fixed** | src/world/padFloor.ts (02ffbe2, 3b83ead); /tmp/ml-status/L/t5wide.jpg, gpad2.jpg: berm closed to grade at zoom 2.6–3 | — | screen |
| L26 | Crew cross together | **fixed** | src/world/ingressOrder.ts:6-14 (Armstrong 6:54, Collins 7:00, Aldrin 7:07); /tmp/ml-status/L/armv1-1.jpg, armv2-1.jpg: CDR and CMP with a technician (6a02a7c) | HUD still lists order "CDR, CMP, LMP" (true). The LMP's late arrival was not watched | both |
| L28 | Portable oxygen units | **fixed** | src/world/whiteRoomCrew.ts, src/world/oxygenUnit.ts, models/closeout.mjs:1-3; /tmp/ml-status/L/armv1-1.jpg: case and hoses carried (6a02a7c) | — | both |
| L29 | Crew suits on the arm | **fixed** | /tmp/ml-status/L/armv1-1.jpg: dark gloves, NASA emblem, name tag, mission patch, no chest box (6a02a7c, c074a77) | Striped glove wrists not checked | screen |
| L30 | Closeout crew missing | **fixed** | src/world/whiteRoomCrew.ts:75 (Haise aboard), models/closeout.mjs (KSC-69PC-338 clothes); /tmp/ml-status/L/arm-3.jpg, armv2-1.jpg: team in White Room (6a02a7c) | Faces and places invented (disclosed in src/learn/launch.ts:319) | both |
| L34 | Main panel layout | **fixed** | /tmp/ml-status/L/cab-0.jpg, cabL-0.jpg: handbook layout with two FDAIs, DSKY, engine lamp cluster, event timer (6a02a7c) | Not checked switch by switch against CSM News Reference pp. 83–86B | both |
| L35 | LV engine lights | **fixed** | src/world/cabin.ts:47-56 launchLamps (engines 1–5, LIFT OFF, S-II SEP); /tmp/ml-status/L/cab-0.jpg: five yellow lamps lit at T−7 s (6a02a7c) | — | both |
| L49 | Exhaust cloud at ignition | **fixed** | src/world/launchCloud.ts (02ffbe2, 4972762); /tmp/ml-status/L/gpad2.jpg, tm3.jpg: dense flame-lit cloud out of both trench ends | Open items of L52 apply (HOLD 5d) | screen |
| L51 | First-stage flame near pad | **fixed** | /tmp/ml-status/L/t9.jpg, t12wide.jpg: opaque white core, long, lights cloud (02ffbe2) | Smoke hides the flame around T+5 s (/tmp/ml-status/L/t5.jpg), listed open in plan 5d | screen |
| L52 | Launch cloud | **partly** | Fluid replay in src/world/launchCloud.ts (4972762); /tmp/ml-status/L/t1.jpg, t5.jpg, t5wide.jpg, t12wide.jpg | Large and flame-lit now, but lumpy and dark from afar, hides flame 5–7 s, does not linger for minutes (thinning by T+14 s in t12wide.jpg). In progress (plan 5d) | screen |
| L53 | Service arms swinging away | **fixed** | src/world/launcher.ts:16 "parked by 20 m of climb (T+4.7 s)" (3b83ead); /tmp/ml-status/L/t5.jpg at 27.6 m: no arm reaches the vehicle | Parked arms still stand about 3 m out (hinge placement) | both |
| L54 | Tower-avoidance yaw | **fixed** | src/flight/saturn.ts:76-95 towerYaw 1.7–9.7 s; src/world/towerLean.ts; tests/tower-yaw.test.ts; Learn src/learn/launch.ts:678 (6a02a7c, d212966) | The lean is too small to see on screen and the HUD shows pitch only | code |
| L64 | Condensation collar | **partly** | src/world/plumes.ts:188-195 machCollar, Mach 0.9–1.1 below 9–13 km (02ffbe2); /tmp/ml-status/L/c60.jpg (T+67 s): faint wisps only | Nothing like the bulbous white collar of KSC-69PC-397 at the stage joint; make it denser and larger around 60–70 s | both |
| L71 | Retrorockets | **fixed** | src/world/plumes.ts:211-235 (8 at S-IC sep 0.54 s, 4 on interstage 1.52 s); /tmp/ml-status/L/t163.jpg exhaust crown after separation; Learn src/learn/launch.ts:659 (02ffbe2) | Flash itself not caught on screen (0.54 s) | both |
| L91 | Suit radio check | **open** | src/data/radio.json:14 "Columbia, Houston. Loud and clear on all three suits."; queued at ready, src/flight/mission.ts:46; log entry "check" at −7631 s in my run | Wrong call sign and wrong station. No tape alternative exists | both |
| L94 | "Thrust is Go, all engines" | **fixed** | src/flight/mission.ts:57-58 heard.stage 175 s, :74 'staging' tape at 164 s; run log: staging 164, stage 175 (4f25923, 31c5b77) | Not listened to | both |
| L100 | Engine sound in space | **fixed** | src/sound/engineSound.ts:27-30 outside sound scales with air density, silent below threshold; cabin keeps rumble (2eb345e) | Not listened to | code |
| C15 | Go for TLI timing | **fixed** | src/flight/mission.ts:58 (`tli:met(2,26,38)`), :1101 fires the tape in parking orbit; ignition queues `restart` tape "We confirm ignition, and the thrust is Go" (:47, seen on screen /tmp/ml-status/C/pk-dawn.jpg). Commit 4f25923 | — | both (tape call order seen; 002:26:38 trigger read in code) |
| C23 | S-IVB propellant 0 kg after cutoff | **fixed** | src/ui/hud.ts:246-249,747 label "S-IVB · Usable propellant", comment cites 3,385 kg residual; seen /tmp/ml-status/C/pk-sahara.jpg, d-grid.jpg. Commit d212966 | — | both |
| C27 | Go for separation order | **fixed** | mission.ts:58 `extract:met(3,14,8)`, :1105 plays in `separate` phase; tape seen before the panels open /tmp/ml-status/C/d-grid.jpg (frames 4-5 at 003:14-003:17). Commit 4f25923 | Optional: crew "Sep complete" at separation not added | both |
| C35 | Latches on Eagle's ring | **fixed** | models/docking.mjs:22-24 latches drawn only `if(!lm)`; Eagle ring keeps 36 small bolt heads only (:17-21). Commit c074a77 | — | code (latches too small to judge in /tmp/ml-status/C/d-15.jpg) |
| C36 | Latch position on Columbia | **fixed** | models/docking.mjs:24-33 latch boxes at r-0.099…r-0.141, inside the ring; comment cites CSM News Reference p.136. Commit c074a77 | — | code |
| C42 | Go for LM ejection order | **fixed** | mission.ts:59 `detach:met(4,16,45)`; :663 `owed('detach',…)` logs it at 004:16:45 before the ejection impulse at GET.extract 15419.1 s = 004:16:59 (src/flight/transfer.ts:8); Armstrong "we are Sep[arat]ed" at 004:17:13 (:1104, seen /tmp/ml-status/C/f-3.jpg). Commit 4f25923 | Scripted-only fallback still fires 10 s after ejection (mission.ts:1107), only with authentic voices off | both |
| C53 | "Correction complete" too early (out) | **fixed** | mission.ts:1108 calls `fixed` when `s.path.pulse` ends; seen after burn end /tmp/ml-status/C/r-grid.jpg, o1-a.jpg. Commit 4f25923 | Words are AI ("Correction complete. Residuals look good."), not Armstrong's "burn completed" | both |
| C58 | Attitude balls frozen in coast | **fixed** | src/world/cabin.ts:119-128 `coastBall()` from `coastOrientation`; balls differ across 5 h–73 h /tmp/ml-status/C/r-grid.jpg. Commit 6a02a7c | — | both |
| C59 | DSKY V06 N62 in coast | **fixed** | cabin.ts:83 program 0 in coast, :117 display 'blank' outside boost; DSKY shows "00" and blank rows /tmp/ml-status/C/f-5.jpg, r-grid.jpg. Commit c074a77 | — | both |
| C62 | Moon's shadow view | **fixed** | src/flight/pace.ts:37-43 crossing slows at 073:17:24 for 6 s; screen shows corona glow and earthshine-lit Moon, stars visible /tmp/ml-status/C/k-05.jpg, k-08.jpg, e-12.jpg. Commit 6a02a7c | Corona is a smooth round glow without streamers; earthshine brightness not compared with AS11-42-6179; stop is at 073:17, not 071:34–072 when the crew photographed the corona. The lit part of the disc is earthshine under the opened exposure (src/world/celestial.ts:20-25, 42); its brightness looks close to daylight and was not compared with the photograph | screen |
| C78 | "Beautiful burn" timing | **fixed** | mission.ts:60 `tei:met(135,36,28)`, :1110 in `inward`; at ignition only scripted line (scripted map :71). Tape caption seen after TEI /tmp/ml-status/C/in-grid.jpg. Commit 4f25923 | — | both |
| C84 | "Correction complete" too early (return) | **fixed** | mission.ts:1108 (same rule, `inward`); caption seen after correction /tmp/ml-status/C/in-grid.jpg (160:37) | — | both |
| C90 | Crew strapped in for days | **fixed** | src/world/coastCrew.ts:7-21 unbelted away from burns, stations :26-34; LMP adrift at hatch window /tmp/ml-status/C/g-grid.jpg (007:36). Commit 6a02a7c. The stale Learn text is corrected: src/learn/making.ts "On the long coasts the crew float about the cabin, away from the burns, and are belted in before each burn", and no longer says they stay in their seats | Eating, sleeping and cleaning are still not shown (stated in Learn) | both |
| C91 | Empty neck hole in first person | **fixed** | Looking down shows harness and suit, no hole /tmp/ml-status/C/f-3.jpg. Commit 6a02a7c | — | screen |
| C95 | Call sign "Columbia" in scripted lines | **open** | src/data/radio.json:16,60,64,108,268,276,284,328 still "Columbia, …" from Houston; seen "Columbia, the return corridor looks good" /tmp/ml-status/C/h-grid.jpg | Change joined-flight lines to "Apollo 11, Houston"; re-voice | both |
| M29 | Direction of face-up yaw | **fixed** | src/flight/eagle.ts:38-70 (descentYaw, windows through south); tests/lander.test.ts:88 "Eagle yaws right..." passes (run on quintus at HEAD, 19/19 with landing-run); commit 94c7992 | Jet pattern direction not looked at on screen | code + test |
| M38 | Site hidden by structure in window | **fixed** | /tmp/ml-status/M/ap-60.jpg (102:42:34, LPD 45.5°, ground clear below the 40 mark), /tmp/ml-status/M/p64-a.jpg, /tmp/ml-status/M/fin-0.jpg; tests/lander.test.ts "nothing outside Eagle crosses the commander's scale down to the lower window limit" passes | — | both |
| M41 | Where P64 was aiming | **fixed** | src/flight/landingRun.ts:6-13 (computerAim 1,100 ft short); tests/landing-run.test.ts "aims 1,100 ft short, among the boulders" passes; fin-0.jpg shows West Crater ahead at takeover | — | code + test + screen |
| M43 | Boulder field and takeover not explained | **fixed** | src/ui/hud.ts:158-161, src/ui/task.ts:86-90 ("computer is steering into the rocks by West Crater"); src/flight/state.ts:47 chapter text; Learn src/learn/spacecraft.ts:199 | The takeover caption was not seen on screen: on Auto play the hold passes at once (fin-0.jpg shows no caption) | code; crater seen on screen |
| M44 | Forward speed in P66 | **fixed** | fin-0.jpg: 19.7 m/s (65 ft/s) at 102:43:13; fin-100ft run log: 2.82 m/s (9.3 ft/s) forward, 1.11 m/s (3.6 ft/s) down at 101 ft; tests/landing-run.test.ts:130-171 checks the callouts and 5°/16° pitch at 30/60/120 Hz, pass | — | both |
| M61 | Heading of landed Eagle | **fixed** | src/flight/terrain.ts:14 SITE_YAW 13.3°; src/flight/eagle.ts:76-80 restYaw; tests/site-frame.test.ts:22, landing-run.test.ts:180 assert d.yaw===restYaw | Shadow position relative to the commander's window not checked against a photo | code + test |
| M64 | "UNITED STATES" panel | **fixed** | models/apollo.mjs:118-127 (lmPlate on Quad I black bay); src/gpu/surface.wgsl:889-935 letters it; tests/eagle-finish.test.ts:32 "M64" | Not seen close on screen (my camera views were too far) | code + test |
| M79 | Flag at liftoff | **fixed** | src/world/flagFall.ts (lean from ignition, falls to rest); commit 4106192 | Not seen falling: liftoff camera looks up at Eagle (rise-2.jpg), flag out of frame | code only |
| M84 | "I have you on radar" | **open** | src/data/radio.json:246 unchanged; played as "AI · CMP" at rendezvous start (run log, rdv-0 at 124:29:15, mode guidance) | Change words to VHF ranging / sextant and re-voice | both |
| M90 | Which ship flew the docking | **fixed** | dock-0/dock-30.jpg: "You now fly Columbia as command module pilot. Eagle holds still for you.", gauge "SM RCS · PROPELLANT"; src/flight/docking.ts:64-75 takeColumbia, src/world/rcs.ts:243-249; commit 31c5b77 | — | both |
| E04 | Jettison bag | **fixed** | src/world/jettison.ts:9-20 (drops at "Got it", 109:18:53, rests at the place in AS11-40-5850); commit 5dcabb5; white bag beside the +x footpad in /tmp/ml-status/E/step-10.jpg, step-11.jpg | Nobody is seen handing it out, and there is no later push with a boot. Both are disclosed in making.ts:118 | both |
| E05 | LEC on the commander on the ladder | **fixed** | src/world/tether.ts:13-20, 50-80 (strap from the hatch sill to the neck-ring tiedown hook, unhooked after step-off, then tied off); 5dcabb5; strap visible from the chest to the hatch in /tmp/ml-status/E/land-7.jpg | Which strut it was stowed on is a stated estimate | both |
| E07 | TV picture from the MESA | **open** | No TV camera in models/ or src/world (grep for tv/television/camera in models/*.mjs finds nothing); Learn says "The simulation does not render a television picture" (src/learn/surface.ts:949) | No camera on the MESA and no black-and-white TV view of the ladder | code |
| E20 | Hasselblad sent down the LEC | **fixed** | src/flight/dataCamera.ts:7-20 (lineDown 1.2-4.4 s, mountAfter 4.4-6.6 s after step-off); src/world/tether.ts:66-80 (camera rides the strap, commander holds the end); 5dcabb5 | It is automatic and squeezed into about 5 s, a little after 109:24:40 game time, against 109:26:54-109:30:23. I did not catch it on screen | code |
| E21 | Camera worn on the chest | **fixed** | src/flight/dataCamera.ts:28-41 (chest from the contingency sample onwards; on the table only during the bulk sample and the last load); 5dcabb5 | The pilot never takes his turn with it. Disclosed in making.ts:118 | code |
| E22 | Taking photographs | **partly** | Briefing: "It leaves out some samples and the photography excursions" (src/ui/briefings.ts:47); Little West run takes 8 pictures (src/flight/crater.ts, 554526c); making.ts:118 "most of their photography" left out | There is no photo action at the mapped stations (panoramas, LM inspection, 5903 portrait). The briefing names "excursions" only, not the routine photography | code |
| E23 | Plaque | **partly** | Timeline marker "Plaque unveiled" 109:51:35 (src/flight/missionTime.ts:91-92); Learn 'plaque-call' (src/learn/surface.ts:956-967) says it is not drawn | No plaque on the strut, no unveiling, no tape of the reading | code |
| E24 | Moving the TV camera | **open** | No tripod, camera or cable in src or models (grep "tripod" finds nothing); disclosed in making.ts:118 | Tripod, camera, white cable and the move to 14.3 m from the flag are all missing | code |
| E25 | President's call | **partly** | Tapes 'president' 110:16:30 and 'honor' 110:17:44 played once the flag is up (src/flight/mission.ts:63, 1041-1042); timeline marker 110:16:02 (missionTime.ts:95); heard at 110:18:22 and 110:21:53 game time in /tmp/ml-status/E/bulk-grid.jpg | The commander is scooping the bulk sample during the call, and the two men do not stand by the flag. Disclosed in making.ts:118. Silent with authentic voices off (tape only) | both |
| E33 | Thigh pocket shape | **partly** | src/world/thighPocket.ts (cloth pocket, 5dcabb5); /tmp/ml-status/E/cont-0.jpg, step-12.jpg | It is now cloth, but still stands proud like a deep pouch, not flat on the thigh. The plan itself says it sits 8-10 cm too high | both |
| E43 | Direction the flag points | **open** | flagBearing preferred yaw .713 rad (src/flight/flagAccess.ts:70); measured flagYaw 0.770, flag at site (6.93, 8.04), the same as the audit's 0.770. In /tmp/ml-status/E/flag-13.jpg, seen from behind the flag towards Eagle, the fly is face-on, not edge-on | The fly should point about 24° south of east, towards Eagle. Change the preferred bearing by about 110° and re-check the crew paths in flagAccess.ts | both |
| E44 | The salute | **open** | The salute pose is still in the code (src/flight/flagProgram.ts:34 salute 21.5-24.6 s; src/world/flagKit.ts:147-156, the pilot's right hand). The staging is unchanged since the audit (flagKit.ts changed only in 4106192, for the flag falling at liftoff). /tmp/ml-status/E/flag-12.jpg | The pilot still salutes from the fly end while the commander holds the staff (src/flight/flagProgram.ts:34, src/world/flagKit.ts:147-156). Not a contradiction with making.ts:118: its "nobody salutes" refers to the President's call, where both men saluted | both |
| E61 | Seismic tape line | **fixed** | "flipped over" tape at seismicFlipAt=11.804 (111:02:08) and the 111:06:34 'arrays' tape when the panels open at 30.731 (src/flight/eva.ts:370,373; src/flight/science.ts:43-44); 4f25923 | none | code |
| E66 | "Documented" samples | **open** | One rock (basalt job, /tmp/ml-status/E/crat-bas-grid.jpg bottom row); disclosed in making.ts:118 "collects one large rock where the crew gathered about twenty" | A run of about 20 rocks with tongs in about 4 minutes, with 10072 as the one looked at closely | both |
| E78 | NASA emblem on the suit | **fixed** | src/world/suitPatches.ts:7-10 (the wearer's right, near the neck ring); 6a02a7c/c074a77; /tmp/ml-status/E/emblem-crop.jpg (blue emblem on the wearer's right beside the RCU, partly hidden) | none | both |
| E87 | Fast gait, time aloft | **partly** | src/flight/locomotion.ts:13-17 (lopeTime .714 s, lopeStance .275, so both boots off the ground for about 45% of the time); 1e9bb86. From these constants: about 0.32 s aloft per step and about 21 mm of rise, which matches docs/audit/gait.md:56 | 21 mm of rise is not yet a visible float. I did not watch it or measure it on screen | code |
| E88 | Cadence of the fast gait | **fixed** | locomotion.ts:15-17: 0.714 s between footfalls, a stride of about 2 m at 1.4 m/s, inside the Apollo 16 range of 35-52 strides a minute; 1e9bb86 | Not watched on screen | code |
| E93 | Eagle's heading | **fixed** | SITE_YAW 13.3°, with the survey, Sun and Earth turned into the site frame (src/flight/terrain.ts:9-21); the ladder faces about 257°; 94c7992; the MESA is in shade in /tmp/ml-status/E/step-10.jpg | none | both |
| E96 | Stars in the daytime sky | **fixed** | src/world/world.ts:239-245 (no stars between pdi and rise when the Sun is up); 1ba4b14; black sky in land-*.jpg, step-10.jpg, flag-12.jpg | The helmet view was not checked | both |
| E97 | Rocks | **fixed** | Mapped lettered, 0.5 m and 0.25 m rocks (src/flight/rocks.ts:47-60); invented rocks capped at 0.3 m within 130 m (rocks.ts:49, 76-82); d637a37; flag-12.jpg, crat-*.jpg | No count was made on screen | both |
| E98 | Craters near Eagle | **fixed** | 12 mapped craters (src/flight/terrain.ts:115-125, siteMap.ts, d637a37); random pits made worn and shallow (terrain.ts:126-146) | Small random pits are still dense (one per 6.7 m cell, 80% filled), but they are subdued | both |
| E103 | Lander foil close up | **partly** | Crumpled foil shader (src/gpu/surface.wgsl crinkle at k=67-69; 4106192); /tmp/ml-status/E/land-7.jpg, step-5.jpg, bulk-grid.jpg | It still reads as an orange and black blotch print rather than bright amber crinkled foil. The plan agrees that it is "less brilliant than in the photographs" | both |
| E105 | TV call at the start of the EVA | **fixed** | call('eva') at resumeAt (src/flight/firstStep.ts:16, 69); heard at 109:22:50 in the land run (log for /tmp/ml-status/E/land-6.jpg) | none | both |
| R17 | End of blackout on the radio | **fixed** | The invented "We read you again" line (radio.json:282) is never called anywhere in src. src/flight/mission.ts:75 queues the real Evans tapes "Houston through ARIA" at 195:07:15 and "Your DSKY reading, please" at 195:12:22 (commit 31c5b77). Radio log /tmp/ml-status/R/svc.log; image svc-04-entry.jpg | Armstrong's first answer at 195:12:31 is not played (nice to have). The dead "reacquire" entry is still in radio.json and guidance.json | both |
| R45 | Helicopters | **fixed** | src/flight/recoveryForce.ts:61-69 has helicopters 53 (Swim 1), 70 (Photo 1), 64 (Swim 2) and 66 (Recovery 1) on recorded times. src/sound/rotorSound.ts, src/audio.ts:298. Commit 6a02a7c. Images svc-14-splash.jpg, svc-15-splash.jpg show three or four Navy SH-3s, "64" legible | Rotor sound not listened to. Helicopter positions are estimates (stated in the code) | both |
| R50 | Final recovery call | **partly** | Default (authentic voices on): "water" plays the Public affairs tape "Apollo 11 is stable 1 now, stable 1" (archive.json "water"; mission.ts:1027; svc-13-splash.jpg) | With authentic voices off, radio.json:327-328 still plays the invented "Columbia, this is Recovery. We have you upright. Welcome home." The real Photo 1 Stable 1 call is not used | both |
| R60 | "Beautiful burn" (Collins) | **fixed** | mission.ts:65 tei=135:36:28; mission.ts:1110 fires it in the inward coast. Log tei.log: TEI script 135:23:42, tape 135:41:15 (step crossing at coast speed) | Logged about 5 min after the recorded time because of the coarse coast step; still after AOS, so acceptable | both (log) |
| R61 | "Go for DOI" (Aldrin) | **fixed** | mission.ts:64 doi=101:18:00; mission.ts:1061 and 686. Logs sep.log 101:18:14, loi.log 101:18:37; DOI burn 101:36:14 | — | both (log) |
| R62 | "Go for LM ejection" | **fixed** | mission.ts:64 detach=004:16:45, mission.ts:1106 and 663. Logs park.log 4:16:47, sep.log 4:16:45; release GET.extract 15419 s = 4:16:59 (src/flight/transfer.ts:8); "We are separated" tape 4:17:13 | — | both (log) |
| R73 | "Columbia" call sign in scripted lines | **open** | Default build plays AI Houston "Columbia, the return corridor looks good" at service separation (svc-00-orient.jpg; radio.json:268) and AI Houston "Columbia, Houston. Loud and clear on all three suits" before launch (radio.json:16, queued at mission.ts:46). With authentic voices off also radio.json:60, 64, 108, 276, 284, 328 | Change every joined-flight ground line to "Apollo 11" and regenerate the AI and synthetic clips for check and home (and park, tli, moon, entry for authentic-off) | both |
| R77 | Learn "intercom" model note | **fixed** | src/learn/controls.ts:638 now describes tape cuts, labelled AI voices or captions, synthetic voices when off, and 250 ms beeps; controls.ts:635 says about 250 ms. Image learn-intercom-0.jpg taken | — | code (image taken, not reviewed) |
| R96 | TEI article photo caption | **fixed** | src/learn/entry.ts:56; image learn-tei-0.jpg shows "The Moon after departure, with Mare Crisium left of centre. The right side cannot be seen from Earth." | — | both |

## Mostly acceptable rows (151)

| ID | Detail | Status | Proof (HEAD 4972762) | Still missing | Checked |
|---|---|---|---|---|---|
| L02 | Saturn V showcase | **fixed** | /tmp/ml-status/L/home-0.jpg: long white flame, cloud building | Cloud depends on L52 (HOLD 5d) | screen |
| L04 | Mission flag disclosure | **fixed** | src/ui/home.ts:31, src/ui/dialogs.ts:20 "Apollo 11 flew US markings."; home-0.jpg | — | both |
| L06 | Briefing claim | **fixed** | src/ui/briefings.ts:47 now names the game's choices and omissions (d212966); panel (L34) and ground (L14) fixed | — | code |
| L08 | Crane colours | **fixed** | models/complex.mjs crane jib 'gantry' red, cab and counterweight yellow (c074a77); /tmp/ml-status/L/t9.jpg | — | both |
| L15 | Disclosure of modern imagery | **fixed** | src/learn/launch.ts:200 states the 1969 photograph and present-day colour and far ground | — | code |
| L19 | Cloud edges | **open** | /tmp/ml-status/L/arm-0.jpg (top), gpad2.jpg (right), t12wide.jpg: speckled pixel edges on near clouds | Smooth the low-cloud edge sampling (dither/jitter) | screen |
| L20 | Distant thunderstorms | **open** | No storm, anvil or cumulonimbus code in src/world or src/gpu (grep) | Add a few distant storm towers offshore | code |
| L24 | Arm floor and rails | **partly** | /tmp/ml-status/L/arm-0.jpg, armv1-1.jpg: dark grating floor, red mesh rails | Yellow-and-black striped handrail of KSC-69PC-399 not seen; rails red rather than orange | screen |
| L25 | Invented signs on arm | **open** | scripts/markings.mjs:36-39 still has "MIND THE STEP", "HIGH VOLTAGE", "INTERCOM CREW ACCESS", "PAD 39A APOLLO 11"; /tmp/ml-status/L/arm-0.jpg "CAUTION HIGH VOLTAGE" | Remove signs with no photograph, or match photographed ones | both |
| L31 | White Room staircase, cupboards | **open** | /tmp/ml-status/L/arm-3.jpg: four striped steps still in the White Room; models/whiteRoom.mjs:66-67 "not a surveyed room plan" | Check against KSC-69PC-338 and other White Room photos; remove staircase if none shows it | both |
| L32 | PSIG gauge panels | **open** | scripts/markings.mjs:40-50 dial(); models/whiteRoom.mjs:126 gauge; dial visible at right of arm-3.jpg | Remove or replace with photographed equipment | both |
| L36 | MASTER ALARM and ABORT | **fixed** | scripts/panel.mjs lenses dark (c074a77); src/world/cabin.ts lights 'alarm' only with warnings, BOOST keeps CDR lamp dark; cab-0.jpg | — | both |
| L37 | DSKY before launch | **fixed** | src/world/cabin.ts:83 P02, :118 data rows 'blank' before launch; cab-0.jpg "02" with blank rows | — | both |
| L39 | Attitude balls | **partly** | src/world/cabin.ts:120 ball during launch {pitch, yaw:0, roll:0}; cab30.jpg | Roll programme and tower yaw not shown on the ball during ascent; error/rate needles not confirmed | both |
| L41 | Suited crew in couches | **partly** | /tmp/ml-status/L/cabR-0.jpg: dark glove, chest connectors | No suit hoses or comm cable to the couches (no hose drawing in the cabin crew code; grep src/world) | both |
| L43 | Hatch closing time | **fixed** | src/flight/missionTime.ts:8 hatchClose −2:07:11; src/ui/hud.ts:257 Open/Sealed; src/flight/mission.ts:236 advances the clock | Not seen on screen | code |
| L46 | "Start countdown" wording | **fixed** | src/ui/hud.ts:126 "Ready for launch — Launch control ran the count" (d212966) | — | code |
| L56 | "Clock" and "Tower cleared" | **fixed** | src/data/archive.json clock, towerClear; src/flight/mission.ts:74; run log clock 4 s, towerClear 11.3 s; t9.jpg caption "Roger. Clock." (31c5b77) | Not listened to | both |
| L57 | Launcher deck water | **fixed** | src/world/plumes.ts:167 deckSpray from liftoff (02ffbe2) | Cannot be told apart from the cloud on screen | code |
| L61 | First-stage top dome | **open** | models/saturn.mjs:161 unchanged since the audit (git log 4a2f0d3..HEAD) | Check dome height against a dimensioned S-IC drawing | code |
| L66 | First-stage plume at altitude | **fixed** | /tmp/ml-status/L/t110.jpg (30.9 km): wide, flared, streaked plume; g40.jpg (16 km) (02ffbe2) | No gas curling back to the base | screen |
| L72 | Second-stage plume | **partly** | /tmp/ml-status/L/t180.jpg, t320.jpg: pale blue-white glow, less saturated than before | Still a bright visible plume; make it faint, nearly clear | screen |
| L76 | Camera T+5 to T+8 min | **fixed** | /tmp/ml-status/L/t320.jpg after a Cockpit→Exterior toggle: full vehicle and Earth | — | screen |
| L80 | Arming separations | **fixed** | src/ui/task.ts:24-26 "On Apollo 11 the Saturn computer ... by itself" | — | code |
| L81 | Steering trim | **fixed** | src/ui/axes.ts:24 only Nose up/down in manual TLI; no trim buttons in ascent screenshots (2a66498) | — | both |
| L84 | "Terminal count" label | **fixed** | src/flight/state.ts:27 'Final count'; tm3.jpg | — | both |
| L88 | Commander's seat view | **fixed** | With L34; cab-0.jpg | — | screen |
| L90 | Boarding lines | **open** | src/data/radio.json:2-9 "welcome", "cross" unchanged; queued at src/flight/mission.ts:46, :639; arm-0.jpg "AI · LMP Watch your step on the swing arm." | Aldrin was not on the arm. Replace with Wendt's or the test conductor's words, or one line with the right speaker | both |
| L93 | Max-Q call | **partly** | Tape "maxq" (PA commentary) at 94 s with authentic voices (src/flight/mission.ts:74, 31c5b77) | With authentic voices off, the invented AI line "You are past peak dynamic pressure" still plays (radio.json:34, mission.ts:1156) | code |
| L95 | "Guidance has converged" | **fixed** | heard.guidance 224 s (mission.ts:58); run log 224 | — | both |
| L96 | "Staging, and ignition" | **fixed** | heard.second 555 s; run log 555 | — | both |
| L97 | Cutoff and orbit call | **fixed** | 'seco' tape 702 s then 'park' tape 711 s (mission.ts:62, 1102-1103); run log | With voices off a scripted 'park' line plays at 700 s | both |
| L98 | Missing key calls | **fixed** | archive.json skirt, visual (incl. Collins's window), goStaging, staging; run log 164, 193, 208, 532 s (31c5b77) | Not listened to | both |
| L108 | Guidance article yaw | **fixed** | src/learn/launch.ts:678 | — | code |
| L109 | Launch controls article | **fixed** | src/learn/controls.ts:273-275 matches the modelled lamps | — | code |
| L110 | Intercom article 74/72 ms | **fixed** | src/learn/controls.ts:635, 638 "about 250 ms" | — | code |
| L111 | Staging article retrorockets | **fixed** | src/learn/launch.ts:659 "eight retrorockets" | — | code |
| C02 | Orbit growth from venting | **open** | No venting term in src/flight (grep); src/learn/orbits.ts:325 still describes a fitted orbit | Slow altitude rise to 105.8 nmi at restart | code |
| C05 | Sahara colour | **partly** | Desert now tan /tmp/ml-status/C/pk-sahara.jpg, but mauve-purple streaks remain /tmp/ml-status/C/pk-chase.jpg. Commit 31c5b77 | Remove remaining purple patches; compare with AS11-36-5355 | screen |
| C09 | Stars beside sunlit stage | **fixed** | src/world/world.ts:67,239-245 hides stars when sunlit; no stars in /tmp/ml-status/C/pk-sahara.jpg, e-grid.jpg; stars shown in the Moon's shadow e-12.jpg as Armstrong said. Commit c074a77 | — | both |
| C10 | Procedural star field | **open** | src/learn/orbits.ts:281 "procedural star field"; no catalogue or Venus in src (grep "venus" empty) | Bright-star catalogue and Venus | code |
| C19 | Dawn Pacific colour | **fixed** | Dark blue sea under a thin red band /tmp/ml-status/C/pk-dawn.jpg. Commit 31c5b77 | — | screen |
| C20 | J-2 plume at TLI | **partly** | Plume now white-grey, not blue, but still a large bright opaque cone /tmp/ml-status/C/pk-dawn.jpg; src/world/plumes.ts:58-77 | Much fainter vacuum plume; flicker from window 5 | both |
| C22 | Player pitch control in TLI | **fixed** | src/ui/task.ts:83 "On Apollo 11 the Saturn computer flew this burn. Steering it yourself is a game option." Commit d212966 | — | code |
| C29 | Separation debris | **open** | No flakes after panel jettison /tmp/ml-status/C/d-grid.jpg; plumes.ts:125-157 flakes are launch ice only | Sparse sunlit debris around the S-IVB/SLA after 003:17 | both |
| C31 | Who flies the docking | **fixed** | task.ts:79 "On Apollo 11 Mike Collins flew this from the left seat." Commit d212966 | — | code |
| C32 | Left-seat change | **fixed** | src/flight/clothing.ts:12-15 `firstDocking=[003:05,003:40]`, :35-38 CMP in left seat then. Commit 31c5b77 | — | code |
| C46 | S-IVB fate | **fixed** | src/flight/missionTime.ts:59-62 evasive, LOX dump, slingshot; src/learn/launch.ts:489 paragraph. Commit c074a77 | — | code |
| C55 | "New coordinates are aboard" | **open** | src/data/radio.json:98-101 unchanged | Use "everything's looking good from our standpoint for your burn" or tape | code |
| C63 | Eclipse article photo | **fixed** | src/learn/orbits.ts:247-249 AS11-42-6179 with Apollo 11 caption; Apollo 12 image kept as alternative. Commit c074a77 | Crew quotes not checked | code |
| C64 | TV broadcasts | **fixed** | missionTime.ts:63-68 broadcasts at 010:32, 033:59, 055:09; src/learn/surface.ts:937-953 "tv-broadcast" article. Commit c074a77 | No TV picture (disclosed) | code |
| C65 | Entering Eagle on day 3 | **fixed** | missionTime.ts:69 "Entering Eagle" 055:38:42 | Not shown as a scene, timeline only (the audit asked for this) | code |
| C66 | Go for LOI timing | **fixed** | mission.ts:59 `moon:met(75,30,46)`, :1123 | — | code |
| C71 | Map scale | **fixed** | src/ui/chart.ts:34 "Not to scale"; seen /tmp/ml-status/C/k-grid.jpg. Commit d212966 | — | both |
| C73 | Viewer default picture | **fixed** | src/main.ts:385 opens `EarthGallery(renderer,11)`. Commit c074a77 | — | code |
| C79 | Ullage before TEI | **open** | No ullage/settling for the SPS in src (grep "ullage" only launch files) | Aft RCS +X firing from about 17 s before TEI ignition | code |
| C86 | Dark exterior views | **partly** | Outward craft sunlit /tmp/ml-status/C/e-grid.jpg; inward 136–142 h still backlit, nearly black /tmp/ml-status/C/h-04.jpg; 165 h and 192 h lit (h-grid.jpg) | Put the tracking camera on the sunlit side early in the return coast | screen |
| C87 | Life on the way home | **fixed** | missionTime.ts:99 "Live TV: how to eat and drink in space" 155:36:16; surface.ts:946 food note. Commit 493ee1c | Rest not mentioned | code |
| C88 | Suits come off | **fixed** | clothing.ts:11 `suitOff=[8h,7h,8h]` (CDR, LMP, CMP). Commit c074a77 | — | code |
| C93 | Columbia's finish | **fixed** | Mirror-bright silver CM in sunlight /tmp/ml-status/C/e-grid.jpg, pk-sahara.jpg | — | screen |
| C97 | Engine sound outside | **fixed** | src/sound/engineSound.ts:28-30 exterior path scales with air density, silent in vacuum; cabin keeps 0.42 rumble. Commit c074a77 | Nobody has listened | code |
| C104 | Missing timeline events | **fixed** | missionTime.ts:59-68 evasive burn, S-IVB dump and slingshot, TV, corona (071:34); :66 "Slow thermal roll begins" 010:58:19 (Flight Journal, Collins: "PTC is started now"), the time the game already uses in src/world/coastAttitude.ts | The roll stop (024:02:13) has no marker | code |
| M04 | LOI/circularisation speech | **open** | src/data/radio.json:110,114; loi-orbit.jpg shows "AI · LMP We've got a bound orbit. Look at those craters." | Invented crew words still voiced; use onboard words or make them Guide captions (drop from src/data/guidance.json) | both |
| M10 | Surface at 15 km | **partly** | pdiext-0.jpg (exterior at 15.1 km: crisp relief and craters); pdi-start.jpg (window at 15.1 km: soft, low contrast) | Window view at PDI is soft; the crew timed landmarks through it | screen |
| M12 | Stars beside sunlit Moon | **fixed** | src/world/world.ts:240-245; src/gpu/sky.wgsl:313-315; loi-orbit.jpg, pdiext-0.jpg, undock-*.jpg show no stars | — | both |
| M14 | Engine sound outside | **fixed** | src/audio.ts:312-321 (Moon: altitude undefined) + src/sound/engineSound.ts:27 (no air → silent when realistic, on by default src/ui/kit.ts:49); commit 2eb345e | Not listened to | code only |
| M15 | Gear deployment time | **open** | src/ui/hud.ts:149 "Deploy gear and undock"; src/flight/gear.ts gearTime 1.46 s; run: gear at 100:11:58, undock 100:12:03 | Gear at 098:14:35 as its own step | both |
| M16 | Gear call | **open** | src/data/radio.json:126 "Four legs down and locked. Descent engine armed." played as AI · LMP (run log 100:11:58) | Real words, drop "engine armed" | both |
| M18 | Undocking radio | **fixed** | src/flight/mission.ts:62 undock 100:18:01, wings 100:18:04; :1062-1063 | Not heard | code only |
| M19 | Who backs away | **open** | src/world/rcs.ts:265-266 Eagle's jets push; src/world/vehicles.ts:92-123 moves Eagle off Columbia; undock-60/150.jpg | Columbia should carry the drift and fire to stop at 40 ft | both |
| M20 | Inspection turn | **open** | src/flight/docking.ts:52-55 one 360° yaw only | Pitch-over so Columbia sees the legs (AS11-44-6574) | code + screen |
| M23 | DOI radio | **fixed** | src/flight/mission.ts:59 doi 101:18:00, :1061 | Not heard | code only |
| M28 | Ignition/throttle-up speech | **open** | src/data/radio.json:138,142; pdiext-0.jpg "AI · LMP Descent engine is running. Good pressure." | Aldrin's "Throttle up. Looks good!" words or tape | both |
| M30 | Yaw timing and rate | **fixed** | src/flight/eagle.ts:51-70 faceUp 221/265/294 s; tests/lander.test.ts:88 asserts slow uneven start, 4-5°/s at lock-on, end 102:37:59 | — | code + test |
| M33 | Other four alarms | **partly** | 1201 tape with "We're Go. Same type" at 102:42:19 (src/flight/mission.ts:63,1194; run log delivered at 369739 s); lamps src/world/lmCabin.ts:69-72 | DSKY never shows the alarm code (registers lmCabin.ts:58-61); the two 1202s at 102:42:43/58 have no call | both |
| M37 | "Go for landing" call | **partly** | Duke tape at 102:42:08 (mission.ts:59,1193; ap-60.jpg) | Armstrong's "P64" at 102:41:35 missing (scripted approachMoon line suppressed with tapes on) | both |
| M39 | LPD angles | **fixed** | ap-60.jpg LPD 45.5° at 540 m/102:42:34; tests/landing-run.test.ts:40-80 (47° at 566 s, 35° at 750 ft, 33° at 700 ft) | — | both |
| M40 | Redesignation control | **fixed** | src/flight/pilot.ts:69-84 clicks of 0.5°/2°; tests/landing-run.test.ts "redesignation moves the target half a degree..." | — | code + test |
| M46 | Callouts vs HUD | **fixed** | fin-100ft run: "100 feet, three and a half down, 9 forward" with HUD 1.11 m/s down, 2.82 m/s ground speed; landing-run.test.ts:168-169 | — | both |
| M47 | "Rate of descent is high" | **fixed** | src/flight/pilot.ts:191-194 only after 3 s of sink under the player's control; not in Easy run log | Note: "Watch that horizontal drift" (AI) still fires in the Easy run at 102:45:24 (pilot.ts:195), not an Apollo 11 call | both |
| M49 | Low-level quantity light | **open** | no DES QTY lamp (lmCabin.ts:66-75 warning set), no call in radio.json/archive.json | Lamp at 102:44:28 and Aldrin's "Quantity light" | code |
| M50 | Propellant readout | **fixed** | src/ui/hud.ts:249,747 "Descent · Usable propellant"; landed-0.jpg. Learn "lunar-landing" now explains it: 770 lb is all that was left in tanks and pipes, the engine could not burn all of it (50 s of burning left, Mission Report 9.8.3), and the gauge counts only what could be burned | none | both |
| M54 | "Ten feet. Easy does it." | **partly** | Aldrin "40 feet, down 2 1/2. Picking up some dust" tape added (src/flight/tapeCalls.ts:6); "low" AI line still fires at 10 ft (pilot.ts:190, run log 102:45:33) | Replace with "20 feet, down a half", "drifting forward just a little bit" | both |
| M57 | Sideways motion at touchdown | **fixed** | src/flight/landingRun.ts:46-77; landing-run.test.ts:175-176 (2.1 ft/s left, touchdown 754.9 s) | — | code + test |
| M65 | Flag on descent stage | **fixed** | models/mesaHinge.mjs:74, src/gpu/surface.wgsl:890 (0.56×0.3 m, upper MESA blanket, no frame); landed-0.jpg; eagle-finish.test.ts:45 | Size and height not measured against AS11-44-6574 | both |
| M66 | Descent-stage colours | **partly** | models/apollo.mjs:103-116: Quad I black panels, Quad III dark blanket, amber film on the corner faces; undock-60.jpg | Science and MESA bays and corners still read amber in orbit views; not compared bay by bay with 6574/6581/6584 | both |
| M67 | Ascent-stage finish | **partly** | commit 4106192 (riveted skin, kit finishes lmSkin/lmSkinPale); undock-60.jpg, dock-30.jpg tan-grey and black | Tape seams and foil wrinkles on the ascent stage not seen; plan says foil still less brilliant | screen |
| M68 | Latches on Eagle's ring | **fixed** | models/docking.mjs:22-24 latches only when !lm | — | code only |
| M76 | Cabin view while docking | **superseded** | M90: player now docks from Columbia's left seat with the COAS reticle (src/world/cabin.ts:153,235,266); Cockpit button present in dock-30.jpg | Inside view during docking not captured | code + screen |
| M80 | Debris at staging | **open** | rise-2.jpg: clean; no debris effect in src/world | Insulation scraps for the first seconds | both |
| M81 | Liftoff clearance radio | **partly** | Real tape "cleared for takeoff..." and Aldrin's "5, Abort Stage, Engine Arm, Ascent, Proceed" now play (archive.json rise, abortStage; rise-2.jpg) | Clearance plays on entering the ascent chapter at about 111:39 (mission.ts:272-273; run log t=401956), 12½ h before 124:04:51; only "5..." of the count | both |
| M82 | "26, 36 feet per second up" | **fixed** | mission.ts:65,1170; run log aps at liftoff+8.2 s, rise-9.jpg at 124:22:11 | — | both |
| M89 | Turn to docking attitude | **partly** | src/flight/rendezvous.ts:20-34 roll then pitch-over, gimbal-lock time 127:53:21; Learn "docking" now has a paragraph on it, from Flight Journal 127:53:21 ("Oh, it's going to go gimbal lock!", then the switch to the backup guidance) and Armstrong's "a goof on our part" in the technical debrief | No light or notice at the gimbal lock in the game | code only |
| M92 | 15° swing after capture | **fixed** | src/flight/docking.ts:13-16 retractStart 3 s in lunar docking; src/world/rcs.ts:166-175 swing after the bottle | Not seen on screen | code only |
| M95 | Hard-dock speech | **fixed** | archive.json rejoin (Collins "That was a funny one..."), queued at link (mission.ts:50); run log at 128:03:09 | Plays ~80 s before its 128:04:29 time (acceptable) | both |
| M96 | Crew transfer | **fixed** | src/flight/rendezvous.ts:216-226 six dated steps shown by hud.ts:104 | — | code only |
| M99 | Phase name | **fixed** | src/flight/state.ts:34 tei:'Lunar departure' | — | code |
| M105 | Learn: LPD | **fixed** | src/learn/controls.ts:324 | — | code |
| M108 | Learn: lunar landing | **fixed** | src/learn/spacecraft.ts:199-200 (West Crater, boulders, manual, 770 lb, now also "about 1,100 feet (340 m) farther along than planned", Mission Report 5.3 and summary) | none | code |
| M109 | Chapter text vs HUD | **fixed** | state.ts:47 "Take over 175 metres up"; fin-0.jpg HUD 173.7 m | — | both |
| E10 | Docking lights lit | **open** | 'redLamp' and 'green' boxes are emissive materials (models/apollo.mjs:194-195; models/kit.mjs:50); green and red glow on Eagle in /tmp/ml-status/E/land-3.jpg, flag-12.jpg, flag-13.jpg | Use unlit lens materials on the surface | both |
| E15 | First print close-up | **open** | /tmp/ml-status/E/step-8.jpg: deep, sharply ribbed, brightly lit print | Make it a few mm deep and darker; it is in Eagle's shadow | screen |
| E16 | Ground at the foot of the ladder | **fixed** | No invented pits within 5 m of the +x footpad (src/flight/terrain.ts:7, 160-163) | none | code |
| E26 | Aldrin's mobility test | **open** | Pilot stands at the table during the bulk sample (bulk-grid.jpg); listed as left out in making.ts:118 | Runs, lopes and kangaroo hops between the MESA and the TV | both |
| E27 | Bootprint experiment and LM inspection | **open** | As E26; the pilot idles (c3c117b adds idle motion only) | Bootprint photos and the strut inspection by the pilot during the bulk sample | both |
| E28 | Little West Crater run | **fixed** | src/flight/crater.ts (554526c, 94c7992); optional after the reflector; the commander walks 60 m → 15 m to the rim in /tmp/ml-status/E/crat-bas-grid.jpg | The bowl lacks its boulders (making.ts:81) | both |
| E29 | Items left on the surface | **fixed** | Learn mentions the 111:37 packet with the Apollo 1 patch, medals, disk and olive branch (src/learn/surface.ts:398) | Not shown in play. The audit allows a Learn mention | code |
| E37 | "Magnificent desolation" | **fixed** | 'desolation' tape 109:43:16 (src/data/archive.json:486-492; src/flight/mission.ts:63, 1040); public/assets/radio/archive/desolation.mp3 | Silent with authentic voices off. Not heard | code |
| E49 | Foot caught in the TV cable | **open** | No cable (see E24) | Comes with E24 | code |
| E55 | Reflector handle as left | **open** | No change to the reflector handle since the audit (commits to instruments.ts and science.ts since 4a2f0d3 do not touch it) | Lower the rod to the angle in AS11-40-5952 when released | code |
| E60 | HUD "Cells deployed" | **fixed** | Counts a wing once it is visibly open (src/ui/hud.ts:301-306) | none | code |
| E62 | Reflector tape line | **fixed** | laserSet tape at levelAt=18.271 (src/flight/eva.ts:371-372; science.ts:42) | none | code |
| E67 | Total returned | **fixed** | HUD "record 21.55 kg" (src/ui/hud.ts:320); seen in every EVA shot | none | both |
| E72 | Close-up (Gold) camera | **open** | Only in the Learn caption (src/learn/surface.ts:85) | Camera near the MESA or the reflector, and the magazine put in the pocket at 111:24 | code |
| E81 | Visor tint | **partly** | Tint moved towards gold (src/gpu/surface.wgsl:1117-1121, c074a77: goldReflect .42/.28/.12); /tmp/ml-status/E/visor-crop.jpg | It still reads amber-brown and dim against the pale gold mirror of AS11-40-5903 | both |
| E82 | Suit colour | **partly** | Suits light grey in sunlight in flag-12.jpg, bulk-grid.jpg | Not the brilliant white of 5903 in the tracking view. Plan 4g lists it as partly done | screen |
| E84 | Cuff list wording | **fixed** | src/world/cuffChecklist.ts: both cards now use the words and order printed on the cuffs in S69-38898 and S69-38937 (opened, read on the 889 x 726 and 861 x 792 detail images); the glyph set has letters only, so slashes and brackets are spaces and long lines are shortened to 15 and 16 characters. Learn "glove" already says the cards use shortened lists | Each card shows 12 lines of the 28 and 17 on the real cuffs | code |
| E92 | Starts and stops | **fixed** | Lope braking 0.72 m/s² (src/flight/eva.ts:309, 848), so a stop from 1.4 m/s takes about 2.7 paces, inside the 2-4 paces of the ALSJ | Not watched on screen | code |
| E100 | Soil texture and colour | **open** | src/gpu/regolith.wgsl unchanged since the audit; soil reads smooth grey in flag-12.jpg, cont-6.jpg | Centimetre-scale clods and a slightly warmer tone | both |
| E112 | Briefing claim | **fixed** | "the moonwalk is shortened. It leaves out some samples and the photography excursions" (src/ui/briefings.ts:47), with the full list in Learn making-omissions (making.ts:118) | The briefing does not name the plaque, the TV move or the mobility test (they are in Learn) | code |
| E115 | Learn gaps | **fixed** | Articles 'tv-broadcast' (surface.ts:937), 'plaque-call' (956), camera (972); items left (398) | none | code |
| R3 | SM passing the crew | **open** | src/world/reentry.ts:95 `serviceRemnant` stops drawing the SM after 118 s (`s.age>118`); nothing brings it back near 194:54:40. svc-01-orient.jpg shows CM alone | SM pass through the window view near 194:54:40, rotating with jets firing | code (+ screen absence) |
| R6 | RCS plumes in vacuum | **open** | svc-00-orient.jpg: thick white cone-shaped clouds from every SM jet at separation | Thin vacuum plumes; optional visibility aid | screen |
| R20 | Shed material in the wake | **partly** | ent-peak2.jpg (41.7 km) shows a thinner wake; svc-03-entry.jpg (60 km) and svc-04-entry.jpg (66 km) still show a grainy, speckled streak field | Smooth the wake and keep only a few isolated sparks | screen |
| R21 | Sea and clouds during second peak | **fixed** | ent-peak2.jpg at 41.7 km, 5.94 g: sea and cloud below stay dark blue, no rust cast. Commit 01f9345 (return sky) | — | screen |
| R23 | DSKY during entry | **fixed** | src/world/cabin.ts:114-118 blanks data rows in entry and shows noun 43 on the drogues; cabin.ts:138 splashFix 13.30 / −169.15; cabin.ts:213-222. Commit d212966/c074a77. Image entc-p67.jpg: P67 with +1330 and −16915 | Entry nouns 63/64/67 during the hot phase are not shown (blank instead, acceptable) | both |
| R26 | Cover jettison hidden by caption | **partly** | ent-cover.jpg: cover and capsule clear of the text at the instant of release. ent-cover2.jpg 0.25 s later: radio caption covers the lower capsule and the cover leaves the frame behind the Cockpit button | Reframe (camera lower/wider) or lift the message column for the cover and the burn-off | screen |
| R27 | Drogue colour and framing | **open** | svc-06-drogue.jpg: both drogues tan-brown in the dawn light; both in frame | Whiten the drogue fabric | screen |
| R30 | Propellant burn-off visible | **open** | ent-burnoff.jpg and svc-08-mains.jpg: text "Ten control jets are burning off residual propellant" while the capsule is at the very bottom, hidden by the caption; no jet plume visible. Firing is modelled (src/world/commandJets.ts:76) | Frame the capsule during the dump or a close view; make the jets visible | both |
| R39 | Stable II waterline | **open** | svc-11-splash.jpg: in Stable II the whole heat shield and a band of the side ride above water | Lower the inverted hull to the KSC-69PC-466 waterline (visual judgement) | screen |
| R43 | Entry scorching on the CM | **open** | svc-05-entry.jpg, svc-12-splash.jpg: even gold-orange cone all round with dark streaks near the base; no pale straw/silver leeward side. No windward/leeward term in the CM material (grep of src/gpu, src/world) | Lopsided char: dark windward, pale straw leeward with silver remnants | both |
| R46 | Swimmers, sea anchor, collar | **fixed** | src/flight/recoveryForce.ts:11-21 recorded times, src/world/recoveryForce.ts:92-118 swimmers; svc-15-splash.jpg shows orange collar, swimmers and sea-anchor line; hud.ts:215 recoveryNews. Commit 6a02a7c | — | both |
| R48 | Egress, garments, pickup | **fixed** | src/ui/dialogs.ts:129 "The real hatch opened at 195:49 and the crew reached the recovery ship at 196:21"; svc-16-complete.jpg | Isolation garments not named (minor) | both |
| R49 | Splashdown radio | **partly** | Tapes now play: Hornet 195:15:03, "Apollo 11 at 1,500 feet" 195:17:24, Swim 1 Stable 2 195:18:47, PAO Stable 1 (mission.ts:75, 1024-1027; svc.log) | Still AI lines "We're in the water", "There she goes. We're coming up", "Both compressors are on"; no "Splashdown!" or Air Boss clip. "1,500 feet" tape plays at 285 m (935 ft) altitude (svc-09-mains.jpg) because it is tied to clock time | both |
| R51 | Flight report | **partly** | dialogs.ts:130-132: samples now "16.190 kg · record 21.55 kg" with a note on omitted samples (svc-16-complete.jpg) | No historical values beside peak g, heat flux, splashdown speed, water contact, flotation | both |
| R63 | "Go for TLI" | **fixed** | mission.ts:64 tli=2:26:38, mission.ts:1101 in park; park.log 2:27:48, restart tape 2:44:16 | — | both (log) |
| R64 | "Guidance has converged" | **fixed** | mission.ts:64 guidance=0:03:44, mission.ts:1161 in sii | — | code |
| R69 | Armstrong laugh on jump | **fixed** | src/ui/kit.ts:49 jumpLaugh:false; src/sound/missionVoices.ts jumpReaction plays it only if enabled; dialogs.ts:75 explains | — | code |
| R71 | Labels with authentic voices off | **fixed** | src/sound/missionVoices.ts:75 "Simulated · role" | — | code |
| R72 | Cloned voices disclosure | **fixed** | src/ui/dialogs.ts:79 "labelled AI voices that imitate the real crew" | Rights to imitate the crew still unsettled: owner decision, not code | code |
| R74 | Pre-launch voice check role | **open** | radio.json:14-16 role "Houston"; AI voice plays at ready (mission.ts:46) | Change to the spacecraft test conductor / Launch Control, re-voice | code |
| R76 | Tones added to tape | **fixed** | src/ui/dialogs.ts:72 "The game adds the radio beeps around some ground calls." | — | code |
| R84 | EVA start, plaque, President markers | **fixed** | src/flight/missionTime.ts:81 Hatch open 109:07:33; plaque unveiled 109:52:19 and "Plaque read aloud" 109:52:40; Call from the President 110:16:30. SP-4029 rows opened: the earlier 109:51:35 is the television focus and 110:16:02 is the end of the pilot's mobility test, so both markers were a minute early. Learn "plaque-call" and "tv-broadcast" times corrected to match (the camera was redeployed at 109:59:28) | none | code |
| R85 | End marker label | **fixed** | src/ui/timeline.ts:223 "24 Jul · Upright" | — | code |
| R86 | Chapter name | **fixed** | src/flight/state.ts:51 chapter "Entry" | — | code |
| R87 | Chapter 4 wording | **fixed** | src/flight/state.ts:44 "Turn Columbia around and extract Eagle." | — | code |
| R88 | Flight manual on staging | **fixed** | src/ui/dialogs.ts:180 "On Apollo 11 the Saturn's own computer sequenced these events, so arming is a game simplification." | — | code |
| R89 | Briefing claim | **fixed** | src/ui/briefings.ts:47 lists original commander, flag choice, shortened moonwalk, omitted samples and photography | — | code |
| R90 | HUD units | **fixed** | src/ui/dialogs.ts:104 Settings note on metric readouts vs 1969 feet and nautical miles | — | code |
| R92 | Fictional commander | **fixed** | src/ui/dialogs.ts:172 (manual) and briefings.ts:47 | — | code |
| R93 | Mission flag disclosure | **fixed** | src/ui/dialogs.ts:20 and src/ui/home.ts:31 "Apollo 11 flew US markings." | — | code |
## Work list

Each group below owns its own files, so different groups can run at the same time. Where two groups need the same file, the shared file is named and given to one group only. `src/flight/mission.ts` belongs to group B alone. `src/data/radio.json` belongs to group A alone. Every group should finish with `npm run check` and the full `npm test` in its own remote directory, and with screenshots for anything visible. Tape clips and new AI voices must be heard by a person before they count as done. If a fault is put right, the text in `src/learn/making.ts` must be corrected too (group C owns that file, so tell group C).

Model: **Sonnet** for small, well-specified changes, **Opus** for modelling, shaders, scenes and camera, **Fable** for crew movement, physics and the hardest graphics.

### Ready to start

**A. Scripted words and call signs** · Sonnet · IDs: L90, L91, L93, C55, C95, R73, R74, R50 (voices off), M04, M16, M28, M54, M84, plus the "drift" line and the dead "reacquire" entry (R17 cleanup)
- Files: `src/data/radio.json`, `src/data/guidance.json`, `src/flight/pilot.ts` (only the `drift` call at line 195), regenerated clips under `public/assets/radio/`.
- Do: "Apollo 11, Houston" for every ground call while the ships are joined (lines 16, 60, 64, 108, 268, 276, 284, 328). Make the voice check the spacecraft test conductor at the Cape, not Houston (L91, R74). Give the boarding lines to Wendt or the test conductor, never the LMP (L90). Replace the invented max-Q line with the PA words (L93). "Everything's looking good from our standpoint for your burn" (C55). "I have VHF ranging on you" (M84). Drop "Descent engine armed" (M16). Use the real words or Guide captions for M04, M28 and M54 ("20 feet, down a half"). Replace the Recovery line with the Photo 1 "Stable 1" words (R50). Call `drift` only when the player flies. Remove the unused `reacquire` entry.
- Sources: [AFJ launch](https://www.apollojournals.org/afj/ap11fj/01launch.html), [AFJ 002:26:38](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0022638), [AFJ 026:39:30](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html#0263930), [AFJ landing prep](https://apollojournals.org/afj/ap11fj/16day5-landing-prep.html), [ALSJ landing](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html), [AFJ entry](https://apollojournals.org/afj/ap11fj/27day9-entry.html).
- Verify: grep `radio.json` for `"Columbia,` outside the undocked lines. Run `chapter=ready`, `loi`, `pdi`, `return` and `service` with authentic voices on and off and read `flight.s.log`.
- Needs the owner: AI voices must be generated again and heard.

**B. Tape timing and new tape clips** · Sonnet · IDs: M33 (calls), M37, M49 (call), M81, R49, E23 (the reading), plus the heat-check line and the 1,500 ft trigger found above
- Files: `src/flight/mission.ts`, `src/flight/tapeCalls.ts`, `src/data/archive.json`, new clips under `public/assets/radio/archive/`.
- Do: add Armstrong's "P64" at 102:41:35 (M37) and Aldrin's "Five percent. Quantity light" at 102:44:45 (M49). Add calls for the 1202 alarms at 102:42:43 and 102:42:58 (M33). Play "cleared for takeoff" when the clock reaches 124:04:51, not on entering the chapter (M81). Add "Splashdown" and the Air Boss clip, and tie "1,500 feet" to 457 m altitude (R49). Add the tape of the plaque reading at 109:52:40 (E23). Give the heat-shield check its own line or none (`mission.ts:746`).
- Sources: [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) table 5-I, [ALSJ landing](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html), [ALSJ launch](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.launch.html), [ALSJ first steps](https://apollojournals.org/alsj/a11/a11.step.html), [AFJ entry](https://apollojournals.org/afj/ap11fj/27day9-entry.html).
- Verify: the call log of `chapter=pdi`, `return`, `service` and `eva=flag`. Add tests on the trigger times.
- Needs the owner: every clip must be heard.

**C. Learn, timeline, reports and on-screen text** · Sonnet · IDs: C104, C90 (stale text), R51, R84, E22 (wording only), E84, M89 (Learn note), M50 and M108 (minor)
- Files: `src/learn/*.ts` (including `making.ts`), `src/flight/missionTime.ts`, `src/ui/dialogs.ts`, `src/ui/briefings.ts`, `src/world/cuffChecklist.ts`.
- Do: add a marker for the start of the thermal roll, after looking up its time (C104). Correct `making.ts:120` on the coasts. Put the historical value beside each figure in the flight report, such as peak g and splashdown time (R51). Check the plaque and President's call markers against SP-4029; they differ from the audit's 109:52:40 and 110:16:30 by about a minute (R84). Say plainly in the briefing that most photography is left out (E22). Copy the cuff list text from S69-38898 and S69-38937 (E84). Add a Learn note on the gimbal lock at 127:53 (M89). Explain "usable" propellant against 770 lb, and the 1,100 ft range extension (M50, M108).
- Sources: [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm), [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf), [technical debrief](https://apollojournals.org/alsj/a11/a11tcdb.html), [ALSJ images](https://apollojournals.org/alsj/a11/images11.html).
- Verify: `?learn=how-made`, the timeline tooltips and the flight report screenshot. `tests/` for landmarks.

**D. Pad, arm and White Room dressing** · Opus (removing the signs alone is Sonnet) · IDs: L24, L25, L31, L32, L61
- Files: `scripts/markings.mjs`, `models/whiteRoom.mjs`, `models/complex.mjs`, `models/saturn.mjs`, the rebuilt mesh assets.
- Do: remove the signs and PSIG dials that no photograph shows. Remove the striped staircase unless a photograph shows one. Add the yellow and black striped handrail. Check the S-IC dome height against a dimensioned drawing, which has still to be found.
- Sources: [KSC-69PC-399](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-399.jpg), KSC-69PC-338.
- Verify: `chapter=arm` screenshots in all three camera modes, and the falling stage at T+163 s.

**E. Columbia's cabin during the climb** · Opus · IDs: L39, L41
- Files: `src/world/cabin.ts`, the cabin crew drawing, `src/data/umbilicals.ts`.
- Do: drive the attitude ball with the roll programme and the tower yaw (`towerYaw` in `src/flight/saturn.ts`), with error needles. Draw the suit hoses and the comm cable to the couches. These are fixed shapes, not arm movement.
- Sources: [CSM News Reference p. 92](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=92), [AFJ launch](https://www.apollojournals.org/afj/ap11fj/01launch.html).
- Verify: `chapter=ready&view=cockpit` at T+10 to 20 s, looking at the CMP.

**F. Eagle's cabin displays** · Opus · IDs: M33 (DSKY), M49 (lamp)
- Files: `src/world/lmCabin.ts`, `models/lm-layout.json`.
- Do: show the alarm code on the DSKY while each alarm lamp is lit. Add the DES QTY lamp, lit from 102:44:28.
- Source: Mission Report table 5-I.
- Verify: `chapter=pdi&view=cockpit` at 317, 553, 578 and 593 s and at 102:44:28.

**G. Sky, stars and Earth's land colour** · Opus · IDs: C10, L19, L20, C05
- Files: `src/gpu/sky.wgsl`, `src/world/celestial.ts`, a new star catalogue file, the Earth land shader (land albedo only).
- Do: a bright-star catalogue to about magnitude 6 in inertial coordinates, with Venus at its July 1969 position (C10). Smooth the edges of near clouds (L19). Add a few storm towers far offshore (L20). Remove the purple patches over the Sahara (C05).
- Sources: [AFJ 002:48:20](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0024820), AS11-36-5355, [SP-4029 summary](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm).
- Verify: the stars in the Moon's shadow at 073:17, `chapter=arm` and `ready` at full size, `chapter=park` chase view.
- Keep off the sea: the sea surface is in progress. Touch land colour only.

**H. Debris after separation and staging** · Opus · IDs: C29, M80
- Files: a new `src/world/debris.ts` and its draw call. Do not edit `plumes.ts`, which the launch work holds.
- Do: sparse sunlit flakes drifting from the SLA and S-IVB after 003:17 (C29). Insulation scraps thrown out for the first seconds of lunar liftoff (M80).
- Sources: [AFJ 003:17:03](https://www.apollojournals.org/afj/ap11fj/03tde.html#0031703), AS11-36-5310 to 5312, [ALSJ launch 124:22](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.launch.html).
- Verify: frame series from `chapter=separate` and `chapter=return` at liftoff.

**I. Undocking, the settling burn and the inspection turn** · Opus · IDs: M19, M20, C79
- Files: `src/world/vehicles.ts`, `src/world/rcs.ts`, `src/flight/docking.ts`. Start C79's firing from the state's clock inside `rcs.ts`, so that `mission.ts` is not touched.
- Do: Columbia carries the separation rate and fires to stop at 40 ft (M19). Eagle pitches over before the yaw, so Columbia sees the legs (M20). Fire the aft-firing jets from about 17 s before the TEI burn (C79).
- Sources: [AFJ undocking](https://www.apollojournals.org/afj/ap11fj/17day5-undock-doi.html), [AS11-44-6574](https://www.apollojournals.org/alsj/a11/AS11-44-6574HR.jpg), [AFJ 135:23:25](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html#1352325).
- Verify: `chapter=loi` screenshots at 60, 150 and 200 s after undocking, the TEI exterior at 135:23:30, and the docking tests.

**J. Service module and entry visuals** · Opus (R27 alone is Sonnet) · IDs: R3, R6, R20, R43, R27, R30 (jet visibility only)
- Files: `src/world/reentry.ts`, `src/world/commandJets.ts`, the entry wake shader, the CM hull material, the drogue material.
- Do: keep the service module on its path and bring it past near 194:54:40, turning, with jets firing (R3). Thin the vacuum jet plumes to faint flashes (R6). Smooth the wake, with a few sparks (R20). Char the CM on one side: dark windward, pale straw with silver lee (R43). White drogues (R27). Make the burn-off jets visible from the present camera (R30).
- Sources: [AFJ entry](https://apollojournals.org/afj/ap11fj/27day9-entry.html), [S69-21698](https://images.nasa.gov/details/s69-21698), [S69-21783](https://images.nasa.gov/details/S69-21783).
- Verify: `chapter=service` screenshots at 194:49:30, 194:54:40, peak heating, drogues and burn-off.
- Where the service module shows in the window view, that is a framing choice for the camera director (on hold). Its path and the plumes are not.

**K. Eagle's finish, the plaque and suit materials** · Opus · IDs: M66, M67, E103, E10, E23 (model), E81, E82
- Files: `models/apollo.mjs`, `models/lmHardware.mjs`, `models/crumple.mjs`, `models/kit.mjs`, `src/gpu/surface.wgsl`, the rebuilt meshes. The visor and suit live in the same shader as the foil, so they stay in this group.
- Do: set each descent bay black or amber from the photographs (M66). Add tape seams and wrinkles to the ascent stage (M67). Make the foil brilliant amber crinkle, not a blotch print (E103). Docking lamps unlit on the surface (E10). The plaque and its cover on the front strut behind the ladder (E23). A paler gold visor (E81). Whiter suits in sunlight, with dirt kept below the knee (E82).
- Sources: [AS11-44-6581](https://www.apollojournals.org/alsj/a11/AS11-44-6581HR.jpg), [AS11-44-6584](https://www.apollojournals.org/alsj/a11/AS11-44-6584HR.jpg), [AS11-40-5863](https://apollojournals.org/alsj/a11/AS11-40-5863.jpg), AS11-40-5903, AS11-40-5942.
- Verify: screenshots from the photographs' viewpoints, `tests/eagle-finish.test.ts`, and the GPU time of the worst Eagle view.

**L. Moonwalk equipment that stands still** · Opus · IDs: E07 and E24 (models only), E49, E72, E55
- Files: `models/equipment.mjs` or `models/mesaHinge.mjs`, `src/world/moonwalk.ts`, `src/world/instruments.ts`.
- Do: the TV camera on the opened MESA (E07). The tripod-mounted camera and its white cable at the recorded place, 14.3 m from the flag, from 110:02:53 (E24), with the cable there for the snag at 110:22:41 (E49). The Gold close-up camera as a model near the MESA or reflector (E72). The reflector's aiming rod lowered to the angle in AS11-40-5952 once released (E55). Nobody carries anything: the camera simply appears at its new place.
- Sources: [ALSJ first steps](https://apollojournals.org/alsj/a11/a11.step.html), [ALSJ photogrammetry](https://apollojournals.org/alsj/a11/a11Photogrammetry.html), AS11-40-5952.
- Verify: screenshots at 109:23, 110:05 and after 111:04.

**M. Flag bearing** · Sonnet · ID: E43
- Files: `src/flight/flagAccess.ts` (preferred yaw at line 70), `tests/flag-clearance.test.ts`.
- Do: turn the default bearing by about 110°, so that the fly points about 24° south of east, towards Eagle. Keep the clearance search and check the crew's paths.
- Sources: [ALSJ photogrammetry 4.4.2](https://apollojournals.org/alsj/a11/a11Photogrammetry.html), AS11-40-5874.
- Verify: the measured `flagYaw` and fly azimuth, and a view from behind the flag towards Eagle with the fly edge-on.

**N. Thigh pocket** · Opus · ID: E33
- Files: `src/world/thighPocket.ts`, `models/suit.mjs`.
- Do: lower it 8 to 10 cm, and let it lie flat when empty and bulge only with the bag.
- Source: S69-38889.
- Verify: a close view at the contingency sample.

**O. Lunar ground and window detail** · Opus · IDs: E100, E15 (print depth only), M10
- Files: `src/gpu/regolith.wgsl`, the print depth in the tracks code, the lunar terrain detail seen through the LM window.
- Do: centimetre clods and a slightly warmer soil (E100). The first print a few millimetres deep and darker, in Eagle's shadow (E15). Sharper ground through the window at 10 to 20 km (M10).
- Sources: AS11-40-5952, AS11-40-5903, [ALSJ 109:24:48](https://apollojournals.org/alsj/a11/a11.step.html).
- Verify: close and tracking views, `chapter=pdi&view=cockpit` at 102:33, and frame time.
- The close-up camera move itself belongs to the camera director (on hold).

**P. Orbit growth from venting** · Opus · ID: C02
- Files: the parking orbit propagation in the flight code, and the text in `src/learn/orbits.ts`.
- Do: a small along-track push from hydrogen venting, so that the orbit grows to about 105.8 nmi at the restart.
- Sources: [AFJ 002:09:17](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0020917), [Mission Report p. 117](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117).
- Verify: a test on altitude at 002:08 and 002:44, and a full flight that still reaches the TLI corridor.

**Q. Showcase picture** · Opus · ID: L03
- Files: the second showroom slide (`src/ui/home.ts` and its scene).
- Do: show Earth as a small whole disc, as it would be at 3:17 GET, or show Columbia still on the S-IVB. No stars over the sunlit Earth.
- Source: [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm).
- Verify: a screenshot of the second slide.

### Not to be started (held by the owner)

**New hand-scripted arm or hand movement** (stopped on 17 December until the physics trial is decided)
- E44 salute staging. Without arm movement: place the commander 7.5 m away with the camera as a standing pose, and move the pilot to the pole side (Sonnet, after group M has turned the flag).
- E25 two men by the flag for the President's call. Without arm movement: nothing more than the tapes and marker already there. Any repositioning is also the second astronaut's walking (5b).
- E26 and E27, the pilot's mobility test, bootprint photographs and strut inspection. Also on hold for 5b. Without arm movement: nothing.
- E66, a run of about twenty documented rocks with tongs. Without arm movement: nothing beyond the disclosure.
- E22, photography at the mapped stations. Without arm movement: the briefing wording (group C).
- E07 and E24, carrying and setting up the TV camera, and the unveiling gesture of E23. Without arm movement: the camera, tripod, cable and plaque as models (groups K and L) and the reading on tape (group B).
- E87, the float of the lope (Fable). Check it against the physics trial (5e) and the second astronaut's walking (5b), which use the same locomotion code.

**Launch cloud and flame** (in progress, plan 5d)
- L52, with the follow-ups of L02, L49 and L51.
- L64 (Mach collar), L72 (second-stage plume) and C20 (J-2 plume at TLI) are not the pad cloud, but they live in `src/world/plumes.ts` and `src/gpu/exhaust.wgsl`, which the launch work is changing. Start them when 5d lands, or with its owner's agreement (Opus).

**Sea surface** (in progress)
- R39, the Stable II waterline (`src/flight/flotation.ts`). Prepare the target from KSC-69PC-466 now, and apply it after the sea work lands.

**Camera director, HUD cues and control handovers** (in progress, plan 5c)
- C86: the tracking camera on the sunlit side early in the return coast, 136 to 142 h. Record the backlit stretch for the director's owner.
- R26 and the framing of R30: room for the cover's path and a close view of the burn-off. The jets themselves can be made more visible now (group J).
- M15: gear as its own step at 098:14:35. This touches the HUD, task text and `mission.ts`.
- M89: a notice or lamp at the gimbal lock. The Learn note can be done now (group C).
- E07: the black-and-white TV view of the ladder is a new camera mode. The model can be done now (group L).
- C62 refinement (optional, the row is fixed): an earlier stop near 071:34 to 072:00, when the corona was photographed.

**Second astronaut's walking** (in progress, plan 5b): E26, E27, and moving the men for E25.
