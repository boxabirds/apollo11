# Realism audit of the Apollo 11 game

16 December 2026 · Build audited: `b3ec56319c8923f`

Every detail shown or reachable in the game, judged as an Apollo 11 mission expert would judge it.

| Rating | Meaning |
|---|---|
| Good | Exactly as it happened, or near enough for a sim. No changes needed. |
| Acceptable | A plausible approximation based on inference, cross-referenced from authoritative sources. No changes needed. |
| Mostly acceptable | Some fixable gaps. Changes are proposed. |
| Unacceptable | Experts would call it out as unrealistic or made up. Changes are required. |

## Results

| Part of the mission | Details rated | Good | Acceptable | Mostly acceptable | Unacceptable |
|---|---:|---:|---:|---:|---:|
| Launch pad to Earth orbit | 113 | 31 | 25 | 37 | 20 |
| Earth orbit, docking and the Earth–Moon coasts | 104 | 44 | 20 | 25 | 15 |
| Lunar orbit, landing, ascent and rendezvous | 109 | 41 | 20 | 38 | 10 |
| Moonwalk | 115 | 47 | 24 | 21 | 23 |
| Reentry, recovery and shared content | 115 | 54 | 22 | 30 | 9 |
| **Total** | **556** | **217** | **111** | **151** | **77** |

Some faults appear in two sections, because the radio recordings were checked both in their own scene and as a set. Examples are the "Go for LM ejection" call (C42 and R62) and the "beautiful burn" tape (C78 and R60). Eagle's heading on the surface is also listed twice (M61 and E93).

## How to read this

- The ratings were made by separate AI reviewers, one for each part of the mission, from screenshots, the source code and published records. Nobody listened to the audio. Most scenes were judged from still frames in Easy with Auto play, on a desktop-size screen.
- Claims marked as read in code were not seen on screen. Each section ends with what it did not check.
- The sources behind each row were not all opened a second time when the sections were merged.
- The fast gait (E87 and E88) was rebuilt after this build was audited. Those two rows need rating again.
- Screenshot names refer to temporary captures that are not kept in the repository.

## Who can do each fix

Simple means Sonnet 5.5 should be able to do it: the change is small, the report says what it should be, and a test or screenshot can check it. Complex means it needs Opus or Fable: new scenes, crew movement, flight guidance, shaders, detailed models or terrain. This is a judgement from the size and risk of each change. No fix has been tried on either model to confirm it.

| | Rows | Separate fixes after merging duplicates | From "unacceptable" | From "mostly acceptable" |
|---|---:|---:|---:|---:|
| Simple | 130 | 113 | 31 | 99 |
| Complex | 95 | 89 | 44 | 51 |
| Done | 3 | 3 | 2 | 1 |

| Class | Kind of work | Rows | Separate fixes | IDs |
|---|---|---:|---:|---|
| Simple | Wording or label | 39 | 35 | L03, L04, L06†, L15, L46, L80, L81, L84, L108, L109, L110, L111, C22, C31, C71, M40, M50, M96, M99, M105, M108, M109, E29, E84, E112†, R48, R71, R72, R76, R77†, R85, R86, R87, R88, R89, R90, R92, R93†, R96 |
| Simple | Radio moved to the right moment | 23 | 17 | L94, L95, L96, C15, C27, C42, C53, C66, C78, C84†, M23, M37, M47, M82, E61, E62, E105, R60†, R61†, R62†, R63†, R64†, R69 |
| Simple | Real tape clip to add | 17 | 17 | L56, L90, L93, L97, L98, M04, M18, M28, M33, M54, M81, M95, E25, E37, R17, R49, R50 |
| Simple | Scripted line to reword and re-voice | 7 | 5 | L91†, C55, C95, M16, M84, R73†, R74 |
| Simple | Timeline, Learn or report content | 10 | 10 | C46, C63, C64, C65, C87, C88, C104, E115, R51, R84 |
| Simple | Small display or sound rule | 19 | 15 | L36, L37, L43, L100, C09, C23, C58, C59, C73, C91, C97†, M12†, M14†, E10, E60, E67, E96†, R23, R26 |
| Simple | Small colour or model tweak | 15 | 14 | L08, L24, L25, L32, L53, L72, C05, C19, C35, M65, M68†, E55, E78, E81, E82 |
| Complex | New scene, object or event | 24 | 23 | L13, L20, L28, L30, L57, L64, L71, C29, M79, M80, E04, E05, E07, E20, E21, E22, E23, E24, E28, E49†, E72, R3, R45, R46 |
| Complex | Crew movement or staging | 9 | 9 | L26, L31, C32, C90, E26, E27, E43, E44, E66 |
| Complex | Flight, guidance or physics | 20 | 18 | L54, C02, C79, M15, M19, M20, M29, M30, M39, M41, M43, M44, M46†, M57, M61, M89, M90, M92, E93†, R39 |
| Complex | Graphics or shaders | 20 | 18 | L02†, L19, L49†, L51, L52, L66, C10, C20, C62, C93, M10, M67, E15, E100, E103, R6, R20, R21, R30, R43 |
| Complex | Detailed modelling | 14 | 13 | L29, L34, L35, L39, L41, L61, L88†, C36, M38, M49, M64, M66, M76, E33 |
| Complex | Landscape and terrain | 5 | 5 | L14, L16, E16, E97, E98 |
| Complex | Camera work | 3 | 3 | L76, C86, R27 |

† Duplicate of another row: L02 of L52, L49 of L52, L88 of L34, C97 of L100, M14 of L100, M12 of C09, E96 of C09, M68 of C35, M46 of M44, E93 of M61, R60 of C78, R61 of M23, R62 of C42, R63 of C15, R64 of L95, R73 of C95, L91 of C95, R93 of L04, L06 of R89, E112 of R89, R77 of L110, C84 of C53, E49 of E24.

Two kinds of simple fix need a person at the end. Added tape clips must be listened to, because nobody has checked the audio. Reworded lines need their AI voices generated again. R72 also raises the rights to imitate real crew voices, which only the owner can settle.

M61 (turning Eagle 13.3°) moves the ladder, the equipment and the crew paths, so it should be done before the other moonwalk fixes.

## Changes required

| ID | Detail | Change required |
|---|---|---|
| L03 | Columbia showcase caption | Caption it "After leaving Earth orbit" and draw Earth smaller, or show the CSM on the S-IVB. |
| L13 | Frost and falling ice | Add frost on the cold tanks and a shower of ice from ignition until the tower is cleared. |
| L14 | Ground around the pad is modern | Retouch or replace the imagery from 1969 photographs: restore the crawlerway, and remove the hangar, Shuttle-era pad roads and buildings, and the runway. |
| L16 | Pad floats when zoomed out | Keep the camera above the ground, and close the hardstand and berm down to grade. |
| L26 | Crew cross together | Walk only the commander and command module pilot across. Bring the lunar module pilot in last. |
| L28 | Portable oxygen units | Add the hand-carried unit and its two hoses to each man until he is in the couch. |
| L29 | Crew suits on the arm | Use dark gloves, remove the chest box, and add the mission patch and name tag in the photographed positions. |
| L30 | Closeout crew missing | Add at least Wendt and one technician, and Haise inside the cabin. |
| L34 | Main panel layout | Rebuild the panel from the official drawings. Start with panel 1, which fills the commander’s view. |
| L35 | Launch vehicle engine lights | Add the light cluster and drive it from the engine model. |
| L49 | Exhaust cloud at ignition | See L52. |
| L51 | First-stage flame near the pad | Make the core opaque and white and lengthen it. Let it light the tower and cloud. |
| L52 | Launch cloud | Scale the cloud up several times, make it opaque and flame-lit, push it out both trench ends, and let it linger for minutes. |
| L53 | Service arms swinging away | Shorten the swing so the arms are clear by about 20 m of climb. The game uses upper time limits from the SA-507 manual. |
| L54 | Tower-avoidance yaw | Add the small lean and mention it in the Learn article. |
| L64 | Condensation collar | Add a short-lived cloud at the joint around Mach 1. |
| L71 | Retrorockets missing | Add eight brief flashes at the fairings, then the second-stage set at 549 s. Name them in the staging article. |
| L91 | Suit radio check | Use the real exchange at T−2:17, or at least the call sign "Apollo 11". |
| L94 | "Thrust is Go, all engines" | Trigger it at 175 s. Play Armstrong’s "Staging" and "And ignition" first. |
| L100 | Engine sound in space | Fade outside engine sound as the air thins. Keep a low rumble in the cabin. |
| C15 | When Houston gives Go for TLI | Trigger the clip at 002:26:38 during the coast. Keep "We confirm ignition, and the thrust is Go" at restart |
| C23 | S-IVB propellant after cutoff | Show the residual (about 3,385 kg), or relabel the gauge "Usable for TLI" |
| C27 | Order of "Go for separation" | Play it at 003:14:08 in the separate phase. At separation use the crew call "Sep complete" |
| C35 | Latches drawn on Eagle's ring | Remove the 12 latch blocks from the LM collar; leave a plain flange |
| C36 | Latch position on Columbia | Move the latches inside the ring; leave the outside smooth |
| C42 | Order of "Go for LM ejection" | Trigger at 004:16:45, before the springs fire. Use "we are separated" after |
| C53 | "Correction complete" is spoken too early | Trigger when the pulse ends, not at ignition. Same fault on the return correction |
| C58 | Attitude balls during the roll | Drive the balls from coastOrientation() during both crossings |
| C59 | Computer display in the coast | Keep program 00 but blank the verb, noun and registers outside powered flight, or P23/P52 values at the proper hours |
| C62 | Entry into the Moon's shadow: what you see | Render earthshine on the night side and a solar corona behind the Moon, and stop here in the automatic crossing. It was the sight of the outbound trip |
| C78 | "That was a beautiful burn" | Play it at 135:36:28. At ignition use the onboard line "Burn! A good one." ([AFJ 135:23:44](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html#1352344)) |
| C84 | "Correction complete" on the return | Trigger at the end of the firing |
| C90 | Crew strapped in for days | Unbelt them in coasts; float at least one, with the others at the window or lower bay |
| C91 | Your own body | Hide or cap the collar in first person |
| C95 | Call sign with scripted voices | Change every joined-flight line to "Apollo 11, Houston" |
| M29 | Direction of the face-up yaw | Reverse the sweep in descentYaw so the windows pass through south. Keep the final heading. Reverse the jet pattern too |
| M38 | View of the site through the window | Move or cut back the outside structure and lower sill so the scale is clear to about 65°. Test that the aim point is visible through all of P64 |
| M41 | Where automatic guidance was aiming | Aim P64 short at the West Crater boulder field, so someone must extend the range |
| M43 | Boulder field and manual takeover | Tell the player at takeover. Show the boulder field and make the assisted run fly over it |
| M44 | Forward speed in P66 | Refit the assisted P66 path to these callouts, including the 5° then 16° pitch |
| M61 | Heading of the landed Eagle | End the descent 13.3° left of west. Re-check the ladder, MESA and surface layout that depend on it |
| M64 | "UNITED STATES" panel | Add the panel at the photographed place and size. Use the chosen country name with custom flags |
| M79 | Flag at liftoff | Knock the flag over as the ascent engine lights |
| M84 | "I have you on radar" | Change to VHF ranging or sextant, for example "I have VHF ranging on you" |
| M90 | Which ship flew the docking | Make Columbia the active ship: its jets, its fuel gauge, the player as CMP, Eagle in attitude hold. Rewrite the CMP line and manual |
| E04 | Jettison bag | Drop the bag from the porch, then leave it beside and under the descent stage |
| E05 | Line (LEC) on the commander as he descends | Draw the LEC from his neck-ring strap to the hatch until about 109:26, then stow it on the strut |
| E07 | TV picture from the MESA | Model the camera on the MESA, and offer a monochrome, high-contrast TV view of the ladder |
| E20 | Hasselblad sent down before the sample | Add the LEC camera transfer as a step |
| E21 | Camera worn on the chest | Put the silver EL Data Camera on the chest bracket and hand it over at the recorded points |
| E22 | Taking photographs | Add a photo action at the mapped camera stations, or say in the briefing that photography is left out |
| E23 | Plaque | Add the plaque on the front strut behind the ladder, the unveiling and the tape of the reading |
| E24 | Moving the TV camera | Add the tripod, camera and white cable with a relocation step |
| E25 | President’s call | Add the call as a tape event after the flag, and a timeline marker |
| E33 | Thigh pocket shape | Rebuild as thin fabric that lies flat when empty and bulges with the bag |
| E43 | Direction the flag points | Turn the default bearing by about 110° so the fly points towards Eagle |
| E44 | The salute | Move the pilot to the pole side and the commander back 7.5 m with the camera |
| E61 | Seismic tape line | Play it at the flip, and use the 111:06:34 array call when the panels open |
| E66 | "Documented" samples | Let the commander pick up a run of rocks, with 10072 as the one examined. One rock misrepresents the job |
| E78 | NASA emblem on the suit | Move it to the upper right breast. The chest unit and hoses should partly hide it |
| E87 | Fast gait | Lengthen the time aloft so the body visibly rises and floats. Uncommitted edits to locomotion.ts, steps.ts and eva.ts appeared during this audit and were not tested |
| E88 | Cadence of the fast gait | Slower, longer strides. Same fix as above |
| E93 | Eagle’s heading | Rotate the lander and all equipment by −13.3°. This moves the shadow to the correct side of the ladder and puts the MESA in shade |
| E96 | Stars | Draw no stars while the sunlit surface or lander is in view |
| E97 | Rocks | Cut stones over 0.5 m by about 80% near Eagle, add more pebbles, and place the mapped rocks |
| E98 | Craters near Eagle | Place the mapped craters and soften the random ones |
| E103 | Lander foil and markings seen close up | Model crinkled foil with real highlights. The hardware audit should own this |
| E105 | TV call at the start of the EVA | Trigger it at resumeAt, when he starts down the ladder |
| R17 | End of blackout on the radio | Delete the line. Play the real unanswered Evans calls, then Armstrong at 195:12:31 |
| R45 | Helicopters | Add at least Helicopter 53 hovering in Stable II, with a second helicopter and rotor sound |
| R50 | Final recovery call | Replace with the real Stable 1 exchange |
| R60 | "That was a beautiful burn" (Collins) | Queue it at acquisition of signal after the burn |
| R61 | "Roger. Go for DOI" (Aldrin) | Play at 101:18:00 with Duke's call |
| R62 | "You're Go for LM ejection" (McCandless) | Play it about 18 s before release |
| R73 | Call sign in scripted lines | Say "Apollo 11" except while the LM is flying separately |
| R77 | Learn "intercom" model note | Rewrite the note to match the present sound system |
| R96 | trans-earth-injection, photo caption | Caption it "The Moon after departure, with Mare Crisium left of centre. The right side cannot be seen from Earth" |

## Launch pad to Earth orbit

### Title screen and rocket showcase

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L01 | Mission name, dates, patch | "Apollo 11", "16 – 24 JUL 1969", mission insignia (home-0.jpg; src/ui/home.ts) | Launch 16 July 1969, splashdown 24 July ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | good | None |
| L02 | Saturn V showcase moment | Frozen at T+4 s, climbing past the tower with flame under five bells (home-0.jpg; src/world/launcher.ts showroom) | Liftoff with the arms swinging away ([KSC-69PC-442](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-442HR.jpg)) | mostly acceptable | The flame is short and pale and the exhaust cloud is almost absent. Reuse the corrected liftoff plume and cloud from L51 and L52. |
| L03 | Columbia showcase caption | Second slide shows the CSM alone over Earth with its dish antenna deployed, captioned "Columbia, Earth orbit" (home-1.jpg; src/ui/home.ts:6) | Columbia circled Earth attached to the S-IVB and Eagle. It separated at 3:17 GET, after translunar injection ([SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | unacceptable | Caption it "After leaving Earth orbit" and draw Earth smaller, or show the CSM on the S-IVB. |
| L04 | Mission flag choice | "Mission flag" menu changes the markings on the rocket. Default is the US flag (home-0.jpg; src/data/markings.ts) | US flag, "USA" and "UNITED STATES" only ([KSC-69PC-241](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-241HR.jpg)) | mostly acceptable | The only disclosure found is in the Saturn V Learn article. Add "Apollo 11 flew US markings" under the menu. |
| L05 | Difficulty levels and Auto play | Easy, Medium, Hard, each with a one-line description (home-0.jpg; src/ui/home.ts) | Game choice. Saturn guidance flew the ascent ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | acceptable | None |
| L06 | Briefing claim | "We’ve used NASA photos and flight data to recreate Apollo 11 as closely as possible" (src/ui/briefings.ts, read in code only) | True of trajectory and timings. Not true of the cabin panel (L34) or the Cape (L14) ([CSM News Reference](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=92)) | mostly acceptable | Say what is reconstructed and what is simplified, or correct those items. |

### Pad 39A, the Cape and the sky

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L07 | Launcher and tower layout | Red tower, nine arms, hammerhead crane, grey base on pedestals, four hold-downs (ready-far.jpg, ready-back.jpg) | 398 ft tower, nine arms, crane hook at 376 ft, 445 ft overall, four hold-downs ([press kit, launch complex 39](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=168); [KSC-69PC-241](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-241HR.jpg)) | acceptable | None |
| L08 | Crane and tower colours | Red tower, yellow crane jib (t10-m0.jpg, home-0.jpg) | Photos show a yellow counterweight housing and a jib that is mostly red ([KSC-69PC-241](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-241HR.jpg), [KSC-69PC-442](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-442HR.jpg)) | mostly acceptable | Paint the outer jib red and keep the counterweight end yellow. |
| L09 | Launcher deck colour | Dark grey base (t-8-m0.jpg) | Grey at rollout ([KSC-69PC-241](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-241HR.jpg)) | good | None |
| L10 | Mobile service structure absent | Not drawn during boarding or launch (ready-far.jpg). Learn says it left before launch | Removed at about T−11 h ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=170)) | good | None |
| L11 | Propellant tanks at the pad edge | White spheres on round pads, northwest and northeast (t10-m1.jpg; models/complex.mjs) | One 900,000 gal oxygen tank and one 850,000 gal hydrogen tank near the perimeter ([press kit, pad areas](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=172)) | acceptable | None |
| L12 | Cold vapour from the stages | White vapour streams off the vehicle before ignition (ready-m0.jpg; src/world/plumes.ts vents) | Oxygen boiloff was vented and topped up until pressurisation ([SA-507 manual §IV](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf#page=71)) | acceptable | None |
| L13 | Frost and falling ice | Clean painted tanks. No ice falls at ignition or liftoff (t-1-m0.jpg, w5-n.jpg; no such effect found in src/gpu or src/world) | Photos show a white coating on the first-stage oxygen tank and debris streaming off at liftoff ([KSC-69PC-442](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-442HR.jpg)) | unacceptable | Add frost on the cold tanks and a shower of ice from ignition until the tower is cleared. |
| L14 | Ground around the pad is modern | Texture is present-day USGS aerial imagery (scripts/cape.mjs; public/assets/world/pad.webp). The SpaceX hangar and its blue doorway show at the foot of the crawlerway (t-8-m2.jpg). The wider map includes the Shuttle runway | The hangar was built in 2015 ([LC-39A history](https://en.wikipedia.org/wiki/Kennedy_Space_Center_Launch_Complex_39A)). The runway opened in 1976 ([history](https://en.wikipedia.org/wiki/Shuttle_Landing_Facility)) | unacceptable | Retouch or replace the imagery from 1969 photographs: restore the crawlerway, and remove the hangar, Shuttle-era pad roads and buildings, and the runway. |
| L15 | Disclosure of modern imagery | docs/plan.md says "modern aerial" imagery. The Pad 39A Learn article says only that positions are approximate (src/learn/launch.ts) | Game disclosure, no historical claim | mostly acceptable | State in the Learn article that the surrounding ground is modern until it is replaced. |
| L16 | Pad floats when zoomed out | At T+5 and T+8, zoom 2.6 (allowed range .4–3) shows the underside of the hardstand hanging in the sky with no ground (w5-wide.jpg, w8-wide.jpg, w5-south.jpg) | The hardstand sat on a solid mound rising from the surrounding land ([S69-40640](https://www.apollojournals.org/alsj/a11/ap11-S69-40640HR.jpg)) | unacceptable | Keep the camera above the ground, and close the hardstand and berm down to grade. |
| L17 | Water and vegetation near the pad | Lagoons, beach and green scrub visible from the arm (arm-look-left.jpg, t10-m1.jpg) | Lagoon and scrub close to the pad ([S69-40640](https://www.apollojournals.org/alsj/a11/ap11-S69-40640HR.jpg), [S69-39526](https://www.apollojournals.org/alsj/a11/ap11-S69-39526.jpg)) | acceptable | None |
| L18 | Weather and clouds at launch | Scattered cumulus and high thin cloud, hazy horizon (t6-m0.jpg; cloud amounts in src/flight/localWeather.ts) | 10% cumulus, 20% altocumulus, 90% cirrostratus, 84.9 °F, 6.4 kn from 175° ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm)) | acceptable | None |
| L19 | Cloud edges | Nearby clouds break into pixel-like speckles at the edges (arm-look-left.jpg, ready-m0.jpg) | Soft-edged cloud ([KSC-69PC-399](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-399.jpg)) | mostly acceptable | Smooth the cloud edge sampling. |
| L20 | Distant thunderstorms | None seen | Distant thunderstorms were observed at launch, and Collins mentioned storms downrange at T+8:34 ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm), [AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Add a few distant storm towers offshore. |
| L21 | Sunlight at 9:32 am | Morning light from a Sun 36.5° high, using measured radiation (src/flight/daylight.ts; launch-weather article) | Launch at 9:32 am EDT ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm)). Radiation measurements are in [AS-506 table A-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=257). Sun angle itself not independently recomputed | acceptable | None |
| L22 | Sky during boarding | Low, cool light with broken cloud at T−2:35 (arm-start-ui.jpg) | Pale hazy sky, about 6:54–7:07 am EDT ([KSC-69PC-399](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-399.jpg), [AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | acceptable | None |

### Access arm, White Room and boarding

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L23 | Arm 9 at the 320 ft level | "Level 320, Arm 9, LC 39A" sign and "Deck 320 ft" (arm-start-ui.jpg) | Swing Arm 9 at the 320 ft level ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=169), [AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L24 | Arm structure and floor | Open red truss, red grating floor, red rails, big white air duct (arm-5-m0.jpg) | The photo shows a dark solid-looking floor, orange and mesh rails, and a yellow-and-black striped handrail ([KSC-69PC-399](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-399.jpg)) | mostly acceptable | Change the floor and rail finish to match the photo. |
| L25 | Signs on the arm | "Mind the step", "Exit to tower", "Intercom crew access", "Pad 39A Apollo 11" (arm-5-m0.jpg, arm-9-m0.jpg; scripts/markings.mjs) | No photograph or drawing found for these signs. Not verified | mostly acceptable | Match photographed signs or remove the invented ones. |
| L26 | Crew cross together | All three walk the arm in a line, with the lunar module pilot directly behind the commander (arm-5-m1.jpg; src/world/gantryWalk.ts) | Armstrong and Collins crossed first. Aldrin waited in a chair by the elevator until called ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | unacceptable | Walk only the commander and command module pilot across. Bring the lunar module pilot in last. |
| L27 | Boarding order and couches in Learn | Armstrong left, Collins right, Aldrin middle and last (white-room article, learn-white-room.jpg) | Same order ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html), [NASA](https://www.nasa.gov/history/50-years-ago-the-journey-to-the-moon-begins/)) | good | None |
| L28 | Portable oxygen units | Crew walk empty-handed with no hoses (crew-4-1-0.6-0.jpg). The Learn article says each man carried an oxygen supply | Armstrong carries his unit across the arm with the hoses attached ([KSC-69PC-399](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-399.jpg)) | unacceptable | Add the hand-carried unit and its two hoses to each man until he is in the couch. |
| L29 | Crew suits on the arm | White suits, clear helmets, caps and US flag on the left shoulder. White gloves. A white chest box with the NASA emblem on the wearer’s left (crew-4-1-0.6-0.jpg, crew-8-2-0.6-0.jpg) | Dark gloves with striped wrists, two round emblems either side of a name tag, no chest box ([KSC-69PC-399](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-399.jpg)) | unacceptable | Use dark gloves, remove the chest box, and add the mission patch and name tag in the photographed positions. |
| L30 | Closeout crew missing | Nobody in the White Room. Disclosed in the Learn article (arm-12.2-m0.jpg) | Guenter Wendt’s team, a suit technician and Fred Haise helped the crew in and closed the hatch ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | unacceptable | Add at least Wendt and one technician, and Haise inside the cabin. |
| L31 | White Room interior | Roomy, with cupboards, worktops, gauge panels and a four-step striped staircase (arm-12.2-m0.jpg, arm-14.2-m1.jpg) | The game says it was placed from photos, not a plan (models/whiteRoom.mjs). I found no source for the staircase or cabinets. Not verified | mostly acceptable | Check against White Room photographs and remove the staircase if none shows it. |
| L32 | Gauges marked PSIG | Two dial panels with fixed needles (arm-14.2-m1.jpg). The Learn article says they are representative and that no source fixes their function | No source found. Not verified | mostly acceptable | Remove the panels or replace them with photographed equipment. |
| L33 | Side hatch and protective cover | One-piece hatch opens outward through the white boost cover (arm-14.2-m0.jpg) | Crew entered by the side hatch. The boost cover was fitted over it later, at about T−1:30 ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | acceptable | None |

### Inside Columbia before launch

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L34 | Main panel layout | Generic rows of switches under invented headings, "P1 Flight Control" to "P5 Fuel Cells" (cabin-panel.jpg, cock-ready.jpg; models/console-layout.json) | Nine numbered panels with different groupings. Panel 1 had an altimeter, entry monitor, acceleration meter, event timer and guarded backup switches ([CSM News Reference pp. 83–86B](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=92)) | unacceptable | Rebuild the panel from the official drawings. Start with panel 1, which fills the commander’s view. |
| L35 | Launch vehicle engine lights | A single "LV ENGINES" legend that is never lit (src/world/cabin.ts panelReadings) | Five numbered lights, yellow before ignition and out above 90% thrust, plus LIFTOFF, S-II SEP, LV RATE and LV GUID ([CSM News Reference p. 86A](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=92)) | unacceptable | Add the light cluster and drive it from the engine model. |
| L36 | MASTER ALARM and ABORT | Red legends painted on the panel, always visible (cabin-down.jpg, cock-8.jpg) | Both glow red only when triggered ([CSM News Reference p. 86A](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=92)) | mostly acceptable | Keep them dark unless active. |
| L37 | Computer display before launch | Program 02 with V06 N62 and zeros (cock-ready.jpg) | Program and noun in use at T−2 h not verified | mostly acceptable | Find the prelaunch display in the checklist, or blank the data rows. |
| L38 | Computer display in ascent | Program 11, V06 N62, with speed, climb rate and height updating (cock30.jpg, cock400.jpg) | The game’s own reading of noun 62 is consistent. Not checked against an Apollo 11 checklist | acceptable | None |
| L39 | Attitude balls | Two balls show pitch only (cock400.jpg). Disclosed in Learn | Attitude ball plus error and rate needles for all three axes ([CSM News Reference P-103, p. 86B](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=92)) | mostly acceptable | Show the roll programme on the ball and add the needles. |
| L40 | Seating | Commander left, lunar module pilot centre, command module pilot right (cabin-right.jpg; src/world/cabin.ts) | Armstrong left, Aldrin centre, Collins right ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L41 | Suited crew in couches | Helmets on, straps fastened, bare-looking white gloved hands held up (cabin-right.jpg) | Suited, with suit hoses and communication cables connected ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Correct the gloves and connect both hoses and the cable. |
| L42 | Windows covered by the boost cover | Left window looks through one round port (cabin-window.jpg). Daylight and cloud show through it | Armstrong had a window through the cover, Aldrin had the hatch window, Collins had none until jettison ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L43 | Hatch closing time | Cabin opens at T−2:35:00 with "Hatch: Sealed" and "Crew 3 / 3" (hatch-ui.jpg) | Aldrin boarded at 7:07 am. The hatch closed at about T−2:07 ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Show "Open" until T−2:07 or advance the clock on entering. |
| L44 | Cabin pressure reading | Falls from near 1 atmosphere to about a third during ascent (src/world/cabin.ts, read in code only) | Cabin fell to about a third of sea-level pressure ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | acceptable | None |

### Countdown

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L45 | Jump from T−2:07 to T−10 s | "Start countdown" skips to the last ten seconds. The task panel says so (task.jpg) | Two hours of checks, arm parked at T−43 min and fully back at T−5 min ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=169), [AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | acceptable | None |
| L46 | "Clear the launch team" and "Start countdown" | The commander starts the count (ready-m0.jpg) | The launch centre ran the count. An automatic sequencer took over at about T−3:10 ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Reword as "Ready for launch" and show the automatic sequence. |
| L47 | Jack King’s countdown | Tape: "Ten, nine, ignition sequence start. Six, five…" in step with the clock (live run; t-8-m0.jpg) | Same recording and words, apart from "starts" ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L48 | Engine start order | Thrust rises from about T−3.5 s, centre engine first, full by T−1 (t-3-m0.jpg, t-1-m0.jpg; src/flight/launchPropulsion.ts) | Start signals T−6.4 to −5.9 s, all thrust good at T−1.6 s ([AS-506 table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=36)) | good | None |
| L49 | Exhaust cloud at ignition | Small thin pink-grey puffs around the base (t-3-m0.jpg, t-1-m0.jpg) | Dense white and orange cloud pouring from both trench ends ([KSC-69PC-442](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-442HR.jpg)) | unacceptable | See L52. |

### Liftoff and tower clear

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L50 | First motion and liftoff times | First motion T+0.3 s. Timeline lists liftoff at T+0.63 s (src/flight/missionTime.ts) | 0.3 s and 0.63 s ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | good | None |
| L51 | First-stage flame near the pad | Short, pale, half-transparent yellow flame (w5-n.jpg, t10-m0.jpg) | Opaque white-hot column about as long as the rocket ([KSC-69PC-442](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-442HR.jpg), [S69-39526](https://www.apollojournals.org/alsj/a11/ap11-S69-39526.jpg)) | unacceptable | Make the core opaque and white and lengthen it. Let it light the tower and cloud. |
| L52 | Launch cloud | A thin haze that barely reaches a third of the tower, mostly gone by T+10 s (w5-n.jpg, w8-wide.jpg, w12-wide.jpg; compare cmp5.jpg) | Opaque brown and orange clouds, as high as or higher than the tower, on both sides ([S69-39526](https://www.apollojournals.org/alsj/a11/ap11-S69-39526.jpg), [S69-40640](https://www.apollojournals.org/alsj/a11/ap11-S69-40640HR.jpg)) | unacceptable | Scale the cloud up several times, make it opaque and flame-lit, push it out both trench ends, and let it linger for minutes. |
| L53 | Service arms swinging away | At 23 m altitude (T+5 s) four arms still reach toward the rocket (w5-n.jpg; src/world/launcher.ts) | In a photo at about the same height no arm reaches toward the rocket ([KSC-69PC-442](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-442HR.jpg)). Five arms swung at first motion ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=168)) | unacceptable | Shorten the swing so the arms are clear by about 20 m of climb. The game uses upper time limits from the SA-507 manual. |
| L54 | Tower-avoidance yaw | Vehicle climbs dead vertical, "Pitch 90.0°", until 13.2 s (t10-m0.jpg; no yaw in src/flight/saturn.ts) | Deliberate yaw away from the tower from 1.7 to 9.7 s ([AS-506 table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=36), [AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | unacceptable | Add the small lean and mention it in the Learn article. |
| L55 | Liftoff call | Tape: "All engine running. Liftoff!… 32 minutes past the hour" at T+0 (live run) | Same ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L56 | "Tower cleared" and "Clock" calls | Not played. The unused game script has "The tower is clear" | Armstrong "Roger. Clock" at 0:04, King "Tower cleared", control passes to Houston ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Add both tapes before the roll call. |
| L57 | Launcher water | No visible water on the deck (w5-n.jpg). Learn gives the rates | Deck spray at 50,000 gal/min from liftoff, trench water from T−10 s ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=171)) | mostly acceptable | Add spray and steam on the deck. |

### Vehicle markings and shape

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L58 | Roll pattern and lettering | Black and white bands, flag on the first stage, red "USA" below, "UNITED STATES" down the second stage (ready-close.jpg, home-0.jpg) | Same arrangement ([KSC-69PC-241](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-241HR.jpg)) | good | None |
| L59 | Overall shape and stage joins | Five bells, four fins and fairings, interstage, flared sleeve, adapter, escape tower (w8-n.jpg, c163.1.jpg) | Matches the photo ([KSC-69PC-241](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-241HR.jpg)) and 363 ft height ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=112)) | good | None |
| L60 | Spacecraft colours on the pad | White boost cover, silver-grey service module, white adapter, black instrument ring (ready-m1.jpg, home-0.jpg) | Same ([KSC-69PC-442](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-442HR.jpg)) | good | None |
| L61 | Top of the discarded first stage | A bright silver dome bulges above the stage rim (c163.6.jpg; models/saturn.mjs) | Dome height inside the forward skirt not verified | mostly acceptable | Check it against a dimensioned first-stage drawing. |

### Climb, staging and orbit

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L62 | Roll programme | 72.058° heading, roll from 13.2 to 31.1 s (src/world/world.ts:launch; t22-m0.jpg) | Same times and heading ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm)) | good | None |
| L63 | Pitch, speed and altitude | Mach 1 at 66.3 s and 7.8 km, peak pressure 35.2 kPa at 83 s and 13.6 km (t66.3-m0.jpg, t83-m0.jpg) | 66.3 s, 4.236 nmi. 83.0 s, 7.326 nmi, 735.17 lb/ft² ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11d_Ascent_Phase.htm)) | good | None |
| L64 | Condensation collar | No vapour around the stage joint at T+66, 75 or 83 s (c66.jpg, c75.jpg, c83.jpg). Learn shows the photo | A bulbous white cloud formed behind the first/second stage joint ([KSC-69PC-397](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-397HR.jpg)) | unacceptable | Add a short-lived cloud at the joint around Mach 1. |
| L65 | Passing through cloud | Vehicle fades into white cloud at about 1.3 km (t31-m0.jpg) | Cumulus base 2,400 ft covering 10% of the sky ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm)). Whether the vehicle entered cloud is not verified | acceptable | None |
| L66 | First-stage plume at altitude | Smooth bright orange jet to about 27 km (t83-m0.jpg, t110-m0.jpg) | Plume flares very wide, with ragged dark and orange streaks ([KSC-69PC-413](https://www.apollojournals.org/alsj/a11/ap11-KSC-69PC-413HR.jpg)) | mostly acceptable | Widen it faster and add turbulent dark streaks and gas curling back to the base. |
| L67 | Plume above 40 km | Large faint grey envelope (t135.6-m0.jpg, t150-m0.jpg) | Plume grey by 40 km on AS-501 to 503 ([flight evaluation](https://ntrs.nasa.gov/api/citations/20160013592/downloads/20160013592.pdf#page=63)) | acceptable | None |
| L68 | Loads | 3.41 g at T+150 s, then 0.05 g after staging (t150-m0.jpg, t162.9-m0.jpg) | Peak near 4 g at first-stage cutoff ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L69 | Centre engine cutoff | 135.2 s, with "Inboard cutoff" tape (live run) | 135.2 s command, Armstrong’s call at 2:17 ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm), [AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L70 | First-stage separation | 162.3 s at 66.7 km and 2,405 m/s over ground (t162.9-m0.jpg) | 162.3 s, 7,882.9 ft/s Earth-fixed ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11d_Ascent_Phase.htm)) | good | None |
| L71 | Retrorockets missing | Only the four forward-pushing motors fire. The first stage just drifts back (c163.1.jpg, c163.6.jpg). No retrorocket effect found in src/ | Eight retrorockets in the first-stage fairings fired at separation ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html), [SA-507 manual §IV](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf)). The second stage also fired retrorockets ([AS-506 table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=37)) | unacceptable | Add eight brief flashes at the fairings, then the second-stage set at 549 s. Name them in the staging article. |
| L72 | Second-stage plume | Bright saturated blue glow (t175-m0.jpg, t193.5-m0.jpg) | The game’s Learn article calls the hydrogen plume pale and hard to see. No Apollo 11 colour image of it checked. Not verified | mostly acceptable | Cut the brightness and saturation to a faint, nearly clear plume. |
| L73 | Interstage ring | Falls away at 192.3 s (t193.5-m0.jpg) | 192.3 s ([AS-506 table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=37)) | good | None |
| L74 | Escape tower jettison | 197.9 s with the cover attached. "Tower’s gone" tape (t198.4-m0.jpg, cock203-up.jpg) | 197.9 s, call at 3:17 ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm), [AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L75 | Second-stage thrust changes | Centre cutoff 460.6 s, mixture shift about 498 s. Thrust readout 5,138 then 3,155 kN (t201 and t500-m0.jpg) | 460.6 and 498.0 s ([AS-506 table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=37)) | good | None |
| L76 | Camera from T+5 to T+8 min | Default view moves close to the nose and shows a dark, blue-lit spacecraft with no Earth or engines (t300-m0.jpg, t500-m0.jpg). This followed cockpit toggles in my test | Presentation choice, no historical counterpart | mostly acceptable | Check this view after a cockpit toggle. Return to the full vehicle. |
| L77 | Second-stage separation and third-stage start | 549.0 s and 552.2 s at 187.4 km (t549.8-m0.jpg, t556-m0.jpg) | 549.0 and 552.2 s, 101.175 nmi ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11d_Ascent_Phase.htm), [AS-506](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=38)) | good | None |
| L78 | Orbit insertion | 191.2 km, 7,793.4 m/s, 32.7°N 52.5°W at T+712 s (t712-m0.jpg) | 709.33 s, 103.176 nmi, 25,567.9 ft/s, 32.50°N 52.65°W geocentric ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11d_Ascent_Phase.htm)) | good | None |
| L79 | View from orbit | Earth through the hatch window after cutoff (cock700.jpg). Cloud pattern is not from July 1969 (docs/plan.md) | Crew reported good visibility ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | acceptable | None |

