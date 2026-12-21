# Apollo 11 surface stay: what the game models and what it leaves out

17 December 2026. Read-only audit. No source edited, no test run, no render made.

See the [20 December source review](surface-record.md) for corrected timing and sample attribution, the photograph register and the evidence behind uncertain hand-offs. Game status below describes the 17 December build.

## Method and sources

- Record: Apollo Lunar Surface Journal (ALSJ), Apollo 11. I downloaded these pages and read the transcript lines and the editor's commentary: [Post-landing][PL], [EVA Preparations][EP], [One Small Step][ST], [Mobility and Photography][MO], [EASEP Deployment and Closeout][CL], [Trying to Rest][PE]. Plain-text copies are in `docs/audit/alsj11-text/`. The ALSJ commentary quotes the 1969 Technical Debrief and the Mission Report where relevant. I did **not** open the Mission Report, Preliminary Science Report, Final Lunar Surface Procedures or photo index PDFs directly. Where a row cites them, the citation comes through the ALSJ.
- Game: read from the working tree (it includes other helpers' unfinished work). Main files: `src/flight/operations.ts` (`events` table: the game's GET checkpoints for each job), `fieldwork.ts` (job list and player text), `errands.ts` (the pilot's own walks), `firstStep.ts`, `ladder.ts`, `closeout.ts`, `dataCamera.ts`, `plaque.ts`, `crater.ts`, `ceremonyTimes.ts`, `television.ts`, `missionTime.ts`, `src/world/*` for which actor does each motion, `src/learn/making.ts:119` (disclosed omissions), `docs/reports/20261217-audit-status.md`.
- Time errors are computed from the game's checkpoint table against the record. They are code readings, not measurements of a played run.
- CDR = Armstrong (the player). LMP = Aldrin (the "pilot" in the code).

[PL]: https://apollojournals.org/alsj/a11/a11.postland.html
[EP]: https://apollojournals.org/alsj/a11/a11.evaprep.html
[ST]: https://apollojournals.org/alsj/a11/a11.step.html
[MO]: https://apollojournals.org/alsj/a11/a11.mobility.html
[CL]: https://apollojournals.org/alsj/a11/a11.clsout.html
[PE]: https://apollojournals.org/alsj/a11/a11.posteva.html

### Tags

- **HELD**: the owner put this item on hold earlier. The "Not to be started (held by the owner)" list in `docs/reports/20261217-audit-status.md` (around line 417) held E07, E22, E23 (the unveiling gesture), E24, E25, E26, E27, E44, E66 and E87, because they needed new hand-scripted arm movement. E24 is also called "owner's limit of 17 December" in the same report. **That reason was lifted on 17 December.** `.work/notes/RULES.md`, "Arm movement allowed again", says careful hand-posed movement is allowed again. So every HELD row can be reconsidered now, knowingly.
- **IN-WORK**: another helper is building it now (the commander carrying and setting up the TV camera). It is not duplicated here.

### Audio

The tape reels the game already uses cover the whole moonwalk: `a11a1091545-1101226` (109:15:45 to 110:12:26), `a11a1101216-1105300`, `a11a1105253-1113910` and `a11a1113856-1115625` (`src/data/archive.json`). So any radio line in the table below can be cut from material already in hand. Each cut still has to be heard and approved.

## Table in GET order

Status: **M** modelled, **P** partly, **X** missing, **OOS** out of scope. "Err" is the game's start time minus the record's start time, given only where it is over 30 s.

| # | GET (record) | Activity: who, where, objects | Source | Status | What the player sees | Files | Err | Data to build it / depends on |
|---|---|---|---|---|---|---|---|---|
| 1 | 106:11:14 to 108:46 | EVA prep in the cabin: stowage, LEVA visors, RCU (108:34:47), LM water hoses off and PLSS water on (108:38 to 108:40), suit locks checked in turn (108:42:11), PLSS pumps on (108:45:51), each stows the other's antenna (108:46:14) | [PL] 106:11:14, [EP] | X | Nothing. The clock jumps from the landing to 109:16:34 (`mission.ts` 733-734, `firstStep.ts` porchTime) | mission.ts | – | Transcript lines, Surface checklist pages (Sur-28 onward, cited at 107:31:09). Needs cabin crew poses in suits and PLSS, OPS and RCU models in the cabin |
| 2 | 108:53:00 to 109:07:33 | Depress: dump to 3.5 psi (108:54:08), suit check, slow bleed to 0.1-0.12 psi, CDR's "Now comes the gymnastics" (108:53:37); the hatch opens at 109:07:33 | [EP] | X | A timeline marker "Hatch open 109:07:33" only (`missionTime.ts:89`) | missionTime.ts | – | Transcript, tapes. Needs the hatch to swing open in the cabin view |
| 3 | 109:07:40 to 109:15:47 | After the hatch opens: LMP sets the valve to Auto, both wait for the RCU water windows to clear (109:13:22 to 109:13:40), breakers, antennas out (109:15:32 to 109:15:47) | [EP] | X | Nothing | – | – | Transcript |
| 4 | 109:15:55 to 109:19:16 | LEC hooked up; CDR backs out on hands and knees with the LMP calling directions (109:16:49 to 109:18:29); ingress check (109:17:54); LMP hands out the jettison bag (109:18:51), CDR "Got it" 109:18:53 and drops it; porch 109:19:16 | [ST] | M | The crawl out of the hatch, the strap (E05) and the bag falling. Nobody is shown handing out the bag (disclosed) | ladder.ts, tether.ts, jettison.ts | – | Handing out the bag needs LMP arm poses at the hatch |
| 5 | 109:19:36 to 109:21:18 | CDR waits on the porch while the LMP straightens the LEC (109:20:56); MESA pulled at 109:21:09, down 109:21:18 | [ST] | M | Yes (`firstStep.ts` exitEvents) | firstStep.ts | – | – |
| 6 | 109:21:54 to 109:22:34 | LMP: TV breaker in; first picture 109:22:06, upside down | [ST] | M | Television view (E07) | flight/television.ts | – | – |
| 7 | 109:22:48 to 109:23:38 | Ladder; CDR checks the jump back to the first rung (109:22:59), reports the footpad (109:23:38) | [ST] | M | The hold for the return-jump check | firstStep.ts, ladder.ts | – | – |
| 8 | 109:24:12 to 109:24:23 | First step | [ST] | M | Tapes stepOff and smallStep | firstStep.ts | – | – |
| 9 | 109:24:48 to 109:26:16 | CDR on the footpad and the ground: "fine and powdery", kicks with his toe, "no difficulty in moving around" (109:25:46), "did not leave a crater" (109:26:16) | [ST] | P | Tape firstDust, he lets go and moves free. The 109:25:46 and 109:26:16 lines are not played | firstStep.ts | – | Tapes on reel 1091545 |
| 10 | 109:26:54 to 109:30:23 | Hasselblad sent down the LEC by the LMP; CDR in the shadow looking up at the LMP (109:28:17); camera on the RCU bracket and the LEC stowed on the secondary strut (109:30:23) | [ST] | P | About 5 s of automatic transfer (E20) | dataCamera.ts, tether.ts | about 2 min early (game about 109:24:40) | LEC pull-down arm poses, the LMP in the window |
| 11 | 109:28:55, 109:37:40 | LMP changes the 16 mm magazine and runs the window camera at one frame a second | [ST] | X | – | – | – | Low visibility |
| 12 | 109:30:53 to 109:33:25 | CDR's first picture series ("I'll step out and take some of my first pictures"), starting with AS11-40-5850 | [ST]; 5850 named in `jettison.ts` | X | He walks to the contingency site. The bag lies where 5850 shows it | jettison.ts | – | Photo index for the frame list (not opened). Needs camera-raising poses (exist for the LMP in errands) |
| 13 | 109:33:25 to 109:37:08 | Contingency sample; handle thrown (109:35:56, "You can really throw things"); thigh pocket with the LMP guiding from the window (109:36:33 to 109:37:08) | [ST] | M | Contingency job, the throw (`contingency.ts` toss), the pocket | contingency.ts, fieldwork.ts | – | – |
| 14 | 109:37:10 to 109:37:52 | Suit status reports (81%, 80%) | [ST] | X | – | – | – | Tapes |
| 15 | 109:38:36 to 109:39:11 | CDR moves the LEC over the porch rail for the LMP | [ST] | X | Not seen (not checked in a render) | – | – | Low |
| 16 | 109:39:43 to 109:43:16 | LMP egress: CDR guides the PLSS out ("Your toes are about to come over the sill"), standing south-west of the ladder and **photographing it, AS11-40-5862 to 5869**; LMP half-closes the hatch (109:41:28); "three more steps and then a long one" (109:42:28); LMP's return-jump test (109:42:42 to 109:43:08) | [ST] | P | The LMP's egress and jump test are played (`ladder.ts` repeatAt). The CDR is meanwhile rolling back the MESA blanket at the equipment bay, not photographing. No 5862 to 5869 | ladder.ts, operations.ts fieldClock, fieldKit.ts uncover | – | The frames are well located (Pustynski and McInall maps, ALSJ 109:39:4x). Needs the CDR to hold and aim the camera and the shutter sound. The hatch half-close needs LMP poses |
| 17 | 109:43:16 to 109:43:24 | "Beautiful view! ... Magnificent desolation." | [ST] | M | Tape desolation | mission.ts:65 | – | – |
| 18 | 109:43:47 to 109:49:40 | Both orient themselves. The LMP's environmental familiarisation: thermal effects on the strut (109:43:47), powder, balance and PLSS inertia (109:45:11), the broken −Y probe (109:46:30), "slippery" rocks, traction, "purple rocks" (109:49:40). The **CDR does three high jumps, the last about 1.6 s aloft** (commentary at 109:44:2x), and takes 5870 and 5871 of the north footpad and the strut | [ST] | P | The LMP walks silently round the pads (`errands.ts` outings after the contingency sample). No CDR jumps or photographs; these minutes are crossed while the CDR walks to the plaque | errands.ts, plaque.ts clock | – | Tapes. The 16 mm film and TV show the jumps. The jumping physics exists (`leap.ts`) |
| 19 | 109:47:52 to 109:49:06 | CDR removes the thermal blankets from the MESA ("I have the insulation off the MESA now") | [ST] | M (mistimed) | Played while the LMP comes down | fieldwork.ts station guide, fieldKit.ts | **about 7.5 to 9 min early** (game 109:39:57 to 109:43:16) | Move it after the LMP is down |
| 20 | 109:50:59 to 109:51:35 | CDR changes the TV lens at the MESA | [ST] | P | The TV view changes lens at 109:51:35; nobody does it | flight/television.ts tvLensChange | – | CDR at the MESA, lens swap hand poses |
| 21 | 109:52:19 to 109:53:40 | Plaque: CDR uncovers and reads it; the LMP describes ("Neil is now unveiling the plaque") | [ST] | M | Yes (E23). The unveiling gesture had been HELD | plaque.ts | – | – |
| 22 | 109:53:40 to 110:02:53 | TV: "Ready for the camera? No, I'll get it." / "No, you take this TV on out." CDR carries it about 18 m north-west; the **LMP pays out the cable** (109:54:40 to 109:58:32), "You're backing into the cable" (109:57:45). CDR stops at a fresh crater (109:56:51), sets up, pans north-north-east, west (an angular rock) and south (the LM shadow) from 109:59:28 to 110:02:53 | [ST] | P · **HELD E24 · IN-WORK** | Camera, tripod and cable appear at the end place at 109:53:40 | world/television.ts settle | the set-up is about 4.5 to 9 min early (camera on the tripod at 109:53:40, record 109:58 to 110:02:53) | Being built by another helper |
| 23 | 109:58:32 to 110:01:26 | **LMP alone** raises the MESA table and hangs the weigh bag ("I've got the table out (and) got a bag deployed", 110:01:26) while the CDR is at the TV | [ST] | P (wrong man) | The CDR hangs the bag (`world/bulk.ts` hang, commander actor) while the LMP holds the table tapes (`fieldKit.ts` uncover, pilot), at about 109:58:32 | world/bulk.ts:368, fieldKit.ts:303 | – | Reassign the bag to the LMP. Depends on the CDR being at the TV (row 22) |
| 24 | 110:01:26 to 110:03:36 | LMP sets up the Solar Wind Collector north of the MESA (110:03:20 "you can make a mark"); **CDR photographs it, AS11-40-5872 and 5873** (110:03:00) | [ST] | P | SWC by the LMP: modelled (`solarWind.ts`, collectorPlanted 110:03:20). The CDR's photographs: missing | world/solarWind.ts, mesa.ts | – | Frames in the repo's sources. Camera poses |
| 25 | 110:04:05 to 110:04:43 | Soil comments from both; the LMP kicks the contingency handle out of the way (16 mm) | [ST] | M | The kick at 110:04:40 | operations.ts kickAt | – | Tapes for the comments |
| 26 | 110:04:43 to 110:07:01 | Flag kit off the ladder; both carry it out, the **LMP the lower staff, the CDR the flag with the upper staff and crossbar** (16 mm, 110:07:01) | [ST] | M | The CDR frees the shroud and passes the lower staff to the LMP | fieldwork.ts station guide | – | – |
| 27 | 110:07:30 to ~110:11 | Flag: CDR pivots the crossbar (110:07:30); both pull on the stuck rod (110:08); the LMP holds the flag by the rod; the CDR works the staff into the ground; the LMP pulls the corners; the LMP salutes (16 mm, about 110:09:50); "It won't go up" (110:10:33) | [ST] | M | Flag job with holds | flagProgram.ts | – | [110:06:30](surface-record.md) is during unpacking. No verified hammer blows on the staff. |
| 28 | ~110:11 to 110:12 | CDR photographs the LMP saluting, AS11-40-5874 and 5875 | [ST] | M | Yes (E44, was HELD) | ceremony.ts | – | – |
| 29 | 110:12:30 | CDR at the MESA, **puts the Hasselblad on the MESA, starts the bulk sample** | [MO] | M (mistimed) | The bulk sample starts after the President's call | operations.ts events | **about 6 min late** (game 110:18:31) | Disclosed (making.ts:119). Reordering means the call interrupts the bulk sample |
| 30 | 110:13:15 to 110:15:47 | LMP's mobility test: run out of the TV picture and back, changes of direction, kangaroo hop, out to the TV and a run back to the LM | [MO] | P · **HELD E26** | The LMP's gait legs (`errands.ts` bulkLegs 0-10) | errands.ts | **about 6 min late** (after 110:18:31) | Tape at 110:13:15 and 110:13:42 |
| 31 | 110:15:47 to 110:18:21 | Both into the TV view; the President's call | [MO] | M | Yes (E25, was HELD) | ceremony.ts | – | – |
| 32 | 110:18:31 to 110:21:08 | LMP's soil kicks ("Scuff/Cohesion/Adhesion"): part way to the flag, facing the LM, then west, then beyond the flag about six sprays to the north, last with his left foot (110:19:30); his remark at 110:20:06 | [MO] | P · **HELD E26/E27** | He stands at the places but does not kick (errands.ts comment) | errands.ts | **at least 6 min late** (after the camera, after 110:27) | Spray physics exists (dust). Kick poses. Tape 110:20:06 |
| 33 | 110:21:24, 110:28:22 to 110:28:40 | LMP's light and contrast observations | [MO] | P | Stands at the places, no lines | errands.ts | – | Tapes |
| 34 | 110:22:41 to 110:23:30 | **CDR's toe is caught in the TV cable**; the LMP: "Lift up your right foot"; the CDR lifts the cable on the scoop and the LMP moves it aside | [MO] | X | The cable lies on the ground; no boot catches it (E49 partly) | world/television.ts | – | 16 mm frame series cited at 110:22:5x. Cable physics, two-man poses. Tapes |
| 35 | 110:24:35 to 110:27:00 | LMP takes the Hasselblad from the MESA; the bootprint series AS11-40-5876 to 5880 | [MO] | M | Yes (E22 partly, was HELD) | errands.ts, dataCamera.ts | take 69 s late (110:25:44) | – |
| 36 | 110:22:40 to 110:35:56 | CDR's bulk sample: scoop trips out to sunlit ground near the SWC (debrief), into the weigh bag, sealed by 110:35:56 | [MO] | P | Bulk job. The first ten minutes take ten seconds | bulk.ts | – | – |
| 37 | 110:31:28 to 110:34:13 | LMP's panorama 30 to 40 ft from the +Z strut; −Y strut "inspection photographs" | [MO] | P · **HELD E22/E27** | He stands at the spots, takes no pictures | errands.ts | – | Pan frames on the maps |
| 38 | 110:36 to 110:51:29 | LMP's LM inspection photography: the quad deflectors (110:39:56), footpad penetration (110:47:18), the +Y strut (110:48:05), a stereo pair of the −Z footpad (110:51:29) | [MO] | X · **HELD E27** | **Not played at all. The game crosses 110:36:07 to 110:52:57 in the first 2.8 s of the next job** (operations.ts events, fetch) | operations.ts | – | Frames 5904 onward (photo index not opened) |
| 39 | 110:40:58 to 110:43:33 | Camera hand-offs: **LMP gives the Hasselblad to the CDR** (110:41, enhanced 16 mm), the CDR takes the bulk-area pictures AS11-40-5901 to 5903, sets it on the MESA or hands it back; the LMP takes it (accidental 5904) | [MO] | X | – | – | – | Sources say the second transfer is uncertain ("either directly from Neil or by picking it up off the MESA") |
| 40 | 110:41:25 to 110:44:45 | Suit status (63%, 66%); "about a half hour slow" (110:43:55) | [MO] | X | – | – | – | Tapes |
| 41 | 110:44 to 110:52 | **CDR uses the close-up stereo (Gold) camera** round the LM, north-east first; on one knee at least once (debrief) | [MO] | X | The camera stands as a prop (E72 partly) | flight/television.ts closeupOnRock | – | Model exists. Kneeling poses, camera-on-a-stick contact |
| 42 | 110:52:00 to 110:52:16 | LMP hands the Hasselblad to the CDR ("Neil, if you'll take the camera, I'll get to work on the SEQ bay"); "Try to get some close-up pictures of that rock" | [MO] | M (mistimed) | The hand-over happens as the CDR closes the bulk box | dataCamera.ts | **about 16 min early** in GET (game at about 110:36) | Fix together with rows 38 to 41 |
| 43 | 110:52:57 to 110:57:39 | LMP opens the SEQ bay and offloads the PSE and the LRRR alone; **CDR photographs it (5927 to 5929) then takes a pan from about 60 ft south-east** ("panorama is complete... LM 7:30 position", 110:57:05) | [CL] | P | Offload by the LMP: modelled. The CDR stands and turns at the bay corner. No pictures, no pan, wrong place | science.ts, operations.ts bayCrew | – | Pan frames from 5930 (ALSJ 110:57:0x) |
| 44 | 110:57:50 to 110:59:28 | Choosing the site ("right out on that rise"); **LMP carries both packages**; the CDR fetches the Gold camera and carries it out, photographs the rounded boulders (5943, 5944) and the LMP (5945) | [CL] | P | The LMP carries both (correct). The close-up camera appears beside the reflector at 110:59:28 without being carried | science.ts, flight/television.ts | – | Gold camera carry poses |
| 45 | 110:59:28 to 111:05:28 | CDR levels and aligns the LRRR (111:03:57); both discuss the PSE BB level (111:04:23 to 111:05:19) | [CL] | M | Reflector job, tape laserSet | science.ts | – | BB discussion tapes |
| 46 | 111:02:08 to 111:07:10 | LMP levels the PSE; the arrays deploy (111:06:34); the CDR: "Hey, whoa; stop, stop! Back up." (111:06:20) | [CL] | M | Tapes seismic and arrays | science.ts | – | – |
| 47 | 111:04:56 to 111:09:50 | CDR photographs the PSE (5946 to 5951), the LRRR (5952) and the BB (5953, "Take a picture before it moves") | [CL] | X | – | – | – | Frames on the maps |
| 48 | 111:09:1x | **LMP** goes to the MESA, opens the second SRC and fixes the core tube to its handle | [CL] | P (wrong man) | "Opening the sample box while the pilot takes the first tube" (the CDR) | fieldwork.ts guide, coreA | – | Swap the actors |
| 49 | ~111:10:49 to ~111:14:04 | CDR's run to Little West Crater with the Gold camera in his left hand; partial pan 5954 to 5961 and return view 5962 | [CL] | M (optional) | Crater run (E28) | crater.ts | – | [195 s](surface-record.md). The 111:12:31 call precedes a break in communications. |
| 50 | ~111:14 to 111:15:46 | First core: the LMP hammers; the CDR photographs (5963, 5964), "You got it! Sampled." | [CL] | P | Core job. No CDR photographs | coring.ts | – | – |
| 51 | 111:15:57 to 111:16:11 | **CDR caught in the cable again**; the LMP flicks it off with the extension handle ("Turn to your right") | [CL] | X | – | world/television.ts | – | Restored video clip cited at 111:16:1x |
| 52 | 111:17 to 111:20:07 | Second core by the LMP; the CDR caps the first at the MESA (111:17:0x) | [CL] | M | Core job | fieldwork.ts | – | – |
| 53 | 111:20:11 to ~111:21 | LMP retrieves the SWC foil into a Teflon bag | [CL] | M | returnFoil, foilTime | operations.ts | – | – |
| 54 | 111:20:11 to ~111:24 | CDR's documented samples: tongs in the right hand, weigh bag in the left, about 20 rocks, including 10072 | [CL] | P · **HELD E66** | One rock (basalt job) | fieldwork.ts, rocks | – | Tongs and bag models exist. Repeats of the existing basalt cycle |
| 55 | 111:22:20 to 111:24:52 | LMP steadies himself on the MESA, picks up the camera by hand and removes the cassette near the ladder. The CDR helps stow it in the LMP’s left thigh pocket. | [CL] | X | Disclosed in making.ts:119 | – | – | [Corrected and implemented on 21 December](surface-record.md#little-west-the-film-and-the-hatch-on-21-december) |
| 56 | ~111:25 | The LMP skips the suit cleaning in his checklist and climbs | [CL] | M | The LMP boards first | closeout.ts | – | – |
| 57 | ~111:25 to 111:27 | CDR closes the documented sample box with effort | [CL] | P | Seal job | closeout.ts, world/bulk.ts | – | [Catalogue table 2](surface-record.md) puts the large fines entry in bulk box 1003, sealed earlier. |
| 58 | 111:27:05 to 111:28:12 | CDR removes the Hasselblad magazine (incidental frames 5965–5970) and hooks it to SRC 1 | [CL] | M | magazineOff | closeout.ts | – | – |
| 59 | 111:29 to 111:31:55 | SRC 1 up the LEC (LMP pulling inside); the magazine falls at 111:31:04; the CDR recovers it | [CL] | M | Yes | closeout.ts | – | – |
| 60 | 111:33:56 to 111:36:33 | SRC 2 with the film; "that filth from on the LEC is falling over me" (111:34:21); LMP: "I'll give it (the LEC) to you to throw away" | [CL] | P | Transfer modelled. Dust off the LEC: not seen. LEC thrown away: not checked | closeout.ts, tether.ts | – | – |
| 61 | 111:36:38 to 111:37:15 | The memorial packet from the LMP's sleeve pocket to the surface | [CL] | X | Learn mentions it (E29). Not in play | learn/surface.ts | – | Packet contents in ALSJ |
| 62 | 111:37:22 to 111:39:13 | CDR jumps up to the ladder (perhaps an Apollo record per ALSJ), climbs; the LMP guides him in ("keep your head down close... arch your back"); hatch closed 111:39:13 | [CL] | M | Yes (`ladder.ts` jumpTime) | ladder.ts, closeout.ts | – | Height of the jump not checked |
| 63 | 111:39:25 to ~111:56 | Post-EVA cue card: feedwater closed, antennas stowed, repress; comm lost until 111:56 | [CL], [PE] | X | – | – | – | – |
| 64 | 112:06 to 112:49 | PLSS doffing, LiOH canister changed, about half an hour of photography out of the windows to use up film (112:20:56), weighing the RCU (112:49:23) | [PE] | X | – | – | – | – |
| 65 | ~114:07 to 114:18:27 | Second depress; **PLSS, overshoes and trash jettisoned through the hatch (about 114:14), seen on TV, PSE recording each PLSS impact**; repress complete 114:18:27 | [PE] | X | – | – | – | Super-8 film of the TV monitor cited at 114:10:3x |
| 66 | after 111:39 | Dust in the cabin (the crew noticed no odour, ALSJ 114:31) | [PE] | OOS | – | – | – | Nothing to show |

## Counts

Over the 65 activity rows (row 66 is out of scope): **modelled 26**, of which 4 are off by more than 30 s (rows 19, 29, 35, 42); **partly 20**; **missing 19**. Still HELD: rows 22, 30, 32, 37, 38 and 54. Rows 21, 28, 31 and 35 were HELD and are now done.

## Largest timing errors (game against record)

1. Rows 38 to 42: 110:36:07 to 110:52:57, nearly 17 minutes, crossed in 2.8 s, and the camera hand-over moved about 16 min early.
2. Rows 30 and 32: the mobility test and the kicks are about 6 min late or more.
3. Row 29: the bulk sample starts about 6 min late, after the call instead of before it.
4. Row 19: the MESA blanket comes off about 7.5 to 9 min early, during the LMP's egress.
5. Row 22: the TV stands set up from 109:53:40, 4.5 to 9 min early (IN-WORK).
6. Row 10: the camera comes down the LEC about 2 min early.
7. Row 35: the LMP takes the camera 69 s late.

## Ten most important gaps (screen time × how central)

1. **TV carried out, cable paid out, pans** (row 22), 109:53:40 to 110:02:53. HELD E24, IN-WORK.
2. **The LM inspection and close-up camera stretch skipped** (rows 38 to 42), 110:36 to 110:52. About 16 minutes of two men working apart, gone in 3 s. HELD E27 for part of it.
3. **The CDR photographing the LMP's egress** (row 16), 109:39:43 to 109:43, AS11-40-5862 to 5869. These are some of the best-known pictures. He rolls the blanket instead.
4. **Documented samples: about 20 rocks, not 1** (row 54), 111:20 to 111:24. HELD E66.
5. **First minutes of both men outside** (row 18), 109:43:47 to 109:49:40: the CDR's high jumps and the LMP's familiarisation, on TV.
6. **Mobility test before the call, and the bulk sample's true start** (rows 29 and 30), 110:12:30 to 110:15:47. HELD E26.
7. **LMP's soil kicks** (row 32), 110:18:31 to 110:21:08. HELD E26/E27.
8. **The CDR documenting the experiments**: offload photographs and the pan, carrying the Gold camera, PSE, LRRR and BB pictures (rows 43, 44, 47), 110:53 to 111:09.
9. **The CDR caught in the TV cable twice** (rows 34 and 51), 110:22:41 and 111:15:57. The camera stays visible. E49 partly.
10. **Pre-EVA preparation, depress and the hatch opening** (rows 1 to 3), 106:11 to 109:16. Long but mostly cabin checklist work. The hatch opening at 109:07:33 is the visible moment.

Next after these: the PLSS jettison at about 114:14 (row 65), the Gold camera magazine to the LMP's pocket (row 55), and the memorial packet (row 61).

## Division of labour

See `moonwalk-teamwork.md` in this folder: a two-lane timeline, the hand-offs and the comparison with the game.
