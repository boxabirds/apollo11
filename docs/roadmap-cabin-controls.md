# Hard mode: fly the cabin controls

Roadmap for row 5q of [the plan](plan.md#hard-mode-fly-the-cabin-controls). Written 17 December 2026 from the owner's request: “in advanced (the Hard level), I'd like the challenge to actually use the controls in the cabins. That will require some guidance though; big job. Might need a split screen so you can admire progress from an external view.” Nothing here is built. The order is sequence and dependency only.

## The challenge

In Hard, each job the player owns is done with the real controls in the cabin, in the order of the real checklist for that job: switches and their guard covers, circuit breakers, rotary knobs and thumbwheels, the DSKY keys with verbs and nouns, the hand controllers, and in Eagle the engine arm and start, the ACA and TTCA, the abort guidance, the landing radar and the propellant valves. The game checks the result against the real procedure, line by line. The crew does the lines that the record gives to someone else, reads the challenge for the player's lines, and helps when asked. A control set wrong has its real effect on the flight model, and the crew says what it cost.

Easy and Medium keep the jobs they have now. The same switches move in the cabin when the crew does the work, so every level shows the real controls in use.

## What exists today

| Area | What is there | What is missing for this work |
| --- | --- | --- |
| Columbia's main display console | Panels 1, 2 and 3 traced from the [Apollo Operations Handbook, figure 3-1](https://www.apollojournals.org/afj/aoh/aoh-v1-3-cont-disp.pdf) (`models/console-layout.json`, `models/console.mjs`): 204 switches with their legends, 10 rotary knobs, 9 thumbwheels, 73 lamps, 16 dials, 15 tapes, two attitude balls and the DSKY. Lamps, meters, tapes, balls and DSKY digits follow the flight (`panelReadings` in `src/world/cabin.ts`). | Every lever is drawn in one fixed position from the layout. Only six switches have an id (the fuel cell main bus switches FC A1 to B3), and only those follow the game, through the Systems dialog. No other panel is modelled: no circuit breaker panel, no lower equipment bay. Main Bus Tie and TVC Servo Power, named in the LOI checklist below, are not on panels 1 to 3. The DSKY keys do nothing. |
| Columbia's hand controllers | Two armrests with a block and a red button each (`armrests` in `models/cabin.mjs`). | No rotation or translation controller that can be grasped or moved. |
| Eagle's panels | A schematic in `models/lm-layout.json`: 64 switches in 12 rows and 24 caution lamps, with generic labels such as LIGHTS, BAT 1 and AUDIO. Tapes, needles, DSKY digits (V06 N63, N64, N60, and V05 N09 for the 1202 and 1201 alarms), the low-level light and the landing point designator follow the flight (`lmReadings` in `src/world/lmCabin.ts`). | The panels are not the real ones. Every LM job needs them rebuilt from the [LM handbook](https://web.mit.edu/digitalapollo/Documents/Chapter8/lemhandbook.pdf#page=23) and the [LM Operations Handbook](https://www.ibiblio.org/apollo/Documents/aoh_lm-6_vol1.pdf) first. |
| Eagle's hand controllers | ACA and TTCA at both stations with linkages and gloves, checked over 5,052 arm poses ([audit](audit/lm-controls.md)). They follow the player's input. | Yaw and the override switches are not modelled ([audit](audit/lm-controls.md)). The rate of descent switch works as a function (W and S in P66) but is not a control in the cabin. |
| Picking a control | Learn's GPU picker (`src/gpu/picker.ts`) and `src/learn/controlHits.ts` turn a click on either cabin into one of 43 Learn topics, such as `sps-controls`. | It names a group, not a switch. It reads back from the GPU, so the answer arrives late, and it loads only with Learn. |
| How the player flies | Abstract inputs. Enter confirms the step (`Mission.act` and `proceed` set `s.order`, the player's go-ahead, which the sequencer then carries out at the right time). The seven `sequenced` phases (three stagings, parking orbit, both coasts, lunar orbit) wait for that order; in Hard an order before the last 15 s of a staging window ends the flight. The liftoff from the Moon is three keys, A, S and Enter, for Abort Stage, Engine Arm and Proceed (`Mission.arm`). The 14 jobs and who owns them at each level are in `src/ui/control.ts`; the four hand-timed tasks in `src/flight/handsOn.ts`. | No job goes through a cabin control. Hard today means fewer hints, no assisted docking, P66 by hand from the final approach, and nobody covering a missed cutoff. |
| Views | One camera per frame. V switches between the exterior (mode 0) and the cabin (mode 2); C cycles views. In the cabin the exterior is drawn through the windows in the same pass (`Frame.outside`). The director and the elastic leash are in `src/world/cockpit.ts`, `leash.ts` and `tension.ts`. | No second live view on screen. A split screen is a second full scene render each frame. |
| Automation | No MCP server or API. With `?diagnostics` the page exposes `window.flight`, `world`, `r`, `hud` and `leash`, which the Playwright checks in `scripts/` drive. | No way to set a switch or key the DSKY from a script. |
| Sources in the repo | Apollo Operations Handbook vol. 1 (controls and displays, RCS, crew), CSM News Reference, LM handbook, LM Operations Handbook, [Apollo 11 LM Systems Activation Checklist](https://www.ibiblio.org/apollo/Documents/Apollo_11_LM_Systems_Activation_Checklist.pdf), [Luminary 1A users' guide](https://www.ibiblio.org/apollo/Documents/CherryEyles-UsersGuideToLuminary1A_text.pdf), the [Flight Plan](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/a11final-fltpln.pdf) and the Flight and Lunar Surface Journals. | The CSM Operations Checklist and G&C Checklist are not linked anywhere in the repo. No guidance computer is emulated: DSKY digits are computed from the game state. |

## Phases

Each phase lists what it needs before it can start. **Decision** marks a phase that waits for the owner; the decisions are written out under [Decisions](#decisions). Under the plan's current rule, new features wait until the full flights of step 4 pass, so H1 starts after that unless the owner says otherwise.

### H0. Decisions — needs: nothing. **Decision.**

D1 to D6 below. H1 and H2 can start once D1 and D5 are settled. H5 waits for D4, H6 for D2 and D3.

### H1. Control model — needs: H0 (D1, D5).

- A cabin state for each spacecraft: every control by id, with its position. Ids from the panel and the handbook legend, for example `cm.p1.sps-gimbal-motors.pitch1`. Positions as the hardware has them: two- and three-position toggles, momentary switches that spring back, guard covers that must be lifted first, rotary knobs, thumbwheels, circuit breakers in or out, push buttons, and the DSKY's keys and registers.
- The cabin state is mission state. It goes into saves, checkpoints and the seek snapshots and must come back exact after a seek (the owner's scrubbing policy). Old saves load with the switches as the crew had them at that time.
- Each control does what it did, through the existing models, not through a scripted outcome: power and buses through `power.ts`, the SPS through the burn model, jets through `cmControl.ts` and the docking model, stage and parachute events through the existing sequencer. A control whose function the model does not have yet is marked inert and says so in its tooltip. Each function cites the handbook section it comes from.
- Mistakes are causes, not penalties: an engine that is not enabled does not start; a gimbal with no motor does not steer. Where the effect would be invisible or take hours, the crew says what it means.
- The levers in the cabin are drawn from this state, so the switch positions on screen are the real state at every level.
- Columbia's rotation and translation hand controllers modelled as movable grips, mapped to the existing jet inputs.

### H2. Interaction layer — needs: H1 ids.

- Picking a single control: a ray from the pointer against the known panel plane and the layout table, done on the CPU in the same frame. The GPU picker stays for Learn.
- Highlight: the hovered or focused control glows in 3D. Orange only for a control that is the player's now (who has control); grey for the crew's.
- Focus ring for the keyboard: arrow keys move between neighbouring controls on the panel, Enter operates, a modifier picks the other position of a three-position switch, one key jumps to the control of the current step. Tab stays with presentation mode and Space with pause (D6).
- Tooltip: the legend as printed, what the control does in one sentence, its position now, and a link to the Learn article. Text from the handbook and Learn's 43 control topics.
- Touch: tap to select, a large on-screen chooser for the positions, a second tap to operate; a drag still turns the head. The legends are a few millimetres high, so a selected control brings the head close to its panel (a glide, not a cut).
- Look at: a request to see a control turns the head to it with a 3D glide within the helmet and couch limits that `lmParallax` and the cabin clamp already set.

### H3. Automation path and the crew's hands — needs: H1.

- One function sets a control, used by the player's input, by the crew, by Auto play, by Present and by the scripts: for example `flight.cabin.set(id, position)` and `flight.cabin.key('PRO')` under `?diagnostics`. The UI goes through the same call after picking.
- In Easy, Medium, Auto play and Present the crew sets the controls of each job at the recorded times, so the cabin shows them being set.
- The crew's hand reaches the control for each line they do. The rules allow careful hand-posed arm movement: contact within the existing tolerances, joints inside `armature.ts`, timing from the Journal, checked as 10 frames per second strips.

### H4. Guidance — needs: H1, H2, H3; D2 and D3 for timed steps.

- A checklist card in the style of the flight data file: its title and page (for example Operations Checklist F5-3), the lines before and after, the current line in full in the real wording, who does it, and what the result should be (switch down at AUTO; needles to zero; DSKY flashes 99).
- The target control is highlighted in the cabin. If it is out of view, an arrow at the edge points to it (the arrow of `subjectArrow.ts`).
- Challenge and response: a crewman reads the line, from the tape where it exists, otherwise as labelled AI guidance; the player acts; the crewman confirms.
- Help levels, changed by how the player is doing and never by a timer: 1, card, highlight and head turn; 2, card, and the highlight only after a wrong control or when asked; 3, card only. Good runs move down a level, mistakes move up, and the player can set it.
- Show me: the crewman whose line it is does it while the view watches his glove. The line counts as the crew's in the result.
- Mistakes: the wrong control is allowed and has its effect. The crewman catches it as the real cross-check did, says what it costs, and the player can put it back while that still helps. Guarded and pyrotechnic switches cannot be undone, which the tooltip says before the guard is lifted.
- The game waits for the player except where history cannot wait (D2). No countdowns.
- The result at the end of the job: lines done by you, by the crew, and mistakes with their cost.
- Each job's checklist is a data file: each line with its control, expected position, who does it, and its source (document and page, or GET in the Journal). A test compares the file with the source text kept beside it.

### H5. Split screen — needs: D4. Can run beside H1 to H4.

- Two live views: the cabin and the exterior. Layout for landscape (side by side) and portrait (stacked), with sizes from D4.
- The cabin is primary during a checklist. The player can swap which view is larger; the panes resize and both cameras move on without a jump.
- Opening it is a 3D move: the cabin view shrinks into its pane while the exterior camera leaves through the nearest window (the existing window flights) and settles on the spacecraft. Closing is the reverse. No cuts.
- The director owns the exterior pane and frames what the player's last switch did: the bell moving to its trim angle, the probe extending, a jet firing. The player can borrow either pane on the usual elastic leash. In the cabin pane the player holds the head through a checklist line; the director only offers the look-at glide.
- Rendering: the second view at lower resolution or lower rate, sharing what it can (shadow maps, cloud solve, terrain streaming). Measured against D4's budget.
- `scripts/check-cuts.mjs` extended to both panes, for opening, closing and swapping.

### H6. First vertical slice: lunar orbit insertion — needs: H1 to H4, D1 to D3; H5 for the exterior pane.

The first SPS burn into lunar orbit, from the Operations Checklist page F5-3 to the residuals. See [the slice](#first-slice-lunar-orbit-insertion). Done when a player in Hard can do the whole job with keyboard, mouse or touch at each help level, the crew can do any line on request, the flight checks pass with the crew doing it in Auto play, and the owner has played it.

### H7. Playtest and tune — needs: H6.

Line count, wording, help levels, how mistakes feel. Settle what the D2 waiting point feels like in play. Only then copy the pattern.

### H8. The rest of Columbia — needs: H7; more panels for some jobs.

The other Columbia jobs in flight order (catalogue below). Modelling the panels outside 1 to 3 that those jobs need, the circuit breaker panels first.

### H9. Eagle — needs: H7 and the LM panel rebuild, which can start after H1.

- Rebuild Eagle's panels from the LM handbook and LM Operations Handbook figures, as Columbia's were from the AOH. This is the largest single dependency of the LM jobs.
- Then the LM jobs: activation, undocking, descent orbit insertion, powered descent, landing, post-landing safing, liftoff and rendezvous.

### H10. The computer — needs: D3; grows with each job.

The verbs, nouns and programs each job uses, or an emulated guidance computer if D3 chooses it.

### Through every phase: tests, accessibility, performance

- **Tests.** Unit tests for each control's effect, the checklist engine (order, checking, recovery from mistakes), and the cabin state through save, checkpoint and seek. A keyboard test for each job that walks the focus to every target control by key events alone. Each job tested twice: through the UI (Playwright: pointer on the projected control, keyboard, touch emulation) and through the automation call. Auto play and `check-flight.mjs` keep flying the whole mission at every level. `check-cuts.mjs` for the split screen.
- **Accessibility.** Every job finishable by keyboard alone. The card is HTML: readable by a screen reader, with each new line announced. Colour is never the only cue: positions are also in words. Reduced motion shortens the head glides and pane moves. Help level 1 is always available. Nothing depends on fast reactions except the moments history fixes (D2), and those say so beforehand.
- **Performance.** Picking and highlight cost nothing measurable per frame and allocate nothing per frame. The split screen is measured on the M5 Max and on a slower machine at the scenes that are already the heaviest (launch, entry), against D4's numbers. Phones are still unmeasured for the game as a whole (row 5).

## First slice: lunar orbit insertion

Why this job: Columbia's panels are traced from the handbook and nearly every control in the record of this burn is on them; the [Flight Journal for LOI-1](https://apollojournals.org/afj/ap11fj/12day4-loi1.html) gives the switch calls line by line with times; the game already models the burn and the cost of a bad cutoff ([flight audit](audit/flight.md#tasks-timed-or-flown-by-hand)). The two jobs first suggested are weaker. The burn for the Moon was the Saturn's own computer, and the game's own text says the crew watched; the cabin has little more than the XLUNAR INJECT/SAFE switch to show. Powered descent needs Eagle's real panels, which do not exist yet (H9).

Lines from the Journal, read for this roadmap (times are GET; all on panels 1 to 3 unless marked):

| GET | Line on the tape | Who |
| --- | --- | --- |
| 075:40:51 | Commentary: the crew are on Operations Checklist page F5-3, P40, the SPS thrusting program | — |
| 075:41:39 | Main Bus Tie A, On (not on panels 1 to 3) | Aldrin |
| 075:41:46 | TVC Gimbal Drive, Pitch and Yaw, Auto | Collins |
| 075:42:08 | TVC Servo Power 1 to AC 1, 2 to AC 2 (not on panels 1 to 3) | Aldrin |
| 075:42:20 | Translational Control Power, On | Aldrin |
| 075:42:27 | Rotation Control Power, Normal, number 2, to AC | Aldrin |
| 075:42:47 | Rotation Hand Controller number 2, Armed | Aldrin |
| 075:44:41 | Gimbal motors Pitch 1, Yaw 1 (momentary switches start the primary motors) | Collins |
| 075:44:52 | Translation hand controller clockwise check | Aldrin, Collins |
| 075:45:09 | Secondary TVC check: Gimbal Motors Pitch 2, Yaw 2, On | Collins |
| 075:45:24 | Set GPI trim: plus 1.0, minus 0.2 | Collins, Armstrong |
| 075:45:31 | Verify MTVC; THC neutral; GPI back to zero | Collins, Armstrong |
| 075:45:48 | Rotation Control Power, Normal, number 2, to AC/DC | Collins |
| 075:45:54 | Spacecraft Control, CMC, verify | Collins, Armstrong |
| 075:46:02 | BMAG Mode, three, to Att 1/Rate 2 | Collins |
| 075:46:22 | DSKY: accept with Proceed | Collins, Armstrong |
| 075:46:48 | Rotational Control Power, Direct, two, to Main A/Main B | Collins |
| 075:46:56 | SPS Helium Valves verified Auto; Limit Cycle, Off | Collins |
| 075:47:03 | FDAI scale 50/15 | Collins |
| 075:47:56 | Translation and rotation controllers, Armed | Aldrin |
| 075:48:22 | EMS set up verified; 075:49:14 DSKY blank at 35 s, EMS Mode Normal | Aldrin, Armstrong |
| 075:49:45 | 99 flashes at 5 s; Proceed | Collins, Armstrong |
| 075:49:51 | Ignition on bank A; bank B brought in by hand (Delta-V Thrust switches) | Collins |
| 075:55:34 | “Shutdown, I'll get both Delta-V Thrust, Normal switches, Off” | Collins |
| 075:55:49 | Shutdown after 6 min 2 s; ball valves closed | Armstrong, Aldrin |
| 075:55:56 | Gimbal motors Pitch 1, Yaw 1, Pitch 2, Yaw 2, Off | Collins |
| 075:56:05 | TVC Servo Power 1 and 2, Off; Main Bus Tie, Off (not on panels 1 to 3) | Collins |
| 075:56:17 | Noun 85 residuals: minus 1, minus 1, plus 1; not trimmed; EMS shows minus 6.8 | Aldrin, Collins |
| 075:57 | Rotation Control Power Direct two Off; gimbal circuit breakers open; Verb 82; P00 | crew |

Still to extract before H6: the checklist pages F5-3 and F5-4 and Flight Plan page 3-46a, the exact DSKY sequence for P40 (the page names only the 99 flash, Proceed and Noun 85), and the handbook's description of what each of these controls does. The player's lines would be the ones the tape gives to Collins; the crew keeps Aldrin's and Armstrong's and every line off panels 1 to 3.

### What the player sees

Columbia coasts towards the Moon with the engine already turned into the direction of travel. The label says “Lunar orbit insertion is next. You'll set up the engine.” When the crew says “You have control”, the picture parts: the cabin slides into the larger pane, and in the smaller one the camera leaves through the left window, swings round and settles on the service module's engine bell with the grey Moon beyond.

A card appears at the bottom: “Operations Checklist F5-3 · P40 SPS thrusting”. Its first line for the player reads TVC GMBL DRIVE PITCH, YAW, AUTO. Two levers on the left of panel 1 glow orange, and at the first help level the head turns towards them. Hovering shows each name and what it does. The player clicks each lever down. Collins's voice reads the line, the card ticks it and moves to the gimbal motors. When the player sets the trim thumbwheels to plus 1.0 and minus 0.2, the bell in the outside pane tips to that angle and comes back as the trim returns to zero.

The player works through the lines while the crew calls theirs and their hands do them. At the DSKY a display flashes and the player presses PRO. Thirty-five seconds before ignition the DSKY goes blank. At five seconds 99 flashes; the player presses PRO again. The engine lights on bank A, the outside pane fills with the flame, and the player brings in bank B with the second Delta-V Thrust switch. For six minutes the ΔV counter on the EMS runs down while the Moon turns past below. At shutdown the player throws both Delta-V Thrust switches off and switches off the four gimbal motors as Aldrin answers each one. The residuals come up on the DSKY, and Collins decides not to trim them, as he did. The card lists what the player did, what the crew did and any mistake with its cost, the crew says “I have control”, and the two panes close back into one view.

What the outside pane shows follows the handbook once it has been read; the bell's movement with the trim is still to be checked there. A mistake, as an example: leave a Delta-V Thrust switch off and the engine stays dark at ignition time. Aldrin says so; the player can still throw it, and the burn starts late, with its effect on the orbit shown as today. This depends on how the handbook describes the switch, which is still to be read.

## Catalogue of jobs, in flight order

The game job is from `src/ui/control.ts`. “Panels” says whether the controls are on a modelled panel. Lines marked *to extract* have not been read for this roadmap and need the source opened first.

| # | Job | What the game does now | Real controls to model | Panels | Sources |
| --- | --- | --- | --- | --- | --- |
| 1 | Launch readiness | Fuel cells on in Systems | Fuel cell main bus switches (the six with ids today); the rest of the prelaunch configuration *to extract* | Panel 3 | [AOH figure 3-1](https://www.apollojournals.org/afj/aoh/aoh-v1-3-cont-disp.pdf), [Flight Journal, launch](https://www.apollojournals.org/afj/ap11fj/01launch.html) |
| 2 | Staging | Arm each separation (a game simplification, says the manual) | The Saturn sequenced itself. Backup and monitoring controls on panel 2: LV STAGE, EDS AUTO, LV RATES AUTO, ABORT SYSTEM. Which the crew moved, and when, *to extract* | Panel 2 | Flight Journal, launch; [AS-506 evaluation](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf) |
| 3 | The burn for the Moon | Steer the pitch programme (a game task) | The Saturn's own computer. XLUNAR INJECT/SAFE on panel 2. The crew's part *to extract* | Panel 2 | [Flight Journal, Earth orbit and TLI](https://www.apollojournals.org/afj/ap11fj/02earth-orbit-tli.html) |
| 4 | Transposition, docking, extraction | Fly the approach on the jets | CSM/LV separation, DOCKING PROBE, SIVB/LM SEP on panel 2; the hand controllers. Sequence *to extract* | Panel 2; hand controllers missing | [Flight Journal, TD&E](https://www.apollojournals.org/afj/ap11fj/03tde.html) |
| 5 | Course correction outward | Approve | P30 and P40 or a jet burn, *to extract* | Panels 1 to 3 | [Flight Journal, midcourse](https://www.apollojournals.org/afj/ap11fj/05day2-mcc.html) |
| 6 | Lunar orbit insertion | Stop the engine (hand-timed) | As in the slice | Panels 1 to 3, three lines off them | [Flight Journal, LOI-1](https://apollojournals.org/afj/ap11fj/12day4-loi1.html) |
| 7 | Second lunar orbit burn | Approve | Same family as LOI-1, *to extract* | Panels 1 to 3 | Flight Journal, day 4 |
| 8 | Eagle's activation and undocking | Approve | LM Systems Activation Checklist | LM panels to rebuild | [Activation checklist](https://www.ibiblio.org/apollo/Documents/Apollo_11_LM_Systems_Activation_Checklist.pdf), [Flight Journal, undocking](https://www.apollojournals.org/afj/ap11fj/17day5-undock-doi.html) |
| 9 | Descent orbit insertion and powered descent | Approve, then the crew flies | Descent engine arm and start, landing radar, DSKY for P63 and the alarms (V05 N09 is in the game), *to extract* | LM panels to rebuild | [Luminary 1A guide](https://www.ibiblio.org/apollo/Documents/CherryEyles-UsersGuideToLuminary1A_text.pdf), [Lunar Surface Journal, landing](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html) |
| 10 | The landing | P64 and P66 by keys | ACA (exists), TTCA (exists), the landing point designator (exists), rate of descent switch and engine stop *to extract* | ACA, TTCA and sight exist; panels to rebuild | Landing journal; [TN D-7884](https://ntrs.nasa.gov/api/citations/19750010202/downloads/19750010202.pdf) |
| 11 | Post-landing safing | The crew | *To extract* | LM panels to rebuild | [Post-landing journal](https://apollojournals.org/alsj/a11/a11.postland.html) |
| 12 | Liftoff | A, S and Enter for Abort Stage, Engine Arm, Proceed | The same three controls in the cabin (Armstrong at 124:21:15, quoted in `handsOn.ts`) | LM panels to rebuild | [Lunar Surface Journal, launch](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.launch.html) |
| 13 | Docking with Eagle | Fly Columbia on its jets | Columbia's hand controllers and the jet switches, *to extract* | Panels 1 to 3; hand controllers missing | [Flight Journal, rendezvous](https://apollojournals.org/afj/ap11fj/19day6-rendezvs-dock.html) |
| 14 | The burn home | Stop the engine (hand-timed) | Same family as LOI-1; Collins threw the Delta-V Thrust switches in the same second as the computer (135:26:16, [flight audit](audit/flight.md)) | Panels 1 to 3 | [Flight Journal, TEI](https://www.apollojournals.org/afj/ap11fj/21day6-tei.html) |
| 15 | Course correction home | Approve | *To extract* | Panels 1 to 3 | Flight Journal, day 8 |
| 16 | Service module off, heat shield forward | Turn with A and D, Enter | CM/SM SEP on panel 2, the rotation hand controller, EMS ENTRY mode, *to extract* | Panels 1 and 2; hand controller missing | [Flight Journal, entry](https://apollojournals.org/afj/ap11fj/27day9-entry.html) |
| 17 | Parachutes | Arm drogues and mains | ELS and its logic on panel 1, *to extract* | Panel 1 | Flight Journal, entry |
| 18 | Splashdown | Release mains, start the compressors | MAIN RELEASE on panel 2; the uprighting compressors are not on panels 1 to 3 | Panel 2, more needed | Flight Journal, entry; [mission report 4.20](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) |

## Decisions

### D1. Which job is the first slice

**Problem.** The two suggested first jobs barely use the cabin or cannot yet. The burn for the Moon was flown by the Saturn's computer; panel 2 offers XLUNAR INJECT/SAFE and little else. Powered descent needs Eagle's panels, and today's are a 64-switch schematic with generic labels. Columbia's panels 1 to 3 are traced from the handbook with 204 switches, and the Journal records the LOI-1 switch calls one by one with times; three of its lines (Main Bus Tie, TVC Servo Power, the gimbal circuit breakers) are off those panels.

**Solution.** The first slice is LOI-1, from checklist page F5-3 to the residuals. The crew does the three off-panel lines and says so.

**Action.**
1. Approve LOI-1 as the slice. *Needs your decision.*
2. Approve the crew doing the off-panel lines in the slice, until those panels are modelled. *Needs your decision.*
3. Extract checklist pages F5-3 and F5-4, Flight Plan 3-46a and the handbook's SPS controls section into the slice's data file. *I or a helper do this on approval.*

### D2. What happens when the player is slow before a burn

**Problem.** Ignition time is set by orbital mechanics. The agreed rule is that the game waits and never counts down. The Journal's record of switch calls for LOI-1 starts at 075:30:55, 19 minutes before ignition at 075:49:51, and has about 30 lines; a new player at help level 3 may not finish in time. Today Hard has nobody covering a missed cutoff.

**Solution.** Two choices. (a) The mission clock waits at a set point before ignition until the preparation lines are done, then runs the last stretch at 1× as history did: DSKY blank at 35 s, 99 at 5 s. (b) Hard is real time throughout: if the player is not ready, the computer's 99 waits, the burn is late, and the orbit pays for it, as it does now for a late cutoff.

**Action.**
1. Choose (a), (b), or (a) at help levels 1 and 2 and (b) at level 3. *Needs your decision.*
2. If (a), say where the wait point is: I will not invent the number. A natural candidate is before the 35-second blank. *Needs your decision.*

### D3. How real the computer is

**Problem.** The slice needs at least P40 with its Proceed, the 99 flash, Noun 85, Verb 82 and P00. Today both DSKYs show digits computed from the game state and the keys do nothing. Emulating the real flight software would be the physical cause rather than a script, but it would have to be wired to the game's platform, engine and jets, survive seeks, saves and time acceleration, and be checked against the flight. Whether a suitable emulation of the Apollo 11 programs exists and can run in the browser has not been checked for this roadmap.

**Solution.** For the slice, a scripted subset per job: the verbs, nouns and programs that job uses, with the same keys and displays, and a polite refusal for any other entry. Decide on emulation after the slice, with a separate feasibility check.

**Action.**
1. Approve the scripted subset for the slice. *Needs your decision.*
2. A feasibility check of emulating the guidance computer, to report what it would take. *Needs your decision on whether to spend effort on it.*

### D4. The split screen: layout and budget

**Problem.** The renderer draws one camera per frame. A second live view means a second scene render. The launch already takes up to 1.3 times its old frame time on an M5 Max, and 1.48 in the chase view at 12 s (row 4k); phones are unmeasured.

**Solution.** In a cabin job the cabin view is primary and the exterior is a smaller live pane drawn at lower resolution, directed as described in H5. The player can swap the two.

**Action.**
1. Choose the landscape layout: side by side, about two thirds and one third, or an inset in a corner. *Needs your decision.*
2. Choose the portrait layout: stacked with the cabin on top, or the exterior as a strip. *Needs your decision.*
3. Set the budget: the largest frame time increase allowed with the split screen open, and the smallest acceptable resolution for the small pane. I will not invent these numbers. *Needs your decision.*
4. Whether the split screen is offered outside Hard cabin jobs, for example as a view option anywhere. *Needs your decision.*
5. Prototype both layouts and measure them against the budget. *I do this on approval.*

### D5. What Hard means while the catalogue is incomplete

**Problem.** The 18 jobs will not all have cabin checklists for a long time; Eagle's need the panels rebuilt first. Meanwhile Hard would mix cabin jobs with today's abstract keys.

**Solution.** Either Hard gains cabin jobs one at a time and keeps today's keys for the rest, or the cabin jobs live in a separate setting (for example “Cabin controls” under Hard) until enough jobs exist.

**Action.**
1. Choose one of the two. *Needs your decision.*

### D6. Keys

**Problem.** Tab already hides the controls for presentation, Space pauses in flight and Enter confirms. A cabin job needs keys to move focus, operate, choose the other position and ask for help.

**Solution.** Arrow keys move focus across the panel, Enter operates, Shift with an arrow picks a position of a three-position switch, one free letter jumps to the current line's control and another asks the crew to show it.

**Action.**
1. Accept these, or name other keys. *Needs your decision only if you want different keys.*

## Risks and open questions

- **New features are on hold** until the full flights of step 4 pass. This roadmap does not change that.
- **Eagle's panels** are the largest single piece of work and block every LM job, including the landing, which is the one players will expect most.
- **Length.** About 30 lines for one burn. Whether that is a challenge or a chore is unknown until people play it (H7). The real procedure can be shortened only by giving lines to the crew, never by changing them.
- **Legibility.** Legends are a few millimetres high on a console seen from the couch. Reading them on a laptop needs the head close to the panel; on a phone the touch targets are smaller than a fingertip. The zoom and chooser in H2 must be tried on a real phone, which is still blocked (row 5).
- **Functions need sources.** Every control's effect needs the handbook opened. Some will turn out to depend on systems the game does not model (cooling, telemetry); those stay inert and say so.
- **Shared files.** The work touches `mission.ts`, `hud.ts`, `task.ts` and `state.ts`, which other work edits at the same time.
- **Arm movement** for the crew's lines is many small reaches. Each needs contact and joint checks under the current rules.
- **The camera rule** now applies to two panes: opening, closing and swapping must all be moves, measured.
- **Who has control** with two panes: the director owns the exterior pane; whether the player borrowing it should loosen the leash in the cabin pane is open.
- **Saves.** Cabin state joins the save. Old saves need the switch positions the crew would have had at that moment.