### Player tasks and displays

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L80 | Arming stage separations and cutoff | Player must press "Arm S-IC separation", "Arm S-II separation" and "Arm cutoff", or the flight fails (t0.6-m0.jpg; src/flight/mission.ts) | The Saturn’s own computer sequenced these events ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Say in the task panel that on Apollo 11 this was automatic. It is now disclosed only in the staging article. |
| L81 | Steering trim | "Trim −" and "Trim +" during powered flight (t0.6-m0.jpg) | Saturn guidance steered the nominal ascent ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Label it as a game control. |
| L82 | Time acceleration | 1× to about T+12 s, up to 10× on the first stage, 19× on the second, with a visible "Accelerating time… 19×" badge (live run) | Game choice, clearly disclosed on screen | good | None |
| L83 | Units | Metric readouts on screen, feet per second on the computer display (cock400.jpg) | Crew and controllers used feet and nautical miles ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | acceptable | None |
| L84 | "Terminal count" label | Used for the last ten seconds (t-8-m0.jpg) | The terminal countdown began at T−28 h ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | mostly acceptable | Call it "Final count". |
| L85 | Systems panel | Mass 2,938,315 kg, hydrogen 24.54 kg, oxygen 278.96 kg (systems.jpg) | Ignition mass agrees with [AS-506 section 20](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=235) as cited by the game. Spacecraft reactants not re-checked | acceptable | None |

### Camera views

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L86 | Tracking and chase cameras | Cameras fly beside the vehicle to orbit (t83-m0.jpg, t193.5-m1.jpg) | Invented viewpoints. No such camera flew. Learn says Apollo 11 carried no second-stage camera | acceptable | None |
| L87 | Entering the cockpit | Camera slides through the hull. Brief frames show the outside while labelled "Commander seat" (t201-cockpit.jpg, t712-m2.jpg) | Presentation choice | acceptable | None |
| L88 | Commander’s seat view | Panel, window and shoulder of the next crewman (cock30.jpg) | Viewpoint is right, but the panel is wrong (L34) ([CSM News Reference](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=92)) | mostly acceptable | Fix with L34. |

### Radio, captions and sound

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L89 | Source labels | Every line is marked "Tape", "AI" or "Guide" (arm-start-ui.jpg, t-8-m0.jpg) | Clear disclosure of real and recreated speech | good | None |
| L90 | Boarding lines | AI: "Commander, we’re at the white room. I’ll follow you in." and "Watch your step on the swing arm." (arm-start-ui.jpg; src/data/radio.json) | Invented, and the second speaker, Aldrin, was not on the arm then ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Use Wendt’s or the test conductor’s recorded words, or keep one line and fix the speaker. |
| L91 | Suit radio check | AI Houston: "Columbia, Houston. Loud and clear on all three suits." (ready-m0.jpg) | On the pad McCandless called "Apollo 11, this is Houston". Most checks were with the test conductor at the Cape ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | unacceptable | Use the real exchange at T−2:17, or at least the call sign "Apollo 11". |
| L92 | Roll programme call | Tape at 13.2 s (live run) | 0:13 ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L93 | Maximum pressure call | AI Houston: "You are past peak dynamic pressure." (t110-m0.jpg) | No such call to the crew. The public commentary said "We’re through the region of maximum dynamic pressure now" ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Replace it with that recorded commentary. |
| L94 | "Thrust is Go, all engines" | Tape plays at 162.4 s, before the second-stage engines light. Thrust readout is 336 kN (live run; t162.9-m0.jpg) | Said at 2:55, about 9 s after the engines reached full thrust ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html), [AS-506](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=37)) | unacceptable | Trigger it at 175 s. Play Armstrong’s "Staging" and "And ignition" first. |
| L95 | "Guidance has converged" | Tape plays at about 270 s (live run) | 3:44 = 224 s ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Trigger it at 224 s. |
| L96 | "Staging, and ignition" | Tape starts at 549 s, 3 s before ignition (live run) | 9:15 = 555 s ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Trigger it at 553 to 555 s. |
| L97 | Cutoff and orbit call | "Roger. Shutdown. We copy 101.4 by 103.6." at T+700 s (live run) | McCandless at 11:51 = 711 s, answering Collins at 11:45 ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Play Armstrong’s "Shutdown" and Collins’s report first. |
| L98 | Missing key calls | No "Go for staging", "skirt sep", "visual is Go", or Collins’s "finally gave me a window" (src/data/archive.json) | All in the transcript ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Add two or three of them. |
| L99 | Radio beeps | Added around Houston calls. Switch in Sound settings (src/sound/quindar.ts). My tone check of five source clips found no beeps already in them | 2,525 and 2,475 Hz tones keyed the ground transmitters ([ALSJ](https://www.apollojournals.org/alsj/quindar.html)) | acceptable | None |
| L100 | Engine sound in space | Engine roar follows thrust in every view, including outside the vehicle above the atmosphere (src/audio.ts tick, read in code only) | No air carries sound to an outside camera there. The same file already silences outside views on the Moon for this reason | unacceptable | Fade outside engine sound as the air thins. Keep a low rumble in the cabin. |
| L101 | Music | Composer’s track starts with the countdown. It can be switched off (src/sound/score.ts, read in code only) | Game choice with its own switch | acceptable | None |

### Learn articles and timeline

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| L102 | Launch timeline events | Ingress, hatch −2:07:11, engine start −8.9 s, max pressure 1:23, stagings, jettison 3:17.9, orbit 11:49.33 (src/flight/missionTime.ts) | All match ([SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm), [AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | good | None |
| L103 | Ingress marker | T−2:35:00 marked "Simulation" | Armstrong logged aboard at 6:54 am EDT, Aldrin at 7:07 ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | acceptable | None |
| L104 | Access arm article | 12° at about T−43 min, full at T−5 min, 320 ft | Same ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=169)) | good | None |
| L105 | Crawler and road article | 5% grade, 10 arcminute levelling, about six hours | Same ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=169)) | good | None |
| L106 | Flame trench article | 58 ft wide, 50,000 gal/min deck spray | Same ([press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=171)). The 450 ft length was not found there | acceptable | None |
| L107 | Countdown, hold-down and first-stage articles | −8.9, −6.4, −5.9, −1.6, +0.3, 135.20, 161.63, 162.30 s | Same ([AS-506 table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=36)) | good | None |
| L108 | Guidance article | Tells the reader to watch the roll just after tower clear. No mention of the yaw | Yaw from 1.7 to 9.7 s ([AS-506 table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=36)) | mostly acceptable | Add one sentence on the yaw. |
| L109 | Launch controls article | Text and photo describe five numbered engine lamps. The game panel has none (learn-launch-controls.jpg) | Description is right ([CSM News Reference p. 86A](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=92)) | mostly acceptable | Fix the panel (L35) or say the lamps are not modelled. |
| L110 | Intercom article | Says the beeps are shortened to 74 and 72 ms (src/learn/controls.ts:635). The code plays 250 ms (src/sound/quindar.ts) | Internal contradiction | mostly acceptable | Correct the text to 250 ms. |
| L111 | Staging article | Explains mass, speed and the settling motors. Says only "a rearward push" for the spent stage | That push came from eight retrorockets ([AFJ](https://www.apollojournals.org/afj/ap11fj/01launch.html)) | mostly acceptable | Name the retrorockets. |
| L112 | Instrument Unit, hydrogen and battery figures | 337.1 Ah from battery 6D40, 96.3% (instrument-unit article) | Same ([AS-506 table 13-4](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=186)). Other figures in these articles only sampled | acceptable | None |
| L113 | Photo captions | Assembly, rollout, firing room and launch photos, each with an ID and link (learn-*.jpg) | Four articles viewed. IDs for the rest not checked one by one | acceptable | None |

### Not checked

- Sound was not listened to. Call timing comes from the on-screen captions in one Auto play run on quintus. Engine sound and music were read in code.
- Flown on Easy only, at 1440 × 900 in headless Chrome. Medium, Hard, phone layout and the failure screens were not run.
- The walk along the arm, the entry through the hatch and the stage animations were checked as still frames, not in motion.
- Differences between Collins’s suit and the two moonwalk suits, boot covers worn on the pad, and couch details.
- White Room floor plan, the steps to the hatch, the arm signs and the wall instruments. No drawing was found.
- The computer display during the pad wait, and Saturn manual steering on Apollo 11.
- Position of the first-stage oxygen tank dome, individual nozzle swivel, and the colour of the second-stage plume on film.
- The launch film itself. Plume, cloud, ice and arm findings rest on still photographs whose exact times are not recorded.
- Sun position at the pad was not recomputed. Cloud amounts were taken from the game’s code, not measured in the picture.
- Of about 35 launch articles, the main dates, times and sizes were compared with sources. Derived formulas, most photo numbers and the Technical tabs were only read in code.
- The third title slide (Eagle) belongs to another segment.
- Screenshots are in /tmp/ml-audit/launch/shots. Side-by-side comparisons are cmp5.jpg and cmp12.jpg in /tmp/ml-audit/launch.

## Earth orbit, docking and the Earth–Moon coasts

### Earth parking orbit

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| C01 | Insertion and coast orbit | Altitude 191.9 km, 7,792.5 m/s; period 88.16 min (park-1185.png; flight/saturn.ts; src/learn/orbits.ts:319) | Insertion 000:11:49.33 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm). Period and insertion state agree with the builder's comparison to [AS-506 evaluation](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf); I recomputed 88.16 min from the stated axis. I did not re-read the insertion table itself | good | None |
| C02 | Orbit growth from hydrogen venting | Altitude stays near 190 km all coast; Learn admits a fitted orbit and mentions venting (orbits.ts:321) | PAO reported the orbit raised by venting to 107 x 105.7 nmi by 002:08. [AFJ 002:09:17](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0020917) | mostly acceptable | Let the coast altitude rise slowly, so restart is at the recorded 105.8 nmi ([Mission Report PDF p.117](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117)) instead of 102.07 nmi (docs/audit/orbits.md:124) |
| C03 | Ground track | 27.7N 17.4W at 19:45; 30.2N 96.5W at 1:35:16; 4.5S 173.3E just after restart (park-1185, park-chase, tli-9870.png) | Restart at 5.03S 172.55E [Mission Report PDF p.117](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) | good | None |
| C04 | Canary Islands and Sahara views | Islands and African coast under the track at 19:45 and 24:00 (park-1185, park-1440.png) | Geography matches the track. That the crew looked at this moment: not verified | acceptable | None |
| C05 | Sahara colour from orbit | Whole desert is uniform pink-mauve (park-1440.png) | Not verified against an Apollo 11 frame of the Sahara from parking orbit. Modern satellite base map (orbits.ts:91) | mostly acceptable | Reduce the mauve cast; compare with AS11-36-5355, where the same desert is tan-orange |
| C06 | Clouds in parking orbit | Two moving layers, procedural and illustrative, cast shadows (orbits.ts:168; park-chase.png) | The real weather was not reproduced. Crew saw a large low-pressure swirl at 001:24 to 001:25. [AFJ 001:24:51](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0012451) | acceptable | None. The Learn page says the shapes are illustrative |
| C07 | Sunset before TLI | Spacecraft sunset at 002:12:04 (src/flight/pace.ts:27) | Armstrong: "Coming into the terminator" 002:08:26, which is the ground terminator and comes first. [AFJ 002:08:26](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0020826) | good | None |
| C08 | Thin atmosphere and airglow line | Blue limb with a faint green arc above it (park-1185, tli-9870.png) | Colour and height of the arc: not verified for this flight | acceptable | None |
| C09 | Stars beside a sunlit stage | Dozens of stars drawn over a bright S-IVB, SLA panels and sunlit Earth (park-chase, tde-0.png) | Armstrong at 071:59 said that this was the first time on the trip they could recognise constellations. [AFJ 071:59:20](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0715920). Learn explains short exposure (orbits.ts:269) but the exterior view contradicts it | mostly acceptable | Hide stars in exterior views when the craft or Earth is sunlit, as already done in the cabin (world.ts:220) and cislunar views |
| C10 | Star pattern | Procedural, not a catalogue; stated in Learn (orbits.ts:277) | Collins identified Venus out of the window during TLI. [AFJ 002:48:20](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0024820) | mostly acceptable | Use a real bright-star catalogue and planets, at least Venus; experts check star fields |
| C11 | Crew helmets off in orbit | Crew in suits with bare heads and comm caps after 15 min, sealed again from 1:55 (clothing.ts:10-13; park-cockpit.png) | Helmets and gloves came off in orbit (AFJ introduction to the page); suit circuit closed again at 001:55. [AFJ 001:55:00](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0015500) | good | None |
| C12 | S-IVB hydrogen boil-off on the gauge | 72,095 kg falling to 71,449 kg at 1:35 (park-1185, park-chase.png); Learn gives the figures (launch.ts:484-487) | Venting confirmed: [AFJ 002:09:17](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0020917). The exact masses cite [AS-506 evaluation](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf) tables I did not re-read | acceptable | None |
| C13 | Photographs AS11-36-5298 and 5301 in Learn | Captions: cloud shadows; Gulf of California (orbits.ts:41-42) | Both frames are in the parking-orbit sequence [ALSJ image library](https://www.apollojournals.org/alsj/a11/images11.html). The "Gulf of California" identification: not verified | acceptable | None |

### Translunar injection

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| C14 | Restart time and duration | Restart 002:44:16.2, cutoff 002:50:03 (missionTime.ts:68; hud) | [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm): ignition 002:44:16.2, cutoff 002:50:03.03 | good | None |
| C15 | When Houston gives Go for TLI | The tape call "Apollo 11, this is Houston. You are Go for TLI" plays as the engine lights; still on screen at 002:44:30 (tli-9870.png; mission.ts:670) | Given at 002:26:38, more than 17 minutes before ignition. [AFJ 002:26:38](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0022638). A Go after ignition is meaningless | unacceptable | Trigger the clip at 002:26:38 during the coast. Keep "We confirm ignition, and the thrust is Go" at restart |
| C16 | Ignition confirmation | Tape: "We confirm ignition, and the thrust is Go", logged at 002:44:27 (archive.json restart) | Same words and time in the Flight Journal. [AFJ 002:44:27](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0024427) | good | None |
| C17 | Sunrise during the burn | Sun clears the limb 002:48:26.9 to 002:48:32 (pace.ts:28; tli-10130.png) | Armstrong at 002:48:27: "Here comes the old Sun." [AFJ 002:48:27](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0024827). Remarkable agreement | good | None |
| C18 | Lit horizon before sunrise | Glow on the horizon grows through the burn (tli-9960, tli-10110.png) | Collins at 002:46:38: "We got a lighted horizon at 2 1/2 minutes." [AFJ 002:46:38](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0024638) | good | None |
| C19 | Colour of the dawn Pacific | Ocean and clouds turn saturated orange-brown after cutoff (sep-10240.png) | No Apollo 11 photograph of this moment found. Looks like desert, not sea | mostly acceptable | Cut the saturation and keep dark blue water under the red band |
| C20 | J-2 plume | Large bright blue cone (tli-9870.png). Learn says brightness is enhanced (orbits.ts:554) | Collins reported flashes out of window 5 during the burn, not a steady blue cone. [AFJ 002:44:37](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0024437) | mostly acceptable | Make the plume much fainter in vacuum, and add the flicker seen from the right window |
| C21 | Cutoff velocity | 10,800.8 m/s at 002:50:40 (sep-10240.png); 10.842 km/s at shutdown command (orbits.ts:388) | 35,567 ft/s = 10,841 m/s at cutoff [Mission Report PDF p.117](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) | good | None |
| C22 | Player pitch control during TLI | "Take pitch control", A/D trim, with target pitch (tli-9870.png) | The S-IVB was steered by its own Instrument Unit, not by the command module computer. [AFJ, TLI PAD notes](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html). The prompt is marked OPTIONAL but does not say it is invented | mostly acceptable | Add one line: "The Saturn computer flew this burn. Manual steering was a backup." |
| C23 | S-IVB propellant after cutoff | HUD reads 0 kg (sep-10240, sep-11800.png) | The game's own Learn page says about 2,427 kg of oxygen and 958 kg of hydrogen remained (launch.ts:486). The later LOX dump needed it: [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) 005:03:07 | unacceptable | Show the residual (about 3,385 kg), or relabel the gauge "Usable for TLI" |
| C24 | Cutoff call | Tape: "We show cutoff and we copy the numbers in Noun 62" (sep-10240.png) | Archive gives 002:50:35; plays at the right point. [AFJ 002:50:35](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0025035) | good | None |

### Separation, transposition, docking and extraction

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| C25 | Separation attitude manoeuvre | Stage turns from 003:05:03.9 (world.ts; mission.ts separate pitch) | [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm): manoeuvre to transposition attitude started 003:05:03.9 | good | None |
| C26 | Separation time | Panels release at 003:17:04.6 (tde-0.png) | Sources conflict. [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) lists separation 003:15:23.0 and the burn 003:17:04.6; the onboard tape has "Sep!" at 003:17:00. [AFJ 003:17:00](https://www.apollojournals.org/afj/ap11fj/03tde.html#0031700). [Mission Report PDF p.117](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) supports 3:17:04.6 | good | None |
| C27 | Order of "Go for separation" | The clip is queued when the transposition phase starts, after the panels have gone (mission.ts:44, queue transpose:extract). In my stepped capture the caption had not yet replaced the earlier one; read in code | Given at 003:14:08, three minutes before. [AFJ 003:14:08](https://www.apollojournals.org/afj/ap11fj/03tde.html#0031408) | unacceptable | Play it at 003:14:08 in the separate phase. At separation use the crew call "Sep complete" |
| C28 | SLA panels | Four white panels hinge to 45 degrees, then fly free and tumble (tde-0, tde-3.png; vehicles.ts:26-43) | Armstrong saw a panel "going out"; panels were jettisoned after 45 degrees. [AFJ 003:18:19](https://www.apollojournals.org/afj/ap11fj/03tde.html#0031819) | good | None |
| C29 | Separation debris | Clean space. No particles (tde-3 to tde-60.png) | Aldrin: "Look at that trash." [AFJ 003:17:03](https://www.apollojournals.org/afj/ap11fj/03tde.html#0031703). AS11-36-5310 to 5312, one of them in the game's own Learn page, shows a cloud of specks | mostly acceptable | Add a sparse drifting cloud of sunlit flakes around the stage |
| C30 | Turnaround distance and timing | Backs off 31.7 m, stop-start pitch, turn complete about 2 min 36 s (docking.ts:44-51; tde-70.png) | Pitch-up was interrupted several times, and range reached at least 100 ft (30 m). [Mission Report PDF p.31](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=31) | good | None |
| C31 | Who flies the docking | Player, as commander, closes and brakes while "The command module pilot is turning Columbia" (tde-30, tde-70.png). Text line: "You have the translation controls" (radio.json extract) | Collins moved to the left seat and flew all of it. [AFJ 003:16:28](https://www.apollojournals.org/afj/ap11fj/03tde.html#0031628) | mostly acceptable | State in the task card: "Mike Collins flew this from the left seat." The cabin should also show the CMP in the left seat |
| C32 | Left-seat change | Commander stays in the left couch; CMP is left only when alone and on entry (clothing.ts:33-38) | Collins had the left-hand seat for separation and docking. [AFJ 003:16:28](https://www.apollojournals.org/afj/ap11fj/03tde.html#0031628) | mostly acceptable | Add a 003:05 to 003:30 window with the CMP in seat 0 |
| C33 | Docking contact | 0.031 m/s at about 003:24:5x in my run; landmark 003:24:03.7 (tde-cap4 log; ext-pre.png) | Estimated 0.1 ft/s (0.03 m/s) [Mission Report PDF p.31](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=31); docked 003:24:03 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None. The delay came from my manual stepping |
| C34 | Contact roll error | Both rings meet perfectly aligned (ext-pre.png) | Roll index error was 2.0 degrees, and the probe left a 4-inch mark on the drogue [Mission Report PDF p.31](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=31) | acceptable | None |
| C35 | Latches drawn on Eagle's ring | Twelve latch blocks with rollers stand on the lunar module ring as well as on Columbia's (c1.png; models/docking.mjs:26-41 draws them for lm=true) | The 12 latches were on the command module docking ring only [CSM News Reference PDF p.136](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=136). Eagle had a plain ring that the hooks gripped | unacceptable | Remove the 12 latch blocks from the LM collar; leave a plain flange |
| C36 | Latch position on Columbia | Large boxes on the outside of the collar, plus handles inside (c1.png; docking.mjs:27-36) | "Spaced an equal distance around the inner periphery" [CSM News Reference PDF p.136](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=136) | unacceptable | Move the latches inside the ring; leave the outside smooth |
| C37 | Probe, pitch arms and drogue | Probe with three arms, cone in Eagle, 10-inch travel, 6.5 s retraction (tde-near, tde-cap6.png; docking.ts:15) | 10-inch maximum travel [CSM News Reference PDF p.135](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=135); retract time 6 to 8 s [Mission Report PDF p.131](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=131) | good | None |
| C38 | Docking sight | Round orange-and-white target graphic in the HUD (tde-70.png) | Collins used the COAS, a luminous reticle in the left window, against a target on Eagle [CSM News Reference PDF p.138](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=138) | acceptable | None. It is a HUD aid; Learn describes the real sight (orbits.ts:740) |
| C39 | Twelve latches report | Tape: "Hey, Houston, Apollo 11. All 12 latches are locked" after docking (ext-pre.png) | Said at 003:57:12, 33 minutes after contact, after the tunnel check. [AFJ 003:57:12](https://www.apollojournals.org/afj/ap11fj/03tde.html#0035712). Time jump hides this | acceptable | None |
| C40 | SM thruster propellant used | 608 kg to 586 kg, about 22 kg or 48 lb (tde-0 to tde-cap6.png) | Collins guessed 50 to 60 lb. [AFJ 003:26:10](https://www.apollojournals.org/afj/ap11fj/03tde.html#0032610); 18 lb over plan [Mission Report PDF p.31](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=31) | acceptable | None |
| C41 | High-gain antenna deploys | Four-dish antenna swings out seconds after separation (tde-60.png; vehicles.ts:64-68) | Crew locked the high-gain antenna soon after docking. [AFJ 003:29:35](https://www.apollojournals.org/afj/ap11fj/03tde.html#0032935). Deployment seconds: not verified | acceptable | None |
| C42 | Order of "Go for LM ejection" | Caption "You're Go for LM ejection" appears at 004:17:13 with Eagle already 4.6 m clear (ext-9.png; mission.ts:890) | Go at 004:16:45, then ejection, then Armstrong at 004:17:13 "we are Sep[arat]ed". [AFJ 004:16:45](https://www.apollojournals.org/afj/ap11fj/03tde.html#0041645) | unacceptable | Trigger at 004:16:45, before the springs fire. Use "we are separated" after |
| C43 | Ejection | Stack springs out slowly at 0.32 m/s; readout 1.31 m at 004:17:03 (ext-3.png) | Ejected 004:16:59.1 [Mission Report PDF p.117](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) or 004:17:03.0 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm). The spring speed: not verified | acceptable | None |
| C44 | Altitude and speed at ejection | 25,033 km, 4,893.7 m/s (ext-3.png) | 13,506.5 nmi = 25,014 km; 16,060.8 ft/s = 4,895 m/s [Mission Report PDF p.117](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) | good | None |
| C45 | Evasive burn | 2.9 s SPS firing at 004:40:01.8, HUD counts it down (evasive.png) | Ignition 4:40:01.8, 2.9 s, 19.7 ft/s [Mission Report PDF p.118](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=118) | good | None |
| C46 | S-IVB fate | Third stage is no longer drawn once 260 m away (vehicles.ts:47). No dump, no slingshot, nothing in Learn says where it went (search of src/learn) | LOX dump 005:03:07 and APS burn 005:37:47 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm). It passed 3,379 km above the Moon at 78.7 h and went into solar orbit [AS-506 evaluation](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf) | mostly acceptable | Add the dump and slingshot to the timeline and one paragraph to the S-IVB article |
| C47 | Earth behind Eagle after docking | Cloudy, partly lit Earth below (tde-30, ext-9.png) | Armstrong reported North America, Cuba and Greenland mostly clear. [AFJ 003:53:05](https://www.apollojournals.org/afj/ap11fj/03tde.html#0035305). Game clouds are generic | acceptable | None. Illustrative weather is disclosed |

### Translunar coast

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| C48 | View of Earth shrinking through the window | From 005:06 to 010:43 Earth shrinks in the left side window (auto-06, auto-09.png) | Sizes follow distance: 87,000 km for AS11-36-5333. [AFJ 009:42:14](https://www.apollojournals.org/afj/ap11fj/04nav-housekeep.html#0094214) | good | None |
| C49 | AS11-36-5337 and 5355 weather | Photographs are registered on the globe at 010:00 and 023:03 (auto-10, auto-17.png; journey.ts:65) | AFJ places 5337 at about 91,000 km and 5355 on day 2. Exact exposure times are unknown, and Learn says "estimate" (orbits.ts:103) [ALSJ image library](https://www.apollojournals.org/alsj/a11/images11.html) | acceptable | None |
| C50 | "Earth from Columbia, 17 July 1969" button | Label beside Earth also while still at 012:46, the evening of 16 July in Houston (auto-12.png) | 012:46 GET is 02:18 UTC on 17 July, so the UTC date is right | good | None |
| C51 | Range and speed | 183,907 km and 1,650 m/s at 023:22 (computed); 202,750 km at 026:45 (out-96300.png) | 109,475.3 nmi = 202,748 km at the correction [Mission Report PDF p.117](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117). Audit quotes PAO 183,918 km; not re-read | good | None |
| C52 | First correction skipped | Only one outbound correction, at 026:44:58.6 (missionTime.ts:74) | Houston proposed omitting number 1 at 004:50. [AFJ 004:50:53](https://www.apollojournals.org/afj/ap11fj/03tde.html#0045053). Burn 26:44:58.7, 3.1 s, 20.9 ft/s [Mission Report PDF p.118](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=118) | good | None |
| C53 | "Correction complete" is spoken too early | AI line appears at 026:45:00 while the HUD shows 00:02 of SPS burn left (out-96300.png; mission.ts:692) | Armstrong: "burn completed" at 026:45:38. [AFJ 026:45:38](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html#0264538) | unacceptable | Trigger when the pulse ends, not at ignition. Same fault on the return correction |
| C54 | Correction amount caption | "Course corrected, 6.4 m/s" (auto-25.png) | 20.9 ft/s = 6.37 m/s [Mission Report PDF p.118](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=118) | good | None |
| C55 | "New coordinates are aboard" | AI Houston line before the correction (radio.json fix) | Not Apollo wording. Houston's last call before the burn was "everything's looking good from our standpoint for your burn". [AFJ 026:39:30](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html#0263930) | mostly acceptable | Use "everything's looking good from our standpoint for your burn", or a tape clip |
| C56 | Thermal roll rate and axis | Nose to ecliptic north, 0.298 deg/s (computed from coastAttitude.ts) | 0.3 deg/s, axis to the north ecliptic pole outbound, south on return [Mission Report PDF p.32](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=32) | good | None |
| C57 | Thermal roll start and stop | Starts 010:58:19, stops 024:02:13, resumes 027:35:59; later stops merged (coastAttitude.ts:63-75) | Same three times. [AFJ 010:58:19](https://www.apollojournals.org/afj/ap11fj/04nav-housekeep.html) [AFJ 024:02:13](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html#0240213) [AFJ 027:35:59](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html#0273559). Merging is stated in Learn | good | None |
| C58 | Attitude balls during the roll | Both FDAI balls show the same attitude at 026:45, 041:40 and 073:36 (out-cabin, out-cabin-150000, out-cabin-265000.png); pitch telemetry is not updated in this phase (mission.ts coast branch) | The craft was rolling at 0.3 deg/s about its long axis [Mission Report PDF p.32](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=32), so the roll indication must move | unacceptable | Drive the balls from coastOrientation() during both crossings |
| C59 | Computer display in the coast | Verb 06 Noun 62 all the way, with altitude pinned at +99999 (out-cabin.png; cabin.ts:109-120) | Houston observed the computer "in P00" on the way out. [AFJ 073:13:13](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0731313). Noun 62 is the boost and TLI display | unacceptable | Keep program 00 but blank the verb, noun and registers outside powered flight, or P23/P52 values at the proper hours |
| C60 | Stars hidden while sunlit | Cabin window, Earth portrait and map show black sky (auto-06, auto-17.png) | Matches Armstrong: "we've only been able to see stars occasionally". [AFJ 071:59:20](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0715920) | good | None |
| C61 | Entry into the Moon's shadow: timing | Sun hidden by the Moon from 071:05 to 073:55 (computed); craft goes dark (shadow-262000.png) | Aldrin at 071:34: "We've got the Sun right behind the edge of the Moon now." [AFJ 071:34:00](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0713400) | good | None |
| C62 | Entry into the Moon's shadow: what you see | Looking at the Moon at 071:44 and 073:20 gives black. No corona, no earthshine; only a broken one-pixel limb after heavy brightening (moonlook, moonlook2, ml.png) | Corona out to two lunar diameters, Tycho visible in earthshine, light "so bright you can read a book by it". [AFJ 071:34:16](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0713416) [AFJ 071:52:15](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0715215) [AFJ 071:56:00](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0715600). 44 exposures were tried | unacceptable | Render earthshine on the night side and a solar corona behind the Moon, and stop here in the automatic crossing. It was the sight of the outbound trip |
| C63 | Eclipse article | Uses an Apollo 12 photograph and does not mention Apollo 11's own eclipse (orbits.ts:230-252) | Apollo 11 photographed the corona: AS11-42-6167 to 6200 range. [AFJ 071:34:00](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0713400) | mostly acceptable | Add AS11-42-6179 or 6167 and the crew quotes |
| C64 | Television broadcasts | None shown, none on the event list (missionTime.ts:58-116) | Broadcasts at about 10:32, 30:28, 33:59 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) [AFJ 010:32:24](https://www.apollojournals.org/afj/ap11fj/04nav-housekeep.html#0103224) and day 3 [AFJ 055:24:07](https://www.apollojournals.org/afj/ap11fj/09day3-entering-eagle.html#0552407) | mostly acceptable | Add at least the 034:00 and 055:00 broadcasts to the timeline and Learn |
| C65 | Entering Eagle on day 3 | Not shown; the crew stay in their seats | Tunnel cleared and Eagle inspected at about 055:30 [ALSJ image library](https://www.apollojournals.org/alsj/a11/images11.html) | mostly acceptable | Add a timeline event; the Learn photographs AS11-36-5382 and 5385 already exist |
| C66 | Go for LOI | Tape clip at 075:20 to 075:23 (auto-29.png; mission.ts:903) | Given at 075:30:46. [AFJ 075:30:46](https://www.apollojournals.org/afj/ap11fj/12day4-loi1.html#0753046). Order before loss of signal is right, time is 8 to 11 minutes early | mostly acceptable | Trigger at 075:30:46, not at 30 minutes before the burn |
| C67 | Earth sets behind the Moon | Earth centre crosses near 075:41:25 (journey.ts:24; auto-36.png) | Houston predicted loss of signal at 075:41:23. [AFJ 072:55:47](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0725547) | good | None |
| C68 | Earth size near the Moon | About 1.9 degrees; small blue disc (auto-34.png) | I recomputed 1.90 degrees at 384,400 km. Geometry only | good | None |
| C69 | Time compression | Rate badge shows up to 56,700x (auto-04 to auto-41.png) | Deliberate choice | good | None. Rate and clock are always visible |

### Earth-Moon map and photograph viewer

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| C70 | Map geometry | Rotating Earth-Moon line; curved path to the leading side of the Moon (auto-25, auto-29.png) | Apollo passed ahead of the Moon for a free return. [AFJ 004:46:17](https://www.apollojournals.org/afj/ap11fj/03tde.html) | good | None |
| C71 | Map scale | Planets enlarged, "ship" a large orange ring, no note on the map (auto-25.png) | Learn says so (orbits.ts:776), the map itself does not | mostly acceptable | Add a small "Not to scale" label |
| C72 | Planet phases on the map | Both bodies partly lit from the same side (auto-27.png) | Sun direction comes from JPL tables by the code. Not independently checked | acceptable | None |
| C73 | Viewer default picture | ?view=marble opens on Apollo 17, 1972 (marble-11.png) | Clearly dated and labelled | mostly acceptable | Open on Apollo 11; this is an Apollo 11 game |
| C74 | Apollo 17 picture identity | AS17-148-22727, 7 December 1972, NASA scan selectable (marble-11s.png) | Correct title and number. Number not independently re-read | acceptable | None |
| C75 | Turning the globe past the photograph | Drag reveals a modern map and true night side (marble-17r.png) | Learn discloses the fill (orbits.ts:111) | acceptable | None. A one-word "Reconstructed" tag would help |
| C76 | Earth angular sizes in Learn | 3.88 and 20.54 degrees (orbits.ts:107) | Recomputed from the stated distances: 3.88 and 20.54 | good | None |

### Trans-Earth injection and coast home

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| C77 | TEI time and length | Ignition 135:23:42.3, 151.4 s, 999 m/s (tei-burn.png; in-0.png) | 135:23:42.3, 151.4 s, 3,279 ft/s [Mission Report PDF p.119](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=119) | good | None |
| C78 | "That was a beautiful burn" | Tape of Collins to "Charlie" is queued at ignition (mission.ts:47, depart:tei). Read in code; my stepped capture still showed the previous caption | Said at 135:36:28, after the burn and after Earth came back. [AFJ 135:36:28](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html#1353628). At ignition they were behind the Moon with no radio | unacceptable | Play it at 135:36:28. At ignition use the onboard line "Burn! A good one." ([AFJ 135:23:44](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html#1352344)) |
| C79 | Settling burn before TEI | No ullage firing found in code (search for "ullage") | Crew called ullage at 135:23:25 and 135:23:28. [AFJ 135:23:25](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html#1352325) | mostly acceptable | Fire the aft-thrusting jets from about 17 s before ignition |
| C80 | SPS plume | Wide milky cone (tei-burn.png) | Learn says brightness is enhanced (orbits.ts:554). Real appearance: not verified | acceptable | None |
| C81 | Docking ring and probe gone on return | Columbia has a bare blunt nose (tei-burn, in-491700.png) | The ring stayed with the discarded ascent stage [CSM News Reference PDF p.135](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=135) | good | None |
| C82 | Farewell view of the Moon | Mare Crisium just left of centre at 136:36, disc about 25 degrees (home-04.png) | AS11-38-5662 at about 136:36:30: north left, Crisium left of centre. [AFJ 136:36:30](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html) | good | None |
| C83 | Return correction | Four jets at 150:29:57, 1.5 m/s (in-541800.png, home-15.png) | 4.8 ft/s = 1.46 m/s with the service module jets [Mission Report PDF p.119](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=119) | good | None |
| C84 | "Correction complete" on the return | Spoken with 7 s of jet firing left (in-541800.png) | Armstrong asked about residuals at 150:31:16. [AFJ 150:31:16](https://www.apollojournals.org/afj/ap11fj/22day7-leave-lsi.html#1503116) | unacceptable | Trigger at the end of the firing |
| C85 | SPS propellant left | 2,302 kg (in-0.png) | Not verified against the report | acceptable | None |
| C86 | Darkness of exterior views | From 150 h to 195 h the craft is almost black (in-600000, in-690000, in-700900.png); same at 026:45 and 072 h | Columbia was in full sunlight and rolling broadside to it. [AFJ 008:13:55](https://www.apollojournals.org/afj/ap11fj/04nav-housekeep.html#0081355) (note above) | mostly acceptable | Place the camera on the sunlit side during both coasts |
| C87 | Life on the way home | No television, food demonstration or rest (missionTime.ts) | Two broadcasts, food and water shown at about 155:36. [AFJ 155:43:24](https://www.apollojournals.org/afj/ap11fj/23day7-tv-food-prep.html#1554324) | mostly acceptable | Add a timeline event with a Learn note |

### Cabin, clothing, sound and radio style

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| C88 | Suits come off | All three change at 005:14 to 005:28 (clothing.ts:13-16) | Flight surgeon: Aldrin at about 7 h, Armstrong and Collins about an hour later. [AFJ 009:18:34](https://www.apollojournals.org/afj/ap11fj/04nav-housekeep.html#0091834) (PAO just before) | mostly acceptable | Change to about 007:00 for the LMP and 008:00 for the others |
| C89 | Coveralls | White two-piece cloth, comm headset (cabin-0.png) | Two-piece Beta cloth garment and lightweight headset when unsuited [CSM News Reference PDF p.79](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=79) | good | None |
| C90 | Crew strapped in for days | All three sit belted, hands raised, in every coast frame (cabin-0, cabin-2.png; cabin.ts:136) | Armstrong floated with feet on the forward hatch; Collins hid under the left couch and slept beneath it. [AFJ 031:22:25](https://www.apollojournals.org/afj/ap11fj/06day2-tv.html#0312225) [AFJ 031:23:00](https://www.apollojournals.org/afj/ap11fj/06day2-tv.html#0312300) | unacceptable | Unbelt them in coasts; float at least one, with the others at the window or lower bay |
| C91 | Your own body | Looking down shows an empty neck hole in the player's garment (cabin-1.png) | Rendering fault, not history | unacceptable | Hide or cap the collar in first person |
| C92 | Left window and Earth | Earth visible through the side pane with inner red seal and rendezvous window beside it (cabin-3.png) | Crew described Earth in the left-hand window. [AFJ 003:53:05](https://www.apollojournals.org/afj/ap11fj/03tde.html#0035305). Seal colour: not verified | acceptable | None |
| C93 | Columbia's finish | Grey brushed planks, dull in most light (z-csm.png) | AS11-37-5443, shown in the game's own Learn page, shows a mirror-bright skin that reflects the sky and Moon [ALSJ image library](https://www.apollojournals.org/alsj/a11/images11.html) | mostly acceptable | Raise reflectivity and add environment reflection |
| C94 | Real and invented radio | "TAPE" and "AI" labels on every caption (ext-9, out-96300.png) | Honest labelling. Synthetic voices copy the crew's recorded voices (scripts/inputs/guidance/takes.json) | good | None for realism. Voice rights are a separate matter noted in docs/audit/voices.md |
| C95 | Call sign with scripted voices | With authentic voices off: "Columbia, you're go for Earth orbit", "Columbia, you are cleared for translunar injection" (radio.json park, tli, moon) | Call sign was "Apollo 11" whenever the ships were together, and again after TEI. [AFJ 002:26:38](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html#0022638) [AFJ 136:52:26](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html#1365226) | unacceptable | Change every joined-flight line to "Apollo 11, Houston" |
| C96 | AI flight chatter style | "Closing on Eagle. Keep the crosshairs centered." (tde-chase.png) | Invented; nobody coached Collins that way. Labelled AI | acceptable | None, as a labelled game hint |
| C97 | Engine sound outside | Rumble follows thrust in every view (src/audio.ts:316-318). Not listened to | Sound does not travel in vacuum; crew felt vibration | mostly acceptable | Mute or muffle engine sound in exterior vacuum views, or disclose it |

### Learn articles and timeline

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| C98 | Orbit numbers in Learn | 152.4 deg, 1,568 km, 9.26 m/s2, 118.75 min, 2.27 km/s, 887 m/s, 235 km (orbits.ts; entry.ts:70) | Recomputed with the stated inputs; all agree | good | None |
| C99 | Thermal roll article | Rate, purpose, poles, fitted phase (orbits.ts:661-679) | Agrees with [Mission Report PDF p.32](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=32) | good | None |
| C100 | Docking articles | Twelve latches line the ring; probe on Columbia, cone in Eagle (orbits.ts:590-624) | Agrees with [CSM News Reference PDF p.136](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=136). The text is right; the 3D model is wrong (see above) | good | None |
| C101 | Parking orbit article | "fuel tanks still partly full", one circuit 88 minutes (orbits.ts:312) | Consistent with [AS-506 evaluation](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf) as quoted; see venting row | good | None |
| C102 | Photo captions 5363, 5382, 5385, 5403 | Target on Eagle; stowed probe and drogue; commander in the tunnel with TV; Eagle and Earth (orbits.ts:46-48, 355) | All four match [ALSJ image library](https://www.apollojournals.org/alsj/a11/images11.html) | good | None |
| C103 | Timeline event times | TLI, separation, docking, extraction, both corrections, TEI (missionTime.ts:68-112) | All match [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) to the second | good | None |
| C104 | Missing timeline events | No evasive burn, S-IVB slingshot, shadow entry, television or thermal roll | 004:40:01.72, 005:03:07, 005:37:47 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm); shadow [AFJ 071:34:00](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html#0713400) | mostly acceptable | Add these; they are the main events of the two coasts |

### Not checked

- No audio was listened to: tape cuts, Quindar tones, AI voices and engine sound were judged from code and captions only.
- Screenshots were made by stepping the simulation. The two captions for separation (C27) and TEI (see "beautiful burn") were read in code, not seen.
- Medium and hard difficulty, phone layout, mission clock panel, radio log, camera drag and the "fast" crossing were not opened.
- The separation, docking and TEI phases were viewed mainly from the Tracking view; the onboard docking view was seen once at 27 m.
- Flight evaluation tables for insertion state, propellant masses and J-2 performance were not re-read.
- Crew technical debrief was not read; seat positions, helmet use during docking and sleep arrangements rest on the Flight Journal.
- Console panel layout, hatch, window hardware, SM thruster housings, S-IVB lettering and Eagle's own markings belong to other segments and were not rated.
- Sahara colour, airglow height, SPS and J-2 plume appearance, antenna deployment timing and ejection spring speed have no source here.
- Learn articles were read in full in source; only the opening screens of seven were viewed. Their external links were not all opened.

## Lunar orbit, landing, ascent and rendezvous

### Lunar orbit insertion and lunar orbit

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M01 | LOI ignition, length, cutoff | Ignition 075:49:50, cutoff 357.53 s later, "Braking behind the Moon" (s1.jpg; guidance.ts captureEngine) | Ignition 075:49:50.37, cutoff 075:55:47.90, behind the Moon ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | good | None |
| M02 | First orbit numbers | HUD 111.8 km, 1,670 m/s just after cutoff (s1.jpg) | 5,479 ft/s and 60.1 nmi at cutoff ([Mission Report table 7-II](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117)) | good | None |
| M03 | Go for LOI call | McCandless tape, cued 30 to 9 min before LOI (mission.ts:903) | 075:30:46, 19 min before ignition ([Flight Journal](https://apollojournals.org/afj/ap11fj/12day4-loi1.html)) | good | None |
| M04 | LOI and circularisation speech | AI CMP and LMP: "Service engine is on", "We've got a bound orbit. Look at those craters." (s1, s2.jpg) | Invented. The onboard tape has real crew talk about craters at 076:10 ([Flight Journal](https://apollojournals.org/afj/ap11fj/12day4-loi1.html)) | mostly acceptable | Use onboard recordings if audio exists, or show captions as guide text, not as crew words |
| M05 | First Earthrise and signal return | 076:15:33 (pace.ts firstEarthrise=274533); HUD changes to "In contact" (s2.jpg) | Predicted acquisition 076:15:29 ([Flight Journal](https://apollojournals.org/afj/ap11fj/12day4-loi1.html)) | good | None |
| M06 | Earth seen from lunar orbit | Half-lit blue and white disc, lit side up, flat terminator below (s2, u4.jpg) | Same phase and orientation in AS11-44-6642 ([photo](https://www.apollojournals.org/alsj/a11/AS11-44-6642HR.jpg)) | good | None |
| M07 | Circularisation (LOI-2) | Ignition 080:11:36.8, 16.88 s; pitch 152.3° (s3.jpg) | 080:11:36.75 to 080:11:53.63 ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | good | None |
| M08 | Orbit between burns | R2 gravity model; 65.84 x 54.64 nmi after LOI-2 (lunar-orbits.md; not re-run) | 66.1 x 54.5 nmi ([Mission Report table 7-IX](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=121)) | good | None |
| M09 | Lunar surface from 60 nmi | Relief and albedo maps; long shadows near the terminator, flat and bright at high Sun (s1 to s4.jpg) | Matches the look of AS11-44-6642 ([photo](https://www.apollojournals.org/alsj/a11/AS11-44-6642HR.jpg)) | acceptable | None |
| M10 | Surface close up at 15 km | Chase view looks soft and smeared (s6.jpg, 102:32:32) | The crew timed sharp landmarks from this height ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Raise terrain detail, or limit the straight-down chase view between 10 and 20 km |
| M11 | Surface colour | Neutral grey at all Sun angles (s2, s4.jpg) | The crew reported light tan down-Sun and different tints by window ([debrief 10.10](https://apollojournals.org/alsj/a11/a11tcdb.html)) | acceptable | None |
| M12 | Stars | Bright procedural stars beside the sunlit Moon and spacecraft (s3.jpg). Learn says they are procedural (orbits.ts:277) | No stars show in AS11-44-6642 or 6574 ([photo](https://www.apollojournals.org/alsj/a11/AS11-44-6574HR.jpg)) | mostly acceptable | Fade stars when sunlit hardware or the sunlit Moon fills the frame |
| M13 | Exterior SPS plume | Large violet-white plume (s1.jpg). Learn discloses that brightness is enhanced (orbits.ts burn) | How visible the SPS plume was in vacuum: not verified | acceptable | None |
| M14 | Engine sound outside the ship | Rumble plays in exterior views in vacuum; only landed, EVA and ascent-wait phases are muted (audio.ts:307-319; read, not heard) | No air path. Aldrin could not hear or feel DOI ignition ([debrief](https://apollojournals.org/alsj/a11/a11tcdb.html)) | mostly acceptable | Mute engine sound in exterior vacuum views. Keep a low cabin vibration inside |

### Crew transfer, undocking, inspection, DOI

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M15 | Landing gear deployment time | Button "Deploy gear and undock"; legs extend about 3 s before undocking (hud.ts:133; gear.ts gearTime) | Fired at 098:14:35, two hours before undocking ([Flight Journal](https://apollojournals.org/afj/ap11fj/16day5-landing-prep.html)) | mostly acceptable | Make gear deployment its own step near 098:14, then jump to undocking |
| M16 | Gear call | AI LMP: "Four legs down and locked. Descent engine armed." (radio.json:126) | Armstrong: "The landing gear is out and gray." ([Flight Journal](https://apollojournals.org/afj/ap11fj/16day5-landing-prep.html)). Engine arm came just before PDI ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Drop "Descent engine armed". Use the real words |
| M17 | Undocking time | Release at 100:12:00 (s3.jpg) | 100:12:00.0 ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | good | None |
| M18 | Undocking radio | Armstrong tape "Roger. Eagle's undocked." plays 3 s after release (mission.ts:861). "The Eagle has wings" is missing | Said at 100:18:01 after Earth contact; "The Eagle has wings" followed at 100:18:04 ([Flight Journal](https://apollojournals.org/afj/ap11fj/17day5-undock-doi.html)) | mostly acceptable | Cue the tape at 100:18 and add "The Eagle has wings" |
| M19 | Who backs away | Eagle fires jets to drift to 12.2 m (rcs.ts undock block; s4.jpg) | Eagle nulled its rate; Columbia drifted out to 40 ft and stopped ([Mission Report 4.9](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf); [100:12:59](https://apollojournals.org/afj/ap11fj/17day5-undock-doi.html)) | mostly acceptable | Let Columbia carry the drift rate and fire its jets to stop. Keep 40 ft |
| M20 | Inspection turn | One 360° turn about the thrust axis, 100:13:48 to 100:15:33 (docking.ts inspection; s4.jpg) | Yaw from 100:13:13 and also a pitch manoeuvre. Photos show Eagle pitched side-on to Columbia ([Flight Journal](https://apollojournals.org/afj/ap11fj/17day5-undock-doi.html); [AS11-44-6574](https://www.apollojournals.org/alsj/a11/AS11-44-6574HR.jpg)) | mostly acceptable | Add the pitch-over before the main turn so Columbia sees the legs |
| M21 | Columbia separation burn | 100:39:52.9, 2.5 ft/s toward the Moon (vehicles.ts:65). No jets drawn on Columbia (rcs.ts; code read) | 100:39:52.9, 2.5 ft/s radially down ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm); [Mission Report 4.9](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | acceptable | None |
| M22 | DOI burn | 101:36:14, 30 s, 13% then 40% at 14.2 s, on the night side (s5.jpg) | 101:36:14 to 101:36:44; 40% after 15 s ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm); [Mission Report 4.10.1](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |
| M23 | DOI radio | Aldrin tape "Roger. Go for DOI." plays during the burn (s5.jpg) | Said at 101:18:00 with Earth in contact ([Flight Journal](https://apollojournals.org/afj/ap11fj/17day5-undock-doi.html)) | mostly acceptable | Play it about 18 min earlier. Keep the burn quiet |
| M24 | Coast to PDI | Feet first, windows down, 15 km at 102:32:30 (s6.jpg) | Face-down for landmark timing; 50,000 ft at 102:32:55 ([Mission Report 5.3 and table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |

### Powered descent: P63

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M25 | PDI time, height, speed | 102:33:05.1, 15,050 m, 1,695.6 m/s (t1.jpg) | 102:33:05; 49,376 ft; 5,564.9 ft/s ([Mission Report tables 5-III, 7-II](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=63)) | good | None |
| M26 | Go for powered descent call | Duke tape plays at PDI (t1.jpg) | Sent at 102:28:08 and relayed by Collins ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | acceptable | None |
| M27 | Throttle schedule | 13% for 26 s, 100%, then cut at +386 s (t1, t2.jpg) | 10% for 26 s; throttle recovery at 386 s ([Mission Report 5.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |
| M28 | Ignition and throttle-up speech | AI LMP: "Descent engine is running. Good pressure.", "Full power. Our speed is dropping." (t1.jpg) | Aldrin: "24, 25, 26, Throttle up. Looks good!" ([102:33:25](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Use the onboard recording or its words |
| M29 | Direction of the face-up yaw | Eagle's windows swing through north (eagle.ts:39-44; computed from the render matrices; t1, t2.jpg). With the head east and face down, that is a turn to the crew's left | Yawed right, clockwise ([Surface Journal notes at 102:37:03 and 102:38:20](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | unacceptable | Reverse the sweep in descentYaw so the windows pass through south. Keep the final heading. Reverse the jet pattern too |
| M30 | Timing and rate of the yaw | Smooth 4°/s, 102:36:39 to 102:37:28 | Began about 102:36:46, hesitated at 1 to 3°/s on the wrong rate scale, then sped up; complete 102:37:59 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html); [Mission Report table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | mostly acceptable | Use a slow uneven first part, then the faster part, ending 102:37:59 |
| M31 | Landing radar | ALT/VEL lights out at +286 s; Aldrin tape "good lock-on" (lmCabin.ts:56; mission.ts:955) | Data good 102:37:51; call at 102:38:04 ([Mission Report table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf); [Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | good | None |
| M32 | First 1202 alarm and Houston reply | Tape exchange from +317 s; "We're Go on that alarm" from +339 s (t2.jpg) | Alarm 102:38:22; call 102:38:26; reply 102:38:53 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | good | None |
| M33 | The other four alarms | MASTER and PROG lamps light at all five times (lmCabin.ts:55). Radio and HUD mention only the first | 1202 at 102:39:02, 1201 at 102:42:18, 1202 at 102:42:43 and 102:42:58 ([Mission Report table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | mostly acceptable | Add the 1201 call and "We're Go. Same type. We're Go." and show the code on the DSKY |
| M34 | Throttle-down call | "Wow! Throttle down." at +386 s (t3.jpg) | 102:39:34 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | good | None |
| M35 | Exterior descent plume | Long violet-white plume (t1 to t3.jpg). Learn says it is a visibility aid (spacecraft.ts:169) | How visible the plume was: not verified | acceptable | None |

### Approach: P64 and the landing point designator

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M36 | High gate | P64 at 102:41:32, 7,129 ft, 125 ft/s down (landing.md; phase change seen between t2 and t3.jpg) | 7,129 ft and 125 ft/s at 102:41:32 ([Mission Report 5.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |
| M37 | "Go for landing" call | Duke tape plays at the start of P64, 102:41:32 (t3.jpg). No "P64" call | 102:42:08; Armstrong said "P64" at 102:41:35 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Delay the tape 36 s. Put Armstrong's "P64" at the phase change |
| M38 | View of the site through the window | Structure outside the glass hides everything below about 38° on the scale (v2.jpg cab0, cabD). The window is black at P64 start; the aim point (HUD LPD 62° falling to 42°) is still behind the structure at 450 ft (t3, t4.jpg). The HUD tells the player to check it there (hud.ts:139) | P64 was designed to show the site through the window; lower window limit about 65° on the scale ([TN D-6846 figs 4, 9, 31](https://ntrs.nasa.gov/api/citations/19720018205/downloads/19720018205.pdf#page=36)) | unacceptable | Move or cut back the outside structure and lower sill so the scale is clear to about 65°. Test that the aim point is visible through all of P64 |
| M39 | LPD angles | HUD 62.0° at 6 s, 55.6° near 2,170 ft, 48.5° near 960 ft, 41.7° near 450 ft (t3, t4.jpg) | Aldrin read 47° near 2,000 ft, 35° at 750 ft, 33° at 700 ft ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Refit P64 pitch to Mission Report fig. 5-5: a fast pitch-up at high gate, then about 20° by 102:43:00 |
| M40 | Redesignation control | Buttons "Trim −" and "Trim +" move the aim point smoothly (pilot.ts P64 block; t3.jpg) | Hand-controller clicks moved the target 0.5° in range or 2° sideways ([TN D-6846](https://ntrs.nasa.gov/api/citations/19720018205/downloads/19720018205.pdf#page=14)) | mostly acceptable | Relabel as "Move landing point" and use the real steps |
| M41 | Where automatic guidance was aiming | P64 aims straight at the final landing spot (guidance.ts brakingProgram; landing.md: sideways miss near zero) | Automatic guidance was heading into the field of rocks by West Crater. Armstrong flew about 1,100 ft farther ([Mission Report 5.3 and 4.10.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | unacceptable | Aim P64 short at the West Crater boulder field, so someone must extend the range |

### Final descent: P66, hazards, fuel, dust

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M42 | P66 start | 102:43:22 at 426 ft, with a hold for "Take command" (t4.jpg) | P66 at 102:43:22 ([Mission Report table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |
| M43 | Boulder field and manual takeover | No caption, prompt or chapter text names West Crater, the boulders or why the commander took over. The prompt says "P66 will guide Eagle unless you intervene" (t4.jpg; hud.ts, task.ts) | The central event of the landing: "Pretty rocky area", then attitude hold and range extension ([Surface Journal 102:43:10](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html); [Mission Report 4.10.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | unacceptable | Tell the player at takeover. Show the boulder field and make the assisted run fly over it |
| M44 | Forward speed in P66 | Easy run: 13.5 m/s at 426 ft, 5.4 m/s at 324 ft, 0.2 m/s at 195 ft, zero after (t4, t5.jpg). The last 60 m is a vertical drop | 58 ft/s at 400 ft, 47 at 300 ft, 19 at 250 ft, 9 at 160 and 100 ft ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | unacceptable | Refit the assisted P66 path to these callouts, including the 5° then 16° pitch |
| M45 | Height against time | 195 ft at 102:44:17, 96 ft at 102:44:53, 18 ft at 102:45:29 (t4, t5.jpg) | 200 ft at 102:44:24, 75 ft at 102:44:54, 20 ft at 102:45:25 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | good | None |
| M46 | Callouts against the HUD | Tape "100 feet, three and a half down, 9 forward" while the HUD shows 0.75 m/s down and zero drift (t4.jpg) | True in the real flight at 102:44:45 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Fixing the P66 path fixes this. Until then do not play numbers that contradict the HUD |
| M47 | "Rate of descent is high" | AI LMP says this in the normal Easy run just after takeover (t4, t5.jpg; pilot.ts:134) | No such call. Aldrin read "down at 9" ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Do not trigger it until the rate stays high for several seconds under player control |
| M48 | Fuel calls | 60 s at 102:45:05, 30 s at 102:45:35 in the reference run (landing.md); both heard as Duke tapes | 102:45:02 and 102:45:31 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | good | None |
| M49 | Low-level quantity light | No such light on the panel (lm-layout.json:37-42) and no call | Light at 102:44:28, "Quantity light" called at 102:44:45. It starts the 60/30 countdown ([Mission Report table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf); [Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Add DES QTY to the panel and Aldrin's "Five percent. Quantity light." |
| M50 | Propellant readout | "Descent propellant" 198 kg after landing (t7.jpg). It counts only usable fuel (eagle.ts:12); the label does not say so | 770 lb (349 kg) remained in all ([Mission Report 9.13.1](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=189)) | mostly acceptable | Label it "usable" and explain it in the Learn article |
| M51 | Dust | Radial streaks appear by about 20 m, hide the ground low down, rocks show through (t5, t6.jpg) | Seen below 100 ft; a thin moving sheet, rocks visible through it ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html); [debrief](https://apollojournals.org/alsj/a11/a11tcdb.html)) | good | None |
| M52 | Dust text | Learn says dust was called at forty feet (surface.ts ejecta). The non-tape script says "A hundred feet. I'm getting a little dust." (radio.json hundred) | Aldrin called dust at 40 ft; Armstrong first saw it just under 100 ft ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | acceptable | None |
| M53 | Eagle's shadow | Ahead of Eagle in the commander's window below about 6 m, pointing west (t5.jpg) | Aldrin saw it from about 260 ft ([Surface Journal 102:44:04](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | acceptable | None |
| M54 | "Ten feet. Easy does it." | AI LMP (t5, t6.jpg) | Not said. Real: "20 feet, down a half", "Drifting forward just a little bit; that's good" ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | mostly acceptable | Replace with the real tape calls from 40 ft down |

### Contact, shutdown, landed state

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M55 | Contact light and cutoff | Three probes, none on the ladder leg. Light at 102:45:37; engine runs to pad contact 2.7 s later (t6.jpg; landing.md) | Contact light 102:45:40. Armstrong did not see it and cut off with the pads very close ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | good | None |
| M56 | Touchdown time and sink rate | 102:45:39.82, 0.517 m/s (run d.mjs stats) | 102:45:39.9, 1.7 ft/s (0.52 m/s) ([Mission Report 5.4](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |
| M57 | Sideways motion at touchdown | 0.00 m/s (run stats) | 2.1 ft/s to the crew's left; right and forward pads touched first ([Mission Report 5.4](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | mostly acceptable | End the assisted run with the recorded left drift |
| M58 | Words after landing | "Contact light.", "Houston, Tranquility Base here…", Duke's reply (t5, t7.jpg) | Same words in the same order; "Shutdown", "Engine Stop" and "We copy you down, Eagle" came between ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html)) | acceptable | None |
| M59 | Landing place | 0.674° N, 23.473° E on a camera-derived height map (surface.md; HUD 0.7° N 23.5° E) | LROC Apollo 11 terrain model ([LROC](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO11)) | good | None |
| M60 | Tilt of the landed Eagle | Slope readout 4.8° (t7.jpg) | 4.5° backward ([Mission Report 11.1.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)); pitch +4.4°, roll +0.5° ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.postland.html)) | good | None |
| M61 | Heading of the landed Eagle | Exactly west (eagle.ts:39). The shadow falls across the commander's window (t7.jpg) | Yawed 13.3° left, which hid the shadow from Armstrong's window ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.postland.html)) | unacceptable | End the descent 13.3° left of west. Re-check the ladder, MESA and surface layout that depend on it |

### Eagle: exterior

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M62 | Overall shape | Two stages, side tanks, four legs, ladder, plume deflectors, dish, radar, hatch (v1.jpg) | Matches AS11-44-6574, 6581, 6584 ([photo](https://www.apollojournals.org/alsj/a11/AS11-44-6581HR.jpg)) | acceptable | None |
| M63 | Landing-gear folding and probes | Legs unfold on a linked truss; three long probes (s3, s4.jpg) | Four legs, three probes ([AS11-44-6574](https://www.apollojournals.org/alsj/a11/AS11-44-6574HR.jpg)) | good | None |
| M64 | "UNITED STATES" panel | Missing. The black panel right of the ladder is blank (v1.jpg) | White panel with black "UNITED STATES" on that black bay ([AS11-44-6574](https://www.apollojournals.org/alsj/a11/AS11-44-6574HR.jpg)) | unacceptable | Add the panel at the photographed place and size. Use the chosen country name with custom flags |
| M65 | Flag on the descent stage | Very large framed flag at mid-height on the MESA bay (v1.jpg) | Small flag high on the crinkled foil ([AS11-44-6574](https://www.apollojournals.org/alsj/a11/AS11-44-6574HR.jpg)) | mostly acceptable | Shrink it and move it up to match the photo. Remove the black frame |
| M66 | Descent-stage colours | Side and rear bays are mostly orange foil (v1, u1.jpg) | Large black panels on the side bays; orange foil mainly behind the legs ([AS11-44-6581](https://www.apollojournals.org/alsj/a11/AS11-44-6581HR.jpg)) | mostly acceptable | Make the side bays black, bay by bay, from 6574, 6581 and 6584 |
| M67 | Ascent-stage finish | Grey and black panels, pale rear face, smooth (v1, u3.jpg) | Tan-grey and black panels with tape seams ([AS11-44-6584](https://www.apollojournals.org/alsj/a11/AS11-44-6584HR.jpg)) | mostly acceptable | Warm the bare metal tint and add foil wrinkles and tape lines |
| M68 | Docking ring on Eagle | Twelve latch housings on Eagle's own ring (docking.mjs:22; u5.jpg) | The twelve latches were on Columbia's docking ring ([CSM News Reference](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=138)) | mostly acceptable | Remove latches from Eagle's ring. Leave a plain flange |
| M69 | National flag choice | The player may pick any flag; it appears on Eagle (home screen, v1.jpg) | The United States flag flew ([AS11-44-6574](https://www.apollojournals.org/alsj/a11/AS11-44-6574HR.jpg)) | acceptable | None |

### Eagle: cabin, controls, windows

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M70 | Standing crew and stations | Commander left, pilot right, standing, no seats, hands on controllers (v2.jpg) | Same ([LM handbook](https://web.mit.edu/digitalapollo/Documents/Chapter8/lemhandbook.pdf#page=23)) | good | None |
| M71 | Helmets and gloves | Worn by both crew from DOI to docking (lmCabin.ts; v2.jpg) | Worn for the landing; taken off after undocking ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.postland.html); [debrief](https://apollojournals.org/alsj/a11/a11tcdb.html)) | acceptable | None |
| M72 | Window shape and scale | Triangular window with a 0 to 60 scale and cross marks at 0 and 48 (v2.jpg) | Same layout ([TN D-6846 fig. 4](https://ntrs.nasa.gov/api/citations/19720018205/downloads/19720018205.pdf#page=14)) | good | None |
| M73 | Panel | Attitude balls, crossed needles, tape meters, DSKY, abort buttons; condensed, which Learn says (v2.jpg; controls.ts lm-console) | Real families of instruments, simplified ([LM guidance and control, Grumman](https://apollojournals.org/alsj/LM08_Guidance-Navigation-Control_ppGN1-48.pdf#page=13)) | acceptable | None |
| M74 | DSKY programs | 63, 64, 66, 67, 68 and 12, with nouns 63, 64 and 60 (lmCabin.ts:33-34; v2.jpg) | P63, P64, P66 match the flight ([Mission Report table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)). Contents of noun 63: not verified | acceptable | None |
| M75 | P66 controls | Lift and Sink set a descent rate; Direct throttle is separate (hud.ts, pilot.ts) | Rate-of-descent mode used from about 400 ft ([Mission Report 5.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |
| M76 | Cabin view while docking | The Cockpit button disappears. "Onboard" shows a bare view with no cabin or overhead window (u5.jpg) | Armstrong watched through the overhead window ([debrief](https://apollojournals.org/alsj/a11/a11tcdb.html)) | mostly acceptable | Add the overhead window frame and sight |

### Lunar ascent

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M77 | Liftoff time and insertion | 124:22:00.8; 434.88 s; 47.9 x 9.4 nmi (u1, u3.jpg; landing.md) | 124:22:00.79; 48.0 x 9.4 nmi ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm); [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117)) | good | None |
| M78 | Vertical rise and pitch-over | Vertical for 10 s, then 53° in 13 s, windows down (u1, u2.jpg) | About 10 s vertical, then roughly 50° ([Mission Report 5.6](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=57)); "Pitchover" at 124:22:13 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.launch.html)) | good | None |
| M79 | Flag at liftoff | Stays upright at 2.5 s (w1.jpg). No code moves it | Aldrin saw it fall over ([Apollo Expeditions to the Moon](https://www.nasa.gov/wp-content/uploads/static/history/SP-350/ch-11-6.html)) | unacceptable | Knock the flag over as the ascent engine lights |
| M80 | Debris at staging | None (u1, w1.jpg). Learn mentions it (spacecraft.ts ascent-engine) | "Look at that stuff go all over the place" ([Surface Journal 124:22:02](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.launch.html)) | mostly acceptable | Throw insulation scraps outward for the first seconds |
| M81 | Liftoff clearance radio | The "cleared for liftoff" line exists but nothing calls it (radio.json rise; searched src) | "You're cleared for takeoff" at 124:04:51 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.launch.html)) | mostly acceptable | Add the real exchange and Aldrin's count "9, 8, 7, 6, 5, Abort Stage…" |
| M82 | "26, 36 feet per second up" | Tape plays at liftoff; HUD shows 4.7 m/s (u1.jpg) | Said at 124:22:09 ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.launch.html)) | mostly acceptable | Delay the tape by 8 s |
| M83 | Fixed ascent engine, jet steering | Engine fixed; jets pitch the stage (u2.jpg; rcs.ts) | Same; the crew felt "slow wallowing" ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.launch.html); [Mission Report 5.6](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |

### Rendezvous

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M84 | "I have you on radar" | AI CMP: "Eagle, I have you on radar. Let's get you aboard." (u3.jpg; radio.json:246) | Columbia had no rendezvous radar. Collins used the sextant and VHF ranging; the radar was on Eagle ([Mission Report 5.7, 4.11](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | unacceptable | Change to VHF ranging or sextant, for example "I have VHF ranging on you" |
| M85 | CSI, CDH, TPI times | 125:19:35, 126:17:49.6, 127:03:51.8 (u3.jpg; transfer.ts GET) | Same ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | good | None |
| M86 | Burn sizes and thrusters | CSI uses rear-firing pair; CDH uses upward exhaust; 2 jets each (u3.jpg; rendezvous.ts) | +Z thrusters for CSI, minus-X for CDH; 51.5 and 19.9 ft/s ([Mission Report 4.15, 5.7](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |
| M87 | Braking and station-keeping | Braking from 127:43:45; holds at about 23 m by 127:52 (u4.jpg) | "We're braking" 127:44:15; station-keeping 127:52:05 at 50 to 100 ft ([Flight Journal](https://apollojournals.org/afj/ap11fj/19day6-rendezvs-dock.html); [debrief](https://apollojournals.org/alsj/a11/a11tcdb.html)) | good | None |
| M88 | Rendezvous Earthrise picture | Earth crosses the limb at 127:51:34; Eagle below against Mare Smythii (u4.jpg). The camera is external, not at Columbia's window (earthrise.md) | "I got the Earth coming up already. It's fantastic!" 127:51:36 ([Flight Journal](https://apollojournals.org/afj/ap11fj/19day6-rendezvs-dock.html); [AS11-44-6642](https://www.apollojournals.org/alsj/a11/AS11-44-6642HR.jpg)) | acceptable | None |
| M89 | Turn to docking attitude | A simple 180° turn over 100 s (rcs.ts rendezvousOrientation) | Roll, then pitch-over to avoid the Sun, ending in gimbal lock and backup guidance ([debrief](https://apollojournals.org/alsj/a11/a11tcdb.html); [Mission Report 5.7](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | mostly acceptable | Add the roll and pitch-over, and a short note or light for the gimbal lock |

### Docking, crew transfer, jettison

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M90 | Which ship flew the docking | The player flies Eagle in; Eagle's jets fire and its fuel drops (docking.ts:83; u4, u5.jpg). CMP says "Bring it in slowly." Flight manual agrees | Collins flew Columbia in. Armstrong: "I'm not going to do a thing, Mike. I'm just letting her hold in Attitude Hold." ([Flight Journal 127:57:34](https://apollojournals.org/afj/ap11fj/19day6-rendezvs-dock.html); [debrief](https://apollojournals.org/alsj/a11/a11tcdb.html)) | unacceptable | Make Columbia the active ship: its jets, its fuel gauge, the player as CMP, Eagle in attitude hold. Rewrite the CMP line and manual |
| M91 | Docking time and contact speed | Contact 128:03:06 at 0.031 m/s on assist (u5.jpg) | 128:03:00 ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)); Collins guessed slightly over 0.1 ft/s ([debrief](https://apollojournals.org/alsj/a11/a11tcdb.html)) | good | None |
| M92 | The 15° swing after capture | Yaw to 15° starts at the instant of capture, before retraction begins at 0.62 s, and peaks at 0.82 s (rcs.ts:151; docking.ts; u5.jpg) | About 3 s of calm, then Collins fired the retract bottle and the swing began ([debrief](https://apollojournals.org/alsj/a11/a11tcdb.html); [Mission Report 4.16](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | mostly acceptable | Hold still for 3 s, retract, then swing |
| M93 | Cause and recovery text | "Both crews are correcting the yaw." Learn blames Eagle's continued thrust (u5.jpg; orbits.ts docking-ring) | Same cause and recovery ([Mission Report 5.7](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=61)) | good | None |
| M94 | Probe retraction, twelve latches | 6.5 s retraction, "Waiting for all twelve latches" (u6.jpg) | All twelve latches fired ([Mission Report 4.16](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)); 6 to 8 s ([Mission Report 8.1](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=131)) | good | None |
| M95 | Hard-dock speech | AI CMP: "Hard dock. Welcome back, both of you." (u6.jpg) | Collins: "That was a funny one… that's when all hell broke loose." ([Flight Journal 128:04:29](https://apollojournals.org/afj/ap11fj/19day6-rendezvs-dock.html)) | mostly acceptable | Use the real exchange |
| M96 | Crew transfer | One button; crew jump to 3/3, with no view of the tunnel, probe removal or vacuuming (u6.jpg) | Two hours: tunnel cleared, probe and drogue stowed in Eagle, items vacuumed, boxes passed over ([Mission Report 4.16](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | mostly acceptable | Add a short text or view of these steps before jettison |
| M97 | Jettison | 130:09:31; docking ring leaves with Eagle (u6.jpg) | 130:09:31.2 ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)). The charge "got rid of the docking rings" with Eagle ([debrief](https://apollojournals.org/alsj/a11/a11tcdb.html)) | good | None |
| M98 | Clearance burn after jettison | 130:30:01, four jets (mission.ts clearance) | 130:30:01.0 to 130:30:08.2 ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | good | None |
| M99 | Phase name "Earth departure" | Shown from Eagle jettison until TEI (u6.jpg; state.ts:29) | The crew were leaving the Moon ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | mostly acceptable | Rename to "Lunar departure" |

### Voices, timeline, Learn, chapters

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| M100 | Tape and AI labels | Green "TAPE · name", orange "AI · role"; the log links the real time of each tape (t1 to u6.jpg; dialogs.ts) | Game choice, clearly disclosed | acceptable | None |
| M101 | Timeline event times | LOI, LOI-2, undock, DOI, PDI, landing, liftoff, CSI, CDH, TPI, docking, jettison (missionTime.ts:51-99) | All match SP-4029 ([timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)) | good | None |
| M102 | Timeline gaps | No gear deployment, separation burn, alarms, throttle-down or ascent insertion | These are listed in [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) or the [Mission Report table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) | acceptable | None |
| M103 | Time compression | HUD shows the rate, such as "4.96×" and "Real time 1×" (s1.jpg) | Game choice, clearly disclosed | acceptable | None |
| M104 | Learn: program alarms | Five alarms with codes, times and cause (controls.ts lm-alarm; w2.jpg) | Times match table 5-I ([Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)) | good | None |
| M105 | Learn: landing point designator | Describes sighting the site behind the mark (controls.ts lpd; w1.jpg). It says nothing of how Apollo 11 used it | The crew barely used it because of the alarms ([Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html); [TN D-6846](https://ntrs.nasa.gov/api/citations/19720018205/downloads/19720018205.pdf)) | mostly acceptable | Add that history |
| M106 | Learn: hand controls and P66 | ROD steps of 1 ft/s, TTCA and ACA explained (controls.ts lm-stick) | P66 used for the final approach ([Mission Report 5.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf)). Handle travel figures: not re-checked | acceptable | None |
| M107 | Learn: lunar orbit, capture, DOI, rendezvous | Figures 169.7 x 60.0, 357.53 s, 16.88 s, 76.4 ft/s, 51.5/19.9/25.3 ft/s (orbits.ts) | Burn times match [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm); CSI and CDH match [Mission Report 5.7](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf). Others not re-checked | acceptable | None |
| M108 | Learn: lunar-landing article | No mention of West Crater, the boulders, 1,100 ft range extension or low fuel (spacecraft.ts lunar-landing) | See [Mission Report 4.10.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) | mostly acceptable | Add a short account of what Apollo 11 actually did |
| M109 | Chapter text "Fly the last 126 metres" | HUD shows 129.7 m at the start (t4.jpg; state.ts chapters) | Internal mismatch | mostly acceptable | Make both numbers agree, and mention the boulder field |

### Not checked

- Screenshot names (s1 to w2.jpg) are contact sheets in /tmp/ml-audit/lunar/ on this Mac.
- Sound was not heard. Audio rows come from code, captions and the game's own index. I did not confirm that each tape clip holds the words in its caption.
- Medium and Hard, touch layout, failure endings and manual landings were not flown. All runs were Easy, stepped forward by script, so the normal pacing and camera moves between stops were not watched.
- Columbia's cabin was seen only at LOI. Its exterior and controls belong to other segments.
- The boulder field and West Crater were not identified in the terrain. Large craters are visible at 660 m and 130 m, but I did not match them to a map.
- Crew transfer before undocking has no scene to check.
- Plume visibility in vacuum and the contents of noun 63 were not verified.
- The yaw direction rests on Surface Journal editors' notes, not on a quoted crew word. I did not check it against the 16 mm film.
- The flag falling rests on Aldrin's recollection.
- Learn photo captions, most equations and secondary figures in the orbit and controls articles were read but not checked.
- Landing, orbit and fuel figures marked "landing.md" or "lunar-orbits.md" are the builder's own results, not my measurements.

## Moonwalk

### Hatch, porch and ladder

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E01 | Egress posture and who goes first | Commander backs out feet first, face down, pack under the hatch frame (shot e-crawl.jpg; src/flight/firstStep.ts:104) | Armstrong went first, backwards on his knees, talked out by Aldrin. [ALSJ 109:16:49](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E02 | Times of porch, MESA pull, MESA down, ladder | 109:19:16, 109:21:09, 109:21:18, 109:22:48 (firstStep.ts:34-40; HUD clock in e-porch, e-mesa, e-ladder) | Same times. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html), [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| E03 | Re-entry check from the porch | Not shown. The commander goes straight to the ladder (firstStep.ts:87) | He went back in partway to check clearance, 109:17:54. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | acceptable | None. Minor and compressed |
| E04 | Jettison bag | Never appears (no match in src or models; ground below the porch is empty in e-orb3.jpg, y-pad.jpg) | Aldrin handed out a white rubbish bag at 109:18:51 and Armstrong dropped it. It lies in the foreground of [AS11-40-5850](https://apollojournals.org/alsj/a11/AS11-40-5850.jpg) and [5864](https://apollojournals.org/alsj/a11/AS11-40-5864.jpg). [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | unacceptable | Drop the bag from the porch, then leave it beside and under the descent stage |
| E05 | Line (LEC) on the commander as he descends | No line from his chest to the hatch (e-ladder, e-pad, e-step) | The LEC was hooked to him as a safety tether and shows on TV and 16 mm film during the first step. [ALSJ 109:16:12 and 109:24:12](https://apollojournals.org/alsj/a11/a11.step.html) | unacceptable | Draw the LEC from his neck-ring strap to the hatch until about 109:26, then stow it on the strut |
| E06 | MESA release | Red D-ring by the porch rail, panel swings down north of the ladder (e-mesa, e-mesa2) | D-ring on the porch. MESA was below Aldrin’s station, north of the ladder. [ALSJ 109:21:09](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E07 | TV picture from the MESA | The camera is not identifiable on the opened MESA and there is no TV view (y-tv.jpg). Learn says it was there and that "Television setup ... omitted" (src/learn/surface.ts:703) | First picture at 109:22:00-109:22:06, upside down at first in Houston. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html), [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | unacceptable | Model the camera on the MESA, and offer a monochrome, high-contrast TV view of the ladder |
| E08 | Drop to the pad and test jump back | Drops to the footpad, jumps back to the bottom rung, drops again (firstStep.ts:74-101) | Same check, 109:22:59-109:23:11. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E09 | Ladder gap and footpad sinkage | Nine rungs, long last drop. Pad sinks about 19 mm by default (src/flight/footpads.ts:15; e-pad) | Pads "only depressed ... about 1 or 2 inches", last step "about a 3-footer". [ALSJ 109:23:38 and 109:43:10](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E10 | Docking lights lit | Red, green and white lamps glow on Eagle throughout the moonwalk (e-crawl, e-porch, e-earth) | No lamp is lit in [AS11-40-5863](https://apollojournals.org/alsj/a11/AS11-40-5863.jpg), which shows the same face. The switch setting itself was not verified | mostly acceptable | Turn the exterior docking lights off on the surface |
| E11 | Crew called CDR and LMP, fictional commander | Player is "an original commander". Photo captions say "the pilot". Learn discloses it (surface.ts:398) | Armstrong and Aldrin. [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | acceptable | None. Deliberate and disclosed, but only inside one Learn article |

### First step and words

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E12 | Foot order and timing | Left boot firm at 109:24:17, right hand on the ladder, words at 109:24:23 (firstStep.ts:29-31; e-step.jpg) | Left foot, firm at 109:24:17, words six seconds later. [ALSJ 109:24:23](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E13 | The first words | NASA tape, caption "one small step for [a] man, one giant leap for mankind" (src/data/archive.json smallStep). With tape off, a synthetic voice says "for a man" (src/data/radio.json) | He meant to say "a". It is not audible. [ALSJ 109:24:23](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E14 | "Powdery" remark | Tape plays at right-foot contact, about 109:24:33 on the HUD (firstStep.ts:92; e-right.jpg) | Spoken from 109:24:48. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | acceptable | None. About 15 s early |
| E15 | First print close-up | Camera moves to the commander’s first print: deep, sharply ribbed, brightly lit in the LM shadow (e-print.jpg) | No photo of it exists. He sank "maybe an eighth of an inch", and the famous print was Aldrin’s at 110:26. [ALSJ 109:24:48](https://apollojournals.org/alsj/a11/a11.step.html), [110:25](https://apollojournals.org/alsj/a11/a11.mobility.html) | mostly acceptable | Make the print a few millimetres deep and darker. Learn already explains whose print is famous (surface.ts:435) |
| E16 | Ground at the foot of the ladder | A bowl about 2 m wide sits where he steps off (e-right.jpg, e-free.jpg; it comes from the synthetic crater field) | "We’re essentially on a very level place here." [ALSJ 109:26:16](https://apollojournals.org/alsj/a11/a11.step.html) | mostly acceptable | Remove synthetic pits within about 5 m of the +Z footpad |

### Order of tasks

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E17 | Order of the playable jobs | Contingency, MESA and collector, flag, bulk, EASEP, cores, rock, closeout (src/flight/fieldwork.ts:97-110) | Same order. [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| E18 | Mission clock anchors | Local animation is tied to transcript times, e.g. 109:33:35, 110:03:20, 110:36:07, 111:39:13 (src/flight/operations.ts:108-127; HUD in all shots) | All anchors checked match within seconds. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html), [mobility](https://apollojournals.org/alsj/a11/a11.mobility.html), [closeout](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E19 | Time compression | HUD shows "Crew 1× · Mission clock 59×" and similar (cont-scoop.jpg) | The EVA ran 2 h 31 min 40 s. [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | acceptable | None. Clearly disclosed on screen |
| E20 | Hasselblad sent down before the sample | Skipped. The clock runs from 109:25 to 109:33 with nothing happening (cont-pocket shows 109:27:58) | Camera came down the LEC from 109:26:54 and went on the chest bracket at 109:30:23. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | unacceptable | Add the LEC camera transfer as a step |
| E21 | Camera worn on the chest | Never. The camera body is fixed to the MESA table from start to finish (src/world/film.ts:44-46; film-off.jpg) | Armstrong wore it on the RCU bracket for most of the EVA and both men used it. [ALSJ 110:43](https://apollojournals.org/alsj/a11/a11.mobility.html), [camera list](https://apollojournals.org/alsj/a11/a11LM-Cams-Mags.html) | unacceptable | Put the silver EL Data Camera on the chest bracket and hand it over at the recorded points |
| E22 | Taking photographs | No photography task at all. The film magazine nevertheless matters at closeout (surface.ts:897) | Over 100 frames on magazine S, including panoramas, LM inspection and Aldrin’s portrait, 5903. [image library](https://apollojournals.org/alsj/a11/images11.html) | unacceptable | Add a photo action at the mapped camera stations, or say in the briefing that photography is left out |
| E23 | Plaque | Not modelled, not mentioned in game text or Learn (no match for "plaque" in src, models or docs) | Unveiled 109:52:19, read aloud 109:52:40. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html), [text](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) | unacceptable | Add the plaque on the front strut behind the ladder, the unveiling and the tape of the reading |
| E24 | Moving the TV camera | Not done. No tripod or cable anywhere (flag-top, easep-wide, x-flag). Omission stated only in the Learn "MESA" model note | Armstrong carried it out from 109:53, panned it and set it at 110:02:53, 14.3 m from the flag. [ALSJ 109:53-110:03](https://apollojournals.org/alsj/a11/a11.step.html), [distances](https://apollojournals.org/alsj/a11/a11Photogrammetry.html) | unacceptable | Add the tripod, camera and white cable with a relocation step |
| E25 | President’s call | Absent. No line, caption or event (radio.json, archive.json, src/flight/missionTime.ts:41-100) | 110:16:30-110:18:21, both men standing by the flag. [ALSJ](https://apollojournals.org/alsj/a11/a11.mobility.html) | unacceptable | Add the call as a tape event after the flag, and a timeline marker |
| E26 | Aldrin’s mobility test | Absent. The pilot goes straight to watching the bulk sample | Walk, lope, football turns and kangaroo hop, 110:13:15-110:16:02. [ALSJ 110:13:42](https://apollojournals.org/alsj/a11/a11.mobility.html) | mostly acceptable | Animate the pilot’s runs between the MESA and the TV during the bulk sample. It is also the best showcase for the gait work |
| E27 | Bootprint soil experiment and LM inspection | Absent in play. Learn explains the print experiment (surface.ts:435) | Prints photographed 110:25-110:27, strut inspection 110:34-110:51. [ALSJ](https://apollojournals.org/alsj/a11/a11.mobility.html) | mostly acceptable | Give the pilot these jobs while the commander scoops. He now only stands and watches (bulk-mid.jpg) |
| E28 | Little West Crater run | Not in the route. The crater is in the terrain, 70 m east, 4.7 m deep (terrain check; Learn "little-west" says the trip is skipped) | Armstrong ran there and back in 3 min 15 s, about 120 m, shortly before 111:15. [ALSJ before 111:15:13](https://apollojournals.org/alsj/a11/a11.clsout.html) | mostly acceptable | Offer it as an optional task with camera. The omission is disclosed, which keeps it out of the lowest rating |
| E29 | Items left on the surface | Absent and not mentioned | Aldrin dropped a packet with the Apollo 1 patch, medals, message disk and olive branch at 111:37:06. [ALSJ 111:36:38](https://apollojournals.org/alsj/a11/a11.clsout.html) | mostly acceptable | Add it before the commander climbs, or mention it in Learn |

### Contingency sample

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E30 | Tool, sweeps and mass | Folding handle, ring and bag, five sweeps, 1.011 kg (fieldwork.ts:33-80; cont-scoop.jpg) | The 16 mm film shows five spots. 1,015.29 g. [reconstruction](https://apollojournals.org/alsj/a11/a11ContingencySample.html) | good | None |
| E31 | Handle pushed in, ring thrown | Handle stands in the soil, ring tossed under Eagle, handle later kicked aside by the pilot (cont-detach.jpg; operations.ts:15-16) | Same events, 109:35:43-109:36:08 and about 110:04:40. [ALSJ 109:36:07](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E32 | Where he works | In sunlight just north-west of the ladder, in view of the pilot’s window (cont-scoop-top.jpg) | North side, in view of the window camera. [ALSJ 109:32:26](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E33 | Thigh pocket shape | A stiff rectangular box stands out from the left thigh for the whole EVA (cont-stow.jpg, x-cdr.jpg, e-porch.jpg) | A flat, soft strap-on pocket that lies on the thigh. [S69-38889](https://apollojournals.org/alsj/a11/ap11-S69-38889.jpg) | unacceptable | Rebuild as thin fabric that lies flat when empty and bulges with the bag |
| E34 | Who wears the pocket | Commander only (easep-done.jpg) | Aldrin had no strap-on pocket. [ALSJ 111:24:18](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E35 | Pocket dialogue | Pilot guides him by text prompts. Tape of "Contingency sample is in the pocket" (archive.json) | 109:36:33-109:37:08. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |

### Second astronaut, collector and flag

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E36 | Pilot’s egress | Backs out 109:39:57, on the surface 109:43:16, falls short on the first jump back, then makes it (src/flight/ladder.ts:34-38; operations.ts:156) | Same, including "about another inch". [ALSJ 109:42:53](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E37 | "Magnificent desolation" | Not in the tape index or captions (archive.json) | Aldrin, 109:43:24. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | mostly acceptable | Add the 109:43:16-109:43:24 exchange. It is the second most quoted line of the EVA |
| E38 | Solar wind collector | Pilot extends the staff, red bands, foil faces the Sun, set at 110:03:20 (swc-deploy.jpg, core-drive.jpg) | Aldrin, 110:03:20. Pole 1.48 m, foil 1.33 by 0.29 m measured. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html), [photogrammetry](https://apollojournals.org/alsj/a11/a11Photogrammetry.html) | good | None |
| E39 | Collector position | 2.1 m west and 8.4 m north of Eagle’s centre in lander axes (src/flight/mesa.ts windSite) | Just north-west of the +Y pad. [USGS map](https://apollojournals.org/alsj/a11/a11photomap.gif) | acceptable | None in lander axes. See the heading row |
| E40 | Flag kit on the ladder | Shroud on the left rail, two pins, inner wrap (swc-done.jpg, flagkit.jpg). "PULL" decals and loops are invented but disclosed (surface.ts:657) | Shroud on the left ladder rail, pip pin trouble reported. [ALSJ 110:04:43 and 110:07:58](https://apollojournals.org/alsj/a11/a11.step.html) | acceptable | None |
| E41 | Crossbar jams | Two failed pulls, flag stays rippled (flag-tug.jpg; src/flight/flagProgram.ts:21) | "Neither of us could extend it." [ALSJ 110:08](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E42 | Flag position and size | 10.6 m from Eagle’s centre, 7.9 m from the +Y pad, 7 in deep, 2° tilt | 10.7 m, 7.8 m, 6-8 in, 2°. [section 4.4.2](https://apollojournals.org/alsj/a11/a11Photogrammetry.html), [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E43 | Direction the flag points | Fly points south-west, azimuth 226°, away from Eagle (flagYaw 0.770 measured; x-flag.jpg) | Fly points 24° south of east, towards the lander. [section 4.4.2](https://apollojournals.org/alsj/a11/a11Photogrammetry.html), [AS11-40-5874](https://apollojournals.org/alsj/a11/AS11-40-5874.jpg) | unacceptable | Turn the default bearing by about 110° so the fly points towards Eagle |
| E44 | The salute | Pilot salutes from the fly end while the commander stands holding the staff (flag-salute.jpg; src/world/flagKit.ts:146) | Aldrin stood on the pole side facing the flag. Armstrong was 7.5 m from the flag taking the picture. [section 4.4.3](https://apollojournals.org/alsj/a11/a11Photogrammetry.html), [AS11-40-5874](https://apollojournals.org/alsj/a11/AS11-40-5874.jpg) | unacceptable | Move the pilot to the pole side and the commander back 7.5 m with the camera |
| E45 | Custom national flag | Player can plant any flag. Learn says "Apollo 11 carried the US flag" (surface.ts flag model note). Default is US | US flag, 3 by 5 ft. [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) | acceptable | None. Deliberate. Show the note in the flag chooser too |
| E46 | Collins’s "Beautiful" | Tape plays when the job ends, about 110:11 (archive.json flag; eva.ts job.flag) | 110:09:50. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | acceptable | None |

### Bulk sample

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E47 | Method and count | 22 trips from the MESA to sunlit ground near the collector, box scoop, hanging weigh bag (bulk-mid.jpg; src/flight/bulk.ts) | Armstrong, mostly near the collector, in sunlight because the MESA was in shadow. [ALSJ 110:27:20](https://apollojournals.org/alsj/a11/a11.mobility.html). The count of 22 is in the [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) per the builder, not re-read | acceptable | None |
| E48 | Times | First cut 110:22:40, sealed 110:35:56 | Started 110:20:06, "just being sealed" 110:35:56. [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm), [ALSJ](https://apollojournals.org/alsj/a11/a11.mobility.html) | good | None |
| E49 | Foot caught in the TV cable | Absent, because there is no cable | 110:22:41, and again at 111:15:57. [ALSJ](https://apollojournals.org/alsj/a11/a11.mobility.html), [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | mostly acceptable | Add with the TV cable |
| E50 | Mass shown | 14.63 kg of bulk sample, total 15.645 kg on the HUD (bulk-seal.jpg) | Bulk box ALSRC 1003 held most of the rocks and fines. [sample catalogue](https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf). Exact 14.6 kg not re-read | acceptable | None |

### Science package

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E51 | Who did what | Pilot unloads and carries both, deploys the PSEP. Commander deploys the LRRR (seq-*.jpg, lrrr-set.jpg) | Same. [ALSJ 110:53-111:07](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E52 | Bay, manual unloading, broken lanyard | Doors up, both taken out by hand, spring comes off the pin, doors closed (src/flight/science.ts; seq-doors.jpg) | 110:53:38, 110:55:42, 110:56:30, 110:57:39. [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E53 | Carrying order | PSEP in the left hand, LRRR in the right (surface.ts:921) | Same. [AS11-40-5942](https://apollojournals.org/alsj/a11/AS11-40-5942.jpg) | good | None |
| E54 | Positions | LRRR 7.2, −20.6 m and PSEP 6.8, −27.1 m in lander axes (science.ts:9-10) | Within about 0.7 m of the 2012 map as digitised by the builder. The 1978 and 2012 maps agree. [ALSJ photogrammetry](https://apollojournals.org/alsj/a11/a11Photogrammetry.html) | acceptable | None |
| E55 | Reflector as left | Long aiming handle stands up about 1 m at a steep angle after deployment (x-lrrr.jpg) | The rod lies low to one side, its tip about as high as the array. [AS11-40-5952](https://apollojournals.org/alsj/a11/AS11-40-5952.jpg) | mostly acceptable | Drop the handle to the angle in 5952 when the crew lets go |
| E56 | Reflector array | 10 by 10 corner cubes, tilted, 100 in all (lrrr-aim.jpg) | 100 cubes. [ILRS](https://ilrs.gsfc.nasa.gov/missions/satellite_missions/current_missions/ap11_reflector.html), [photo](https://apollojournals.org/alsj/a11/AS11-40-5952.jpg) | good | None |
| E57 | Seismometer levelling | BB runs to the rim, accepted by eye (science.ts deployGuide) | "That BB likes the outside", Houston accepts it by eye, 111:04:37-111:05:19. [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E58 | Ball found in the middle later | Absent | "Would you believe the ball is right in the middle now?" 111:09:43. [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | acceptable | None. A nice extra line for Learn |
| E59 | Solar arrays | West opens by itself, the other is freed by hand (psep-wings.jpg) | Right array opened by itself, left freed by hand. [ALSJ 111:06:34](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E60 | HUD "Cells deployed 0" with one wing open | Reads 0 / 2 and 0 cells while the first wing is visibly out (psep-wings.jpg) | Not a historical point | mostly acceptable | Count a wing as soon as it is visibly open |
| E61 | Seismic tape line | "I have the seismic experiment flipped over now" plays when the panels open, about 111:07 (archive.json; eva.ts workAt 30.731) | Said at 111:02:08, before levelling, with the panels still folded. [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | unacceptable | Play it at the flip, and use the 111:06:34 array call when the panels open |
| E62 | Reflector tape line | Plays when the whole job ends, about 111:08:55 (eva.ts laserSet) | 111:03:57. [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | mostly acceptable | Trigger it at workAt 18.271, right after the player confirms the bubble |

### Cores and documented samples

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E63 | Core tubes | Pilot drives both, light taps then helmet-height blows, tube inverted, capped at the MESA (core-drive.jpg, core-carry.jpg) | Same. [ALSJ 111:15:13](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E64 | Penetration readout | 20.8 and 21.6 cm (src/flight/coring.ts; core-carry.jpg) | Aldrin: 3-4 in by hand, "maybe 2 inches more". SP-4029 says six to eight inches (15-20 cm). [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html), [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) | acceptable | None. Upper end, and the uncertainty is explained in the audit |
| E65 | Core places | Near the collector, second 4.5 m away (fieldwork.ts coreSites) | Second "10, maybe 15 feet away". [ALSJ 111:18:59](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E66 | "Documented" samples | One rock, 447 g, 10072 (rock-grab.jpg) | About 20 rocks, about 6 kg, taken with tongs in some four minutes. [ALSJ 111:21:16](https://apollojournals.org/alsj/a11/a11.clsout.html) | unacceptable | Let the commander pick up a run of rocks, with 10072 as the one examined. One rock misrepresents the job |
| E67 | Total returned | 16.190 kg in the flight report and HUD, with no reference figure. Learn says about 75% (surface.ts:398) | 21.55 kg. [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) | mostly acceptable | Fixed by the extra rocks. Until then show "of 21.55 kg" beside the total |
| E68 | Rock 10072 | Vesicular basalt, 447 g, case 1004 (rock-inspect.jpg; surface.ts sample-10072) | 447 g basalt. [Compendium](https://www.lpi.usra.edu/lunar/samples/atlas/compendium/10072.pdf). Documented samples came in ALSRC 1004. [catalogue](https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf) | good | None |
| E69 | Rock held for inspection | Player turns the rock in the tongs (inspectAt hold) | He gathered quickly because time was short. [ALSJ 111:21:05](https://apollojournals.org/alsj/a11/a11.clsout.html) | acceptable | None. Teaching pause |
| E70 | Collector retrieved | Pilot rewinds the foil, replants the pole, bags the foil (operations.ts returnFoil) | Same, including moving the pole. He "just bunched it together". [ALSJ 111:20:11](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |

### Closeout and ingress

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E71 | Sealing the box | Two strap latches, force needed (src-seal.jpg; Learn "sample-box") | 32 lb instead of 20-25. [ALSJ 111:29:39](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E72 | Close-up (Gold) camera | Absent in play. A Learn caption calls it "the stereo camera" (surface.ts:85) | Used from 110:43. Magazine put in Aldrin’s pocket at 111:24. [ALSJ 110:42:39](https://apollojournals.org/alsj/a11/a11.mobility.html), [ALSJ 111:22:20](https://apollojournals.org/alsj/a11/a11.clsout.html) | mostly acceptable | Add the camera near the MESA or LRRR and the pocket step |
| E73 | Pilot first, then two hoists | Pilot in at 111:28:58, two loads on the line, done 111:35:39 (closeout.ts; lmp-in.jpg, lec-2.jpg) | Pilot inside 111:29:39 in SP-4029, transfer complete 111:35:51. [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| E74 | Film magazine falls | Falls on the first lift at 111:31:04, picked up, sent with the second box (film-drop.jpg) | Same, unlocked hook. [ALSJ 111:31:04](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E75 | Soot falling from the line | Absent | "That filth from on the LEC is kind of falling over me", 111:34:21. [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | acceptable | None |
| E76 | Commander’s last climb | Springs to the third rung, 111:37:22, hatch shut 111:39:13 (ladder.ts launchRung; cdr-ladder.jpg, cdr-hatch.jpg) | He reached "the third step". Hatch closed 111:39:13. [ALSJ 111:37:35](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E77 | Equipment thrown out later | Not shown in the EVA. Not checked in the ascent chapter | Packs and rubbish were jettisoned about 114 h. [ALSJ](https://apollojournals.org/alsj/a11/a11.posteva.html) | acceptable | None here |

### Suits, packs and tools

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E78 | NASA emblem on the suit | On the wearer’s left, beside the chest unit, on both men (m-patch crop of flag-bar.jpg and easep-done.jpg) | On the wearer’s right, high on the chest near the neck ring. [S69-38889](https://apollojournals.org/alsj/a11/ap11-S69-38889.jpg) | unacceptable | Move it to the upper right breast. The chest unit and hoses should partly hide it |
| E79 | Name tag | None. The chest unit reads CDR or LMP (flag-bar.jpg) | Name tag at the centre of the upper chest. [S69-38889](https://apollojournals.org/alsj/a11/ap11-S69-38889.jpg) | acceptable | None. Follows from the fictional crew |
| E80 | US flag and pack markings | Flag on the left shoulder and OPS, emblem on the PLSS, no red commander stripes (e-ladder-wide.jpg) | Same. [AS11-40-5869](https://apollojournals.org/alsj/a11/AS11-40-5869.jpg), [5942](https://apollojournals.org/alsj/a11/AS11-40-5942.jpg) | good | None |
| E81 | Visor | Strong copper-orange (flag-tug.jpg, easep-done.jpg) | Pale gold mirror with a grey-brown reflection. [AS11-40-5903](https://apollojournals.org/alsj/a11/AS11-40-5903.jpg) | mostly acceptable | Shift the tint from copper to pale gold and raise the brightness of the reflection |
| E82 | Suit colour | Grey-beige even in sunlight in the tracking view (cont-scoop.jpg, flag-tug.jpg) | Brilliant white in sunlight, dirt on the lower legs and knees. [AS11-40-5903](https://apollojournals.org/alsj/a11/AS11-40-5903.jpg), [5942](https://apollojournals.org/alsj/a11/AS11-40-5942.jpg) | mostly acceptable | Raise albedo and exposure. Keep the dirt below the knee |
| E83 | Gloves, cuffs and checklists | Grey-brown gloves, pale blue fingertips, printed list on the left cuff (rock-bag.jpg) | Same layout. [S69-38937](https://apollojournals.org/alsj/a11/ap11-S69-38937.jpg), [S69-38889](https://apollojournals.org/alsj/a11/ap11-S69-38889.jpg) | good | None |
| E84 | Cuff list wording | Shortened. Pilot’s list says "MOVE TV" (src/world/cuffChecklist.ts:30). Learn says the lists are shortened | Armstrong moved the TV. The flag is on neither list. [ALSJ 109:53 and 110:04:43](https://apollojournals.org/alsj/a11/a11.step.html) | mostly acceptable | Use the real wording from S69-38898 and S69-38937. Remove FLAG |
| E85 | Overshoes | Blue ribbed sole, grey upper, strap (e-step.jpg) | Blue ribbed sole, light upper. [S69-38889](https://apollojournals.org/alsj/a11/ap11-S69-38889.jpg) | good | None |
| E86 | Oxygen readings | 79% / 83% at 109:37, 74% / 75% at 109:58, 51% / 45% at 111:32 (HUD) | 81% / 80% at 109:37, pilot 74% at 109:55, commander 54% at 111:32. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html), [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |

### Movement

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E87 | Fast gait | Shift+W lope at 1.52 m/s. Body rises 8 mm, both boots off the ground 37% of the time (measured in the deployed build; src/flight/locomotion.ts:8, 16-23; w-lope.jpg) | "You leave the ground with both feet ... you are waiting to come down." [Armstrong and Aldrin, debrief](https://apollojournals.org/alsj/a11/a11.gaits.html) | unacceptable | Lengthen the time aloft so the body visibly rises and floats. Uncommitted edits to locomotion.ts, steps.ts and eva.ts appeared during this audit and were not tested |
| E88 | Cadence of the fast gait | Short, quick steps, about 1.8 a second | "You can’t move your feet any more rapidly than the next time you come into contact." [Aldrin, debrief](https://apollojournals.org/alsj/a11/a11.gaits.html) | unacceptable | Slower, longer strides. Same fix as above |
| E89 | Walking speed | 0.56 m/s by hand, 0.42-0.91 m/s guided | About 1 m/s on the run to Little West. Apollo 15 crews averaged 0.3-0.6 m/s around the LM. [ALSJ gaits](https://apollojournals.org/alsj/a11/a11.gaits.html) | good | None |
| E90 | Jump | 0.466 m high, 1.50 s aloft (measured; w-jump.jpg) | Armstrong: about 1.6 s and 0.5 m. [ALSJ 109:44:28](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |
| E91 | Balance on high jumps | Always lands upright | "Tendency to tip over backward on a high jump." [ALSJ 109:44:28](https://apollojournals.org/alsj/a11/a11.step.html) | acceptable | None. A small backward sway would be a good touch |
| E92 | Starts and stops | 1.21 m/s² when walking (eva.ts:770 in the committed version) | Two to four paces to stop from a fast pace. [ALSJ 110:13:42](https://apollojournals.org/alsj/a11/a11.mobility.html) | mostly acceptable | Lower the braking rate at speed |

### Terrain, light and sky

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E93 | Eagle’s heading | Ladder points exactly west. The lander axes are used as compass axes (src/flight/eagle.ts:39) | Turned about 13° to the left (Mission Report 13.3°), so the ladder faced about 257°. [ALSJ, Aldrin at 103:22](https://apollojournals.org/alsj/a11/a11.postland.html), [section 4.4.2](https://apollojournals.org/alsj/a11/a11Photogrammetry.html) | unacceptable | Rotate the lander and all equipment by −13.3°. This moves the shadow to the correct side of the ladder and puts the MESA in shade |
| E94 | Sun | 14.0° rising to 15.2°, azimuth 88.8° (computed from lunar.ts) | 14.66-14.82° while the mapped photos were taken. [section 4.4.2](https://apollojournals.org/alsj/a11/a11Photogrammetry.html) | good | None |
| E95 | Earth | 59° up in the west, a little over half lit (computed; y-earth2.jpg) | Visible only through the overhead window. [ALSJ 103:22:30](https://apollojournals.org/alsj/a11/a11.postland.html). Exact elevation not checked against a second source | acceptable | None |
| E96 | Stars | Hundreds of stars in the daytime sky, in every wide view and the helmet view (e-earth.jpg, y-earth2.jpg; src/gpu/sky.wgsl:1-7) | "From the surface, we could not see any stars out the window." No star in the surface photos. [ALSJ 103:22:30](https://apollojournals.org/alsj/a11/a11.postland.html), [AS11-40-5874](https://apollojournals.org/alsj/a11/AS11-40-5874.jpg) | unacceptable | Draw no stars while the sunlit surface or lander is in view |
| E97 | Rocks | 44 stones wider than 0.5 m and 16 wider than 1 m within 30 m of Eagle, the largest 1.7 m (measured from the meshes in src/flight/rocks.ts; e-orb1.jpg) | Boulders over 25 cm are "scarce". The map shows a few dozen rocks, and the 3-4 ft field was 80-100 m off. [section 3](https://apollojournals.org/alsj/a11/a11Photogrammetry.html), [ALSJ 111:22:59](https://apollojournals.org/alsj/a11/a11.clsout.html), [map](https://apollojournals.org/alsj/a11/a11photomap.gif) | unacceptable | Cut stones over 0.5 m by about 80% near Eagle, add more pebbles, and place the mapped rocks |
| E98 | Craters near Eagle | Dozens of sharp, dark 1-3 m pits scattered at random (e-top.jpg, flag-top.jpg) | A few subdued craters, the sharpest about 10 by 12 m and some 15 m west-south-west of Eagle. [USGS map](https://apollojournals.org/alsj/a11/a11photomap.gif), [AS11-40-5961](https://apollojournals.org/alsj/a11/AS11-40-5961.jpg) | unacceptable | Place the mapped craters and soften the random ones |
| E99 | Little West Crater in the terrain | Low point 70 m east, 8 m north, 4.7 m down (terrain evaluated) | About 30 m wide, its west rim about 60 m east. [ALSJ gaits](https://apollojournals.org/alsj/a11/a11.gaits.html) | good | None |
| E100 | Soil texture and colour | Smooth grey with blurred streaks near Eagle (e-right.jpg, bulk-mid.jpg) | Clumpy grey-brown soil with small clods everywhere. [AS11-40-5952](https://apollojournals.org/alsj/a11/AS11-40-5952.jpg), [5903](https://apollojournals.org/alsj/a11/AS11-40-5903.jpg) | mostly acceptable | Add centimetre-scale clods and a slightly warmer tone |
| E101 | Bootprints | 33 by 15 cm, rounded, ribbed, and they persist (easep-done.jpg, bulk-mid.jpg) | 33 by 15 cm. [ALSJ 110:22:55](https://apollojournals.org/alsj/a11/a11.mobility.html) | good | None. Slightly too regular |
| E102 | Boot dust | Short arcs, no cloud. Boots darken (y-pad.jpg; regolith.ts) | Grains leave together and land at about the same distance. Boots turned grayish-cocoa. [ALSJ 110:20:06 and 110:23:32](https://apollojournals.org/alsj/a11/a11.mobility.html) | good | None |
| E103 | Lander foil and markings seen close up | Flat panels with a blotchy gold and rust print, and striped panels behind the ladder (e-ladder-wide.jpg, y-strut.jpg) | Crumpled amber foil, plain black panels, "UNITED STATES" plate. [AS11-40-5864](https://apollojournals.org/alsj/a11/AS11-40-5864.jpg), [5869](https://apollojournals.org/alsj/a11/AS11-40-5869.jpg) | unacceptable | Model crinkled foil with real highlights. The hardware audit should own this |
| E104 | Shadow contrast | Deep but readable shade, with exposure lifted under the lander (src/world/world.ts:526) | "The light is sufficiently bright ... everything is very clearly visible." [ALSJ 109:28:17](https://apollojournals.org/alsj/a11/a11.step.html) | good | None |

### Radio, sound, timeline and Learn

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| E105 | TV call at the start of the EVA | "Neil, we can see you coming down the ladder now" plays as the EVA begins at 109:16:34, with him still in the cabin (src/flight/mission.ts:46, 202). Heard order not listened to | 109:22:48, after the TV came on. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | unacceptable | Trigger it at resumeAt, when he starts down the ladder |
| E106 | Invented calls | Scripted lines such as Houston’s "Get the reflector pointed back at Earth" and "That’s one core" (radio.json), marked AI or Guide | Never said. [ALSJ transcript](https://apollojournals.org/alsj/a11/a11.clsout.html) | acceptable | None while the AI label stays. Use "Tranquility" instead of "Eagle" after landing |
| E107 | Laugh on the first jump | Tape laugh from the hatch joke, marked "Tape replay". The sound settings explain it (src/ui/dialogs.ts:72) | 109:41:53, not a reaction to jumping. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) | acceptable | None. Disclosed |
| E108 | Tape excerpts in the EVA | Eleven real clips, each with the right speaker and GET (archive.json) | Words and times checked against the transcript. [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html), [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None for content. Two are mistimed, see above |
| E109 | Sound outside | Engine and ambience muted on the surface. Only radio and music remain (src/audio.ts:309-313) | No air carries sound. The crew would hear their pack fan and pump, not verified | acceptable | Optional: faint fan noise in the helmet view |
| E110 | Music | Modern track "ebb-and-flow" starts with the EVA (src/sound/score.ts:24). Can be switched off | No music in 1969 | acceptable | None. Plainly a game score |
| E111 | Timeline events | 16 EVA markers, such as First step 109:24:15 and Flag 110:09:43 (missionTime.ts) | Match SP-4029. [timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None. Add plaque, TV, President’s call and pilot’s egress when built |
| E112 | Briefing claim | "We’ve used NASA photos and flight data to recreate Apollo 11 as closely as possible" (src/ui/briefings.ts:49) | Seven recorded EVA events are missing from play (see Order of tasks) | mostly acceptable | Add one sentence listing what the moonwalk leaves out |
| E113 | Learn: first step, print, ladder, film and cores | Correct, sourced and honest about uncertainty (surface.ts) | Checked against [ALSJ](https://apollojournals.org/alsj/a11/a11.step.html) and [ALSJ](https://apollojournals.org/alsj/a11/a11.clsout.html) | good | None |
| E114 | Learn: moonwalk gait ("heel") | Explains a lope with both boots aloft (surface.ts heel) | Consistent with the debrief. [ALSJ gaits](https://apollojournals.org/alsj/a11/a11.gaits.html) | acceptable | Update its figures when the gait changes |
| E115 | Learn: gaps | No article on the plaque, TV broadcast, President’s call, still camera or items left behind | All major parts of the EVA. [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) | mostly acceptable | Add three short articles: the broadcast, the plaque and call, and the camera |

### Not checked

- Screenshots are in /tmp/ml-audit/eva/shots. They come from the build on quintus, stepped with Auto play on Easy at desktop size. Medium, Hard, touch screens and a live playthrough at normal speed were not seen.
- Audio was not listened to. Radio timing was read from the code and data files.
- The gait and jump were measured from simulation state and judged from still frames, not video. The gait code in the repository was being changed during the audit (uncommitted edits to eva.ts, locomotion.ts and steps.ts). Those edits were not tested.
- The original 16 mm film and TV recording were not watched. Their content comes from the ALSJ commentary.
- Most equations and material figures in the Technical tabs of the Learn articles, pack consumption figures, and the SP-214 and Mission Report page references.
- Positions on the 2012 photogrammetric map were not re-digitised. The builder’s table was used for the EASEP offsets.
- The hand glove, helmet, boot, pack and controller inspection models in src/learn/hardware.ts were read in code only.
- Lettering on the chest unit, MESA contents and tool shapes against the tool catalogue.
- Whether the docking lights were switched off before the EVA. Only the photograph was used.
- Jettison of the packs, and the surface as seen from the window after the EVA.

## Reentry, recovery and shared content

### Service module separation and entry attitude

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R1 | Separation time and state | GET 194:49:12.7, 3,293 km, 9,027 m/s (srv-0.png) | 194:49:12.7 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm); 1,778.3 nmi and 29,615.5 ft/s [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) | good | None |
| R2 | Retreating service module | Four forward-firing jets push the SM back. A roll burst of 5.5 s starts after 2 s (service.ts; srv-sep3.png) | Minus-X jets fired continuously and roll jets fired. AFJ gives 7.5 s for roll [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | acceptable | None |
| R3 | SM passing the crew | The SM is deleted 118 s after separation and never returns (reentry.ts:94; srv-sep327.png shows empty space at 194:54:39) | At 194:54:40 Aldrin saw it pass "a little high and a little bit to the right", rotating with jets still firing, then cross right to left [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | mostly acceptable | Bring the SM back through the window view near 194:54:40, rotating and firing. The tape of these calls exists |
| R4 | CM yaw for separation | CM is yawed 45 degrees before release, then returns in plane (vehicles.ts:76) | Collins yawed 45 degrees left, jettisoned and yawed back [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R5 | Weak yaw jet | Not shown in flight. Told only in Learn "cm-jets" | Minus-yaw engine gave very low thrust on its automatic coils [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) section 8 | acceptable | None |
| R6 | RCS plumes in vacuum | Thick white clouds from every jet (srv-sep3.png). Learn "cm-jets" admits flashes are enhanced | Jets burn hypergolics into vacuum. No Apollo 11 photo of this burn found; real brightness not verified | mostly acceptable | Thin the plumes. Keep the present look as an optional visibility aid |
| R7 | Lighting at separation | Vehicle and Earth below are dark (srv-0.png) | 16:21 UT near 35 S 122 E [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) is local midnight. My shadow calculation puts the craft inside Earth shadow | acceptable | None |
| R8 | Attitude at entry interface | Blunt end forward, hatch side up, aligned about 116 s after release (srv-sep700.png) | Crew passed pitch checks, then gave control to the computer seconds before 400,000 ft [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | acceptable | None |
| R9 | Who flies | View label reads "CM pilot seat" in the left couch (cock-82.png) | Collins sat in the left couch for entry [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |

### Entry, blackout and skip

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R10 | Entry interface | 195:03:05.7, 400,000 ft, about -6.48 degrees (docs/audit/entry.md; live clock agrees) | 195:03:05.7; -6.48 degrees; 36,194.4 ft/s [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm) | good | None |
| R11 | First load peak | 6.56 g at EI+82 s (ent-82.png) | Maximum 6.56 g [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm); crew read 6.5 g [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.19 | good | None |
| R12 | Second load peak | 5.99 g at EI+382 s (ent-382.png) | Crew read 6.0 g [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.19. Exact time not published in the sources read | acceptable | None |
| R13 | Skip | Dips to about 56 km, climbs to 68.7 km, then descends (ent-82.png, ent-250.png) | P65 flew a small skip that was too low for P66 [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html). No height record was recovered, so heights are inferred | acceptable | None |
| R14 | Range and target shift | Learn "skip" says about 215 nmi farther, 1,285 to 1,500 nmi | 1,285 to 1,500 miles [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.19; moved 215 nmi [AFJ recovery weather](https://www.apollojournals.org/afj/ap11fj/recovery-weather.html) | good | None |
| R15 | Bank history | Fitted roll schedule shown as a BANK figure (entry.ts:79). Disclosed in Learn "bank" | The computer commanded bank; the crew monitored [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html). No roll trace survives | acceptable | None |
| R16 | Blackout interval | Signal lost EI+17 to EI+231 s | Predicted about EI+17 s to 195:06:57, which is EI+231 s [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R17 | End of blackout on the radio | AI Houston says "Columbia, Houston. We read you again" at EI+231 s (radio.json:282; ent-382.png) | Houston called from 195:07:15 to 195:12:22 with no answer. Armstrong first replied at 195:12:31, on the drogues [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | unacceptable | Delete the line. Play the real unanswered Evans calls, then Armstrong at 195:12:31 |
| R18 | Plasma colours | Orange and yellow core, blue, green and violet at the rim (ent-30, ent-60, ent-82.png) | Collins: orange-yellow centre, with lavenders, blue-greens and violet round the edge, starting about 0.05 g [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R19 | Plasma wake shape outside | Long tapered streaming tail seen from a chase camera | Nobody saw this view. Apollo 8 tracking film shows a bright head and trailing wake [S69-15592](https://images.nasa.gov/details/S69-15592) | acceptable | None |
| R20 | Shed material | Grainy streaks fill the wake (ent-82.png) | Aldrin: "surprisingly small amount of material", a few sparks, no chunks [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | mostly acceptable | Make the wake smoother, with a few isolated sparks |
| R21 | Sea and clouds during second peak | The whole ocean turns rust brown at 40.9 km (ent-382.png) | Entry was before dawn over the Pacific [NASA Hornet + 3](https://www.nasa.gov/history/50-years-ago-hornet-3-the-recovery-of-apollo-11/). No source describes a brown sea; likely a plasma or exposure tint | mostly acceptable | Keep the glow off the distant sea and cloud |
| R22 | Shield temperature readout | SHIELD 2,035 C at peak load (ent-82.png) | The crew had no such gauge. The value is a model output; no Apollo 11 surface temperature record exists | acceptable | None |
| R23 | DSKY during entry | Program runs 64 then 67, but noun stays 62 (cock-82.png, cock-660.png). Learn "dsky" admits one simplified noun | Crew read splash latitude and longitude from the DSKY on the drogues [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | mostly acceptable | Show the entry nouns. At least show 13.30, 169.15 in final P67 |
| R24 | Crew clothing at entry | Light coveralls from 132:19 onward (clothing.ts) | The game cites the flight plan. Not checked against a primary source here | acceptable | None |

### Parachutes

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R25 | Forward cover and drogues | Cover leaves at EI+539.6 s, drogues at 195:12:06.9 (ch-cover, ch-drogue.png) | Drogues at 195:12:06.9, fired 1.6 s after the cover [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R26 | Cover hidden by the caption | The caption box covers the capsule during cover release (ch-cover.png) | Aldrin saw the ring depart [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | mostly acceptable | Move the caption or reframe. This is the key instant |
| R27 | Drogue form and colour | Two reefed, then open, ribbon canopies. They render tan and grey (ch-drogue20.png) | Two white nylon conical-ribbon drogues [CSM News Reference](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf) | mostly acceptable | Whiten the fabric under dawn light and keep both canopies inside the frame |
| R28 | Main deployment | Pilots at EI+591 s, two reef stages, full by 195:13:12 (ch-pilot to ch-main3.png) | Mains at about 10,000 ft, reefed for about 10 s [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html). Exact time not recorded; the game marks it "Simulation" | acceptable | None |
| R29 | Main canopy look | Three striped ringsails in wide orange-red and white panels (ch-main60.png) | Orange and white striped ringsails [CSM News Reference](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf); 83 ft [NASA Hornet + 3](https://www.nasa.gov/history/50-years-ago-hornet-3-the-recovery-of-apollo-11/) | good | None |
| R30 | Propellant burn-off | Text says ten jets are burning residual propellant. No plume is visible from the tracking view (ch-main60.png) | Residual CM propellant was expended during main descent [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 8.11.2. Ten-jet count is from the handbook the game cites; not rechecked | mostly acceptable | Make the firing jets visible from this view, or cut to a close view |
| R31 | Descent speed | 8.68 m/s at the water | About 8.5 m/s on the mains [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |

### Splashdown, Stable II and uprighting

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R32 | Water contact time | 195:18:35.0 (report.png) | 195:18:35 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm). PAO gave an unofficial 195:18:21 [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R33 | Landing point | About 13.30 N, 169.15 W | 13.30 N, 169.15 W [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm) | good | None |
| R34 | Time of day | Grey-violet twilight, no sun disc (spl-600.png) | 16:50 UT. My calculation puts the sun 2.9 degrees below the horizon. NASA describes a predawn sky [NASA Hornet + 3](https://www.nasa.gov/history/50-years-ago-hornet-3-the-recovery-of-apollo-11/) | good | None |
| R35 | Wind | 18 knots from 060 | 18 knots [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.20; 16 [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm); 17 [AFJ recovery weather](https://www.apollojournals.org/afj/ap11fj/recovery-weather.html); Air Boss said 060 at 15 [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R36 | Sea state | 1.54 m significant height, short chop plus swell | 3 to 5 ft [AFJ recovery weather](https://www.apollojournals.org/afj/ap11fj/recovery-weather.html); 3 ft [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm). The game sits at the top of the range | acceptable | None |
| R37 | Cloud | Broken deck seen from above, base 1,500 ft, 60% (ent-480.png; localWeather.ts) | Six-tenths above 1,500 ft, no rain, 12 miles visibility [AFJ recovery weather](https://www.apollojournals.org/afj/ap11fj/recovery-weather.html) | good | None |
| R38 | Rollover | Wind in the mains pulls Columbia over within about 7 s, before release (spl-8000, spl-11000.png) | The 18-knot wind filled the chutes and immediately rotated the CM to Stable II before release [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.20 | good | None |
| R39 | Stable II float attitude | Most of the heat shield rim and much of the side ride above water (spl-16000, spl-22000.png) | Photo shows a smaller wedge above the surface [KSC-69PC-466](https://apollojournals.org/afj/ap11fj/photos/ground/ksc-69pc-466.jpg). Angle of view differs, so this is a visual judgement | mostly acceptable | Compare waterline with the photo and lower the hull if needed |
| R40 | Dye marker | Green streak drifts from the capsule and fades (spl-16000.png, v-clock.png) | Swim 1 reported dye deployed and trailing; Photo 1 later saw none [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R41 | Uprighting time | Upright in 7 min 33 s on this run (report.png) | 7.6 minutes [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm); upright at 195:26:15 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| R42 | Flotation bags | Three cream spheres with tan straps, two large and one smaller, unequal fill (spl-120000.png) | Two 43-inch bags and one 34-inch [TN D-7081](https://ntrs.nasa.gov/api/citations/19730010171/downloads/19730010171.pdf); pattern matches [S69-21698](https://images.nasa.gov/details/s69-21698) | good | None |
| R43 | Entry scorching on the CM | Even gold cone with regular black streaks all round (spl-view0.png) | One side is pale straw and silver, the other heavily browned and charred [S69-21698](https://images.nasa.gov/details/s69-21698) [S69-21783](https://images.nasa.gov/details/S69-21783) | mostly acceptable | Make the scorching lopsided: charred windward side, pale leeward side with silver remnants |
| R44 | Compressed recovery clock | Clock runs up to 49x while the bags fill, and says so (spl-22000.png) | Game choice | good | None |

### Recovery forces and ending

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R45 | Helicopters | Empty sky and sea. No helicopter exists in src or models (code search) | Swim 1 had the CM in sight before splash and hovered beside it. Air Boss counted three helicopters on scene [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html); Helicopter 53 is in the photo [KSC-69PC-466](https://apollojournals.org/afj/ap11fj/photos/ground/ksc-69pc-466.jpg) | unacceptable | Add at least Helicopter 53 hovering in Stable II, with a second helicopter and rotor sound |
| R46 | Swimmers, sea anchor and collar | None. Flight ends at Stable I | Swimmers followed uprighting; collar inflated 195:32 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | mostly acceptable | Add swimmers and the orange collar, or say on the end screen that recovery is omitted |
| R47 | USS Hornet | Not shown | 13 nmi away [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm); NASA caption says 12 [S69-21783](https://images.nasa.gov/details/S69-21783). It could reasonably be out of sight from the water | acceptable | None |
| R48 | Egress, isolation garments, pickup | Omitted. Only docs/audit/clock.md says so; the player is not told | Hatch opened 195:49, crew aboard ship 196:21 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | mostly acceptable | Add one line to the flight report with these times |
| R49 | Splashdown radio | AI lines only: "We're in the water", "We're upside down" | Real tape exists: "Hello, Hornet. This is Apollo 11", "Apollo 11 at 1,500 feet", "Splashdown! Apollo has splashdown", Stable 2 and Stable 1 calls [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | mostly acceptable | Use the real Hornet, Swim 1, Air Boss and Armstrong clips |
| R50 | Final recovery call | AI "Recovery": "Columbia, this is Recovery. We have you upright. Welcome home." (radio.json:326; spl-42000 run) | No such call. Stations were Hornet, Air Boss, Swim 1 and Photo 1. Photo 1 called Stable 1 [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | unacceptable | Replace with the real Stable 1 exchange |
| R51 | Flight report | Time, loads, landing speed, samples, splash, uprighting (report.png) | 16.19 kg against 21.55 kg returned is explained only in Learn "eva" | mostly acceptable | Add the historical value beside each figure, and note the omitted samples |

### Radio recordings: text and time

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R52 | Launch clips (count, lift, roll, cut, stage, tower, guidance, second, park) | archive.json, each with speaker and GET | Words, speakers and times match [AFJ launch](https://www.apollojournals.org/afj/ap11fj/01launch.html), for example 000:03:17 "Tower's gone" | good | None |
| R53 | TLI and docking clips (tli, restart, escape, extract, contact, detach) | archive.json | Match [AFJ TLI](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html) and [AFJ TD&E](https://www.apollojournals.org/afj/ap11fj/03tde.html) | good | None |
| R54 | Lunar orbit and descent clips (moon, undock, doi, pdi, radar, alarm, goalarm, throttle, approachMoon) | archive.json | Match [AFJ LOI](https://www.apollojournals.org/afj/ap11fj/12day4-loi1.html), [AFJ DOI](https://www.apollojournals.org/afj/ap11fj/17day5-undock-doi.html) and [ALSJ landing](https://www.apollojournals.org/alsj/a11/a11.landing.html) | good | None |
| R55 | Landing clips (terminal to copyBase) | 400 feet, 100 feet, 60 and 30 seconds, contact light, Tranquility Base, "Twan... Tranquility" | Match [ALSJ landing](https://www.apollojournals.org/alsj/a11/a11.landing.html) | good | None |
| R56 | Moonwalk clips | eva to back | Match [ALSJ one small step](https://www.apollojournals.org/alsj/a11/a11.step.html) and [ALSJ closeout](https://www.apollojournals.org/alsj/a11/a11.clsout.html), including 111:15:13 and 111:39:13 | good | None |
| R57 | First-step wording | "one small step for [a] man" | ALSJ also marks the "a" as uncertain [ALSJ one small step](https://www.apollojournals.org/alsj/a11/a11.step.html) | good | None |
| R58 | Ascent, TEI and entry clips (aps, tei, entry, drogues) | archive.json | Text and time match [ALSJ ascent](https://www.apollojournals.org/alsj/a11/a11.launch.html), [AFJ TEI](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html) and [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R59 | Laser reflector clip | A 5.39 s pause is cut out. Disclosed only in docs | Armstrong paused in the sentence [ALSJ closeout](https://www.apollojournals.org/alsj/a11/a11.clsout.html) | acceptable | None |

### Radio recordings: placement

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R60 | "That was a beautiful burn" (Collins) | Plays about 4 s after TEI ignition, with the engine firing behind the Moon (mission.ts:47; rad-tei.png) | Said at 135:36:28, ten minutes after cutoff, to Duke, after contact returned [AFJ TEI](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html) | unacceptable | Queue it at acquisition of signal after the burn |
| R61 | "Roger. Go for DOI" (Aldrin) | Plays at DOI ignition, 101:36:14 (mission.ts:45; live log) | Reply to Duke at 101:18:00, before loss of signal. The burn was behind the Moon [AFJ DOI](https://www.apollojournals.org/afj/ap11fj/17day5-undock-doi.html) | unacceptable | Play at 101:18:00 with Duke's call |
| R62 | "You're Go for LM ejection" (McCandless) | Plays 10 s after Eagle has already left (mission.ts:890; live log 15429 s) | Said at 004:16:45, before ejection at 004:17:03 [AFJ TD&E](https://www.apollojournals.org/afj/ap11fj/03tde.html) [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | unacceptable | Play it about 18 s before release |
| R63 | "You are Go for TLI" (McCandless) | Cue fires at ignition and the next call displaced it. The log showed it undelivered (mission.ts:670) | Said at 002:26:38, 18 minutes before ignition [AFJ TLI](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html) | mostly acceptable | Play during the parking orbit at 002:26:38 |
| R64 | "Guidance has converged" | Fires at T+270 s (mission.ts:930) | 000:03:44, or T+224 s [AFJ launch](https://www.apollojournals.org/afj/ap11fj/01launch.html) | mostly acceptable | Change the trigger to 224 s |
| R65 | Docking latches call | Plays as docking completes | Said at 003:57:12, 33 minutes after docking [AFJ TD&E](https://www.apollojournals.org/afj/ap11fj/03tde.html). It fits the event; the linked GET is shown | acceptable | None |
| R66 | "Go for LOI" | Plays inside the last 30 minutes before LOI (mission.ts:903) | 075:30:46, 19 minutes before LOI [AFJ LOI](https://www.apollojournals.org/afj/ap11fj/12day4-loi1.html) | acceptable | None |
| R67 | Program alarms and fuel calls | Alarm at PDI+317 s, Go at +339 s; 60 and 30 second calls follow the player's fuel | 102:38:26 and 102:38:53 [ALSJ landing](https://www.apollojournals.org/alsj/a11/a11.landing.html) | acceptable | None |
| R68 | "Going over the hill" and "Drogues" | At entry interface and drogue line stretch | 195:03:01 and 195:12:09 [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R69 | Armstrong laugh on the first jump | A laugh from 109:41:53 is reused and labelled "Tape replay". Settings explains it (v-set.png) | He laughed at the hatch exchange, not while jumping [ALSJ one small step](https://www.apollojournals.org/alsj/a11/a11.step.html) | mostly acceptable | Turn it off by default. A real voice is attached to an event where it did not occur |

### Voices, tones and captions

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R70 | AI disclosure | "AI" in orange and "Tape" in green on every caption (rad-tei.png, spl-5600.png). Badge stays with captions off | Deliberate game choice, clearly disclosed | good | None |
| R71 | Labels with authentic voices off | Scripted lines show only "CMP" or "Houston" (missionVoices.ts originLabel). The briefing mentions simulated voices | Game choice, weakly disclosed | mostly acceptable | Label them "Simulated" |
| R72 | Cloned voices | AI crew lines are built from real crew recordings. The listening page compares them | No evidence of consent; the repo says clearances are not established | mostly acceptable | State in Settings that the AI voices imitate the real crew, and settle rights before release |
| R73 | Call sign in scripted lines | "Columbia, Houston" before launch, after TEI and at entry (radio.json:14, 266, 282) | "Columbia, Houston" does not appear in the launch, TLI, TEI or entry pages. Houston said "Apollo 11". Columbia was used while Eagle flew [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) [AFJ DOI](https://www.apollojournals.org/afj/ap11fj/17day5-undock-doi.html) | unacceptable | Say "Apollo 11" except while the LM is flying separately |
| R74 | Pre-launch voice check with Houston | AI Houston: "Loud and clear on all three suits" (radio.json:14) | Launch Control handled the count before liftoff [AFJ launch](https://www.apollojournals.org/afj/ap11fj/01launch.html) | mostly acceptable | Change the role to the spacecraft test conductor at the Cape |
| R75 | Quindar tones | 2,525 and 2,475 Hz, 250 ms, on Houston calls (quindar.ts) | Same frequencies and length [ALSJ Quindar](https://www.apollojournals.org/alsj/quindar.html) | good | None |
| R76 | Tones added to real tape | Added around archive clips; the setting says only "Radio beeps" | Crew mostly did not hear them, and tones were for ground keying [ALSJ Quindar](https://www.apollojournals.org/alsj/quindar.html). My spectrum check found no strong doubled tones | mostly acceptable | Say in Settings that the beeps are added |
| R77 | Learn "intercom" model note | "The voices use local prerecorded synthetic clips... Crew calls are scripted", tones "74 and 72 ms" (controls.ts:635) | False for the default build, which plays NASA tape and 250 ms tones (archive.json, quindar.ts) | unacceptable | Rewrite the note to match the present sound system |

### Mission clock and timeline

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R78 | Clock basis | Range zero 13:32:00 UTC; hours count past 24 (v-clock.png) | 13:32:00 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| R79 | Event times that should match SP-4029 | 46 of 53 entries in missionTime.ts | I compared all 53 by script. These 46 match the published GET exactly [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| R80 | Hatch closure -002:07:11 | Marked "Flight record" | Launch Control reported hatch closing at T-2 h 7 min [AFJ launch](https://www.apollojournals.org/afj/ap11fj/01launch.html) | good | None |
| R81 | Release MESA 109:21:09; One small step 109:24:23 | Marked "Flight record" | Both are ALSJ transcript times [ALSJ one small step](https://www.apollojournals.org/alsj/a11/a11.step.html) | good | None |
| R82 | Ingress, final count, begin egress, main parachutes | Marked "Simulation" in the picker | Estimates. Armstrong was logged over the sill before T-2:34:44 [AFJ launch](https://www.apollojournals.org/afj/ap11fj/01launch.html) | good | None |
| R83 | CSM separation from the S-IVB | Panels release at 003:17:04.6 (transfer.ts GET.csm) | SP-4029 has separation at 003:15:23 and the burn at 003:17:04.6 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm). The Mission Report lists 3:17:04.6 as separation [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) | acceptable | None |
| R84 | EVA start missing | No marker for hatch open at 109:07:33, nor for the plaque or the President's call | 109:07:33, 109:52:40, 110:16:30 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | mostly acceptable | Add these three markers |
| R85 | End marker label | Slider ends "24 Jul - Recovery" at uprighting | Crew reached the ship at 196:21 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | mostly acceptable | Relabel the end "Upright" |

### Interface text

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R86 | Chapter names | Eleven chapters. LM-5 and CM-107 are right | "Reentry" clashes with "Atmospheric entry" and with Apollo usage of "entry" [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.19 | mostly acceptable | Rename to "Entry" |
| R87 | Chapter 4 wording | "Turn Columbia around and recover Eagle" | Eagle was extracted; "recover" was used for the ocean [AFJ TD&E](https://www.apollojournals.org/afj/ap11fj/03tde.html) | mostly acceptable | Use "extract Eagle" |
| R88 | Flight manual | Player arms every staging and cutoff | The Saturn flew its own sequence. Learn "staging" says the game simplifies who commands it | mostly acceptable | Put that sentence in the manual |
| R89 | Briefing claim | "recreate Apollo 11 as closely as possible" (briefings.ts:47) | The same screen does not mention fictional crew, selectable flag or compressed moonwalk | mostly acceptable | Add one sentence listing these choices |
| R90 | HUD units | Metres, km and m/s throughout | Crew calls were in feet, ft/s and nautical miles [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) [ALSJ landing](https://www.apollojournals.org/alsj/a11/a11.landing.html) | mostly acceptable | Add a units switch, or explain the choice in Settings |
| R91 | HUD phase and flotation labels | "Stable II", "Stable I", "LM RCS", "SPS" | Terms match crew and recovery usage [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R92 | Fictional commander | "You fly as commander" beside "Tape - Armstrong". Learn "eva" says "an original commander" (surface.ts:398) | Armstrong, Collins and Aldrin flew. A deliberate choice, hard to find | mostly acceptable | State it in the briefing and manual |
| R93 | Mission flag and country code | Picker changes flag, "USA" to "GBR" and the hull title (v-gb.png; markings.ts). Dialog has no note (ui-flags.png) | Apollo 11 carried US markings. Learn "saturn-v" and "flag" say so | mostly acceptable | Add "Apollo 11 flew US markings" to the picker |
| R94 | Difficulty levels | Easy, Medium and Hard described on the menu | Deliberate choice, clear | good | None |
| R95 | Settings text | Sound, AI voices, auto play, offline (v-set.png) | Clear apart from the notes above | good | None |

### Learn articles: entry

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R96 | trans-earth-injection, photo caption | "The near side of the Moon" for AS11-44-6667 (entry.ts:56; v-learn-tei.png) | Mare Crisium, near the Moon's eastern edge from Earth, is left of centre [ALSJ images](https://www.apollojournals.org/alsj/a11/images11.html). Much of the disc is therefore far side | unacceptable | Caption it "The Moon after departure, with Mare Crisium left of centre. The right side cannot be seen from Earth" |
| R97 | midcourse-correction, entry-interface | One 4.8 ft/s burn; EI at 400,000 ft | Match [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.19 and [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm) | good | None |
| R98 | plasma, blackout, entry-guidance | Collins' colours, 17 to 231 s, P63-64-65-67 | Match [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R99 | skip, loads | Storms, two peaks, recorder failed | Match [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.19 and 7.5 | good | None |
| R100 | cm-jets | One yaw jet weak on automatic, worked on direct | Match [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) section 8 and [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R101 | apex-cover, baroswitch, drogue, pilot-chute, reefing, main-chute | 24,000 ft cover, 1.6 s to drogues, 10,000 ft mains | Match [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) and [NASA Hornet + 3](https://www.nasa.gov/history/50-years-ago-hornet-3-the-recovery-of-apollo-11/) | good | None |
| R102 | bag, uprighting, dye | 43 and 34 inch bags, under eight minutes, early dye later unseen | Match [TN D-7081](https://ntrs.nasa.gov/api/citations/19730010171/downloads/19730010171.pdf), [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) 4.20 and [AFJ day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html) | good | None |
| R103 | pacific | "about twelve nautical miles from USS Hornet" (entry.ts:475) | 13 nmi [SP-4029 recovery data](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-40_Entry_Splashdown_and_Recovery.htm); NASA photo caption says 12 [S69-21783](https://images.nasa.gov/details/S69-21783) | acceptable | None |
| R104 | avcoat, heat-shield, lift, bank, air-data, terminal-speed | Formulae with stated model limits | Physics is consistent. Cited NASA technical notes not reopened | acceptable | None |
| R105 | riser, beacon, recovery-deck, wave, spray | Hardware and water notes | Read; no error found. Most details not rechecked at source | acceptable | None |

### Learn articles: wider sample

| ID | Detail | What the game shows (where) | What happened (source URL) | Rating | Change needed |
|---|---|---|---|---|---|
| R106 | countdown, max-q, sound-barrier, s-ic | -8.9, -6.4 and -1.6 s; max q 83 s; Mach 1 66.3 s; cutoff 135.2 and 161.63 s | Match [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| R107 | s-ii, s-ii-interstage, escape-tower, s-ivb | 460.62 s, 549.00 to 552.20 s, 197.9 s, restart 9,856.2 s | Match [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| R108 | white-room, access-arm | Armstrong left, Collins right, Aldrin centre and last | Boarding order matches [AFJ launch](https://www.apollojournals.org/afj/ap11fj/01launch.html) | good | None |
| R109 | tli, capture, doi, rendezvous | Burn starts and durations | TLI, LOI 357.53 s and DOI 30 s match [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) | good | None |
| R110 | weather | Cloud six-tenths above 1,500 ft, 12 miles, 17 knots | Match [AFJ recovery weather](https://www.apollojournals.org/afj/ap11fj/recovery-weather.html) | good | None |
| R111 | lm-alarm, lm-programs | Five alarms at PDI+317, 357, 553, 578 and 593 s | Match [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) within a second | good | None |
| R112 | plss | 2,170 and 2,982 Btu over 146 minutes | Match [Mission Report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) table 12-II | good | None |
| R113 | eva, footprint, mesa | Hatch open 109:07:33; boot down 109:24:17; MESA 109:21:09 and 109:21:18 | Match [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) and [ALSJ one small step](https://www.apollojournals.org/alsj/a11/a11.step.html) | good | None |
| R114 | solar-wind, retroreflector, core, seismometer | 77 minutes; 100 prisms; two cores; 21 days | 77 minutes agrees with 110:03:20 to 111:20 [SP-4029 timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm). Other figures not rechecked | acceptable | None |
| R115 | gravity, intercom photo, cabin hatch photo | AS11-36-5385, 37-5528, 40-5862 captions | Captions match [ALSJ images](https://www.apollojournals.org/alsj/a11/images11.html) | good | None |

### Not checked

- I did not listen to any audio. Clip text, speaker and time were compared with the transcripts only. Voice identity, cut points, music, splash and compressor sounds are unheard.
- Chrome ran headless at 1280 x 800 on Easy. Medium, Hard, touch and phone layouts were not run.
- Entry views were captured by stepping the game to chosen times, so camera movement and adaptive pacing through entry were not watched in real time. The splashdown was played in real time.
- The cockpit view out of the window during peak plasma was seen only in part. The Stable II cockpit view was seen for a few seconds.
- The chase camera was seen only after uprighting.
- The flight manual, flight briefing, moonwalk briefing and most Learn articles were read in source, not on screen.
- The colour of the aft heat shield before entry (rust brown in the game) was not verified against a photograph.
- Figures in the Learn articles that come from NASA technical notes, the press kit and the AS-506 evaluation were not reopened, except where a source is linked above.
- Photo captions were checked for about 23 images through NASA or ALSJ records. The rest were not.
- The voice comparison page (listen.html) was not opened.
- Shadow, sunrise and twilight statements rest on my own solar position calculation.
