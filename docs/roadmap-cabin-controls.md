# Hard mode: fly the cabin controls

Roadmap for row 5q of [the plan](plan.md#hard-mode-fly-the-cabin-controls). Written 17 December 2026 from the owner's request: “in advanced (the Hard level), I'd like the challenge to actually use the controls in the cabins. That will require some guidance though; big job. Might need a split screen so you can admire progress from an external view.” The inventory is the 17 December baseline. Follow the [live plan](plan.md#hard-mode-fly-the-cabin-controls) and [numbered decisions](decisions.md) for current status.

## First playable job on 21 December

[Flight instructions, software and evidence](audit/guidance-computer.md) · [Current phase statuses](plan.md#hard-mode-fly-the-cabin-controls)

Columbia now has a working P40 job. In Hard, select **Cabin controls**. The crew handles the three off-panel calls. **Medium** uses the same computer with two player actions. **Computer training** opens from Hard on the start or pause screen. Use the original analysis below as a design reference. It describes the inventory before this work.

## The challenge

In Hard, each job the player owns is done with the real controls in the cabin, in the order of the real checklist for that job: switches and their guard covers, circuit breakers, rotary knobs and thumbwheels, the DSKY keys with verbs and nouns, the hand controllers, and in Eagle the engine arm and start, the ACA and TTCA, the abort guidance, the landing radar and the propellant valves. The game checks the result against the real procedure, line by line. The crew does the lines that the record gives to someone else, reads the challenge for the player's lines, and helps when asked. A control set wrong has its real effect on the flight model, and the crew says what it cost.

Easy keeps its jobs. [Medium](training.md) gives the player the steering test and authorisation during the first lunar orbit burn. The same switches move in the cabin when the crew does the work, so every level shows the real controls in use.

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

The full flights of step 4 passed on 20 December. The original D1 to D6 references below link to the [numbered decisions](decisions.md).

### H0. Decisions

The owner settled 1–5 and 12. The first cabin job and Medium trial can proceed. Only H5 waits for decision 6.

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
- In Easy, Auto play and Present the crew sets the controls at the recorded times. In Medium the crew covers the remaining steps, so the cabin shows them being set.
- The crew's hand reaches the control for each line they do. The rules allow careful hand-posed arm movement: contact within the existing tolerances, joints inside `armature.ts`, timing from the Journal, checked as 10 frames per second strips.

### H4. Guidance — needs: H1, H2, H3; D2 and D3 for timed steps.

- A checklist card in the style of the flight data file: its title and page (for example Operations Checklist F5-3), the lines before and after, the current line in full in the real wording, who does it, and what the result should be (switch down at AUTO; needles to zero; DSKY flashes 99).
- The target control is highlighted in the cabin. If it is out of view, an arrow at the edge points to it (the arrow of `subjectArrow.ts`).
- Challenge and response: a crewman reads the line, from the tape where it exists, otherwise as labelled AI guidance; the player acts; the crewman confirms.
- Help levels, changed by how the player is doing and never by a timer: 1, card, highlight and head turn; 2, card, and the highlight only after a wrong control or when asked; 3, card only. Good runs move down a level, mistakes move up, and the player can set it.
- Show me: the crewman whose line it is does it while the view watches his glove. The line counts as the crew's in the result.
- Mistakes: the wrong control is allowed and has its effect. The crewman catches it as the real cross-check did, says what it costs, and the player can put it back while that still helps. Guarded and pyrotechnic switches cannot be undone, which the tooltip says before the guard is lifted.
- Keep actual deadlines. A late burn fails the task. Explain the cause and let the player repeat just that action.
- The result at the end of the job: lines done by you, by the crew, and mistakes with their cost.
- Each job's checklist is a data file: each line with its control, expected position, who does it, and its source (document and page, or GET in the Journal). A test compares the file with the source text kept beside it.

### H5. Split screen — needs: D4. Can run beside H1 to H4.

- Two live views: the cabin and the exterior. Layout for landscape (side by side) and portrait (stacked), with sizes from D4.
- The cabin is primary during a checklist. The player can swap which view is larger; the panes resize and both cameras move on without a jump.
- Opening it is a 3D move: the cabin view shrinks into its pane while the exterior camera leaves through the nearest window (the existing window flights) and settles on the spacecraft. Closing is the reverse. No cuts.
- The director owns the exterior pane and frames what the player's last switch did: the bell moving to its trim angle, the probe extending, a jet firing. The player can borrow either pane on the usual elastic leash. In the cabin pane the player holds the head through a checklist line; the director only offers the look-at glide.
- Rendering: the second view at lower resolution or lower rate, sharing what it can (shadow maps, cloud solve, terrain streaming). Measured against D4's budget.
- `scripts/check-cuts.mjs` extended to both panes, for opening, closing and swapping.

### H6. First vertical slice: lunar orbit insertion — needs: H1 to H4, D1 to D3.

The [approved version](decisions.md) uses the existing Director to move between the instruments and the exterior. H5 is optional.

The first SPS burn into lunar orbit, from P40 selection on F5-2 through the orbit check and P00 on F5-7. See [the slice](#first-slice-lunar-orbit-insertion). Done when a player in Hard can do the whole job with keyboard, mouse or touch at each help level, the crew can do any line on request, the flight checks pass with the crew doing it in Auto play, and the owner has played it.

### H7. Playtest and tune — needs: H6.

Line count, wording, help levels, how mistakes feel. Check how quickly a player can retry the missed action. Only then copy the pattern.

### H8. The rest of Columbia — needs: H7; more panels for some jobs.

The other Columbia jobs in flight order (catalogue below). Modelling the panels outside 1 to 3 that those jobs need, the circuit breaker panels first.

### H9. Eagle — needs: H7 and the LM panel rebuild, which can start after H1.

- Rebuild Eagle's panels from the LM handbook and LM Operations Handbook figures, as Columbia's were from the AOH. This is the largest single dependency of the LM jobs.
- Then the LM jobs: activation, undocking, descent orbit insertion, powered descent, landing, post-landing safing, liftoff and rendezvous.

### H10. The computer — needs: D3; grows with each job.

Full training with the original programs as a reference, live help and recovery from errors. See [scope and tests](training.md#hard-training).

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

Use the [F5 checklist scans](https://apollojournals.org/afj/ap11fj/a11-csmocindex.html), [Flight Plan 3-46a](https://apollojournals.org/afj/ap11fj/a11fp/a11-fp-3-046a.jpg) and [training procedure](training.md) to cross-check the control data. The player's lines would be the ones the tape gives to Collins; the crew keeps Aldrin's and Armstrong's and every line off panels 1 to 3.

### What the player sees

The Director moves into Columbia before the crew hands over. The player can look outside with **C**. In Hard with **Cabin controls**, the card identifies the current checklist page and tells the player what to check. Help can find a control and explain it. Only the controls the player owns use orange. The first line concerns the two gimbal drives. The next calls lead to the primary and backup motor checks, trim, computer steering test and engine setup.

At the DSKY the player accepts the test, watches the indicators and waits for **99 40**. **PRO** authorises ignition. A missed ignition fails the task. Give a short explanation and **Retry**. Keep earlier completed work. At ignition, the second thrust bank comes in. Monitor chamber pressure and speed, then secure the engine after shutdown and read the residuals. Show the result in the actual orbit.

[Medium](training.md#medium-at-lunar-orbit-insertion) gives the player the steering test and authorisation, with the rest done by the crew. A second live pane is optional work under decision 6.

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

The [numbered record](decisions.md) contains the problem, solution and proposed actions for each choice. Earlier phase references use these anchors.

### D1. Which job is the first slice

**1 approved.** Columbia, LOI-1, panel 1 to 3 with the crew doing the three off-panel calls.

### D2. What happens when the player is slow before a burn

**4 settled.** A late burn fails. Retry returns to the action. Every task can be practised again.

### D3. How real the computer is

**5 settled.** [Full training](training.md#hard-training) in both spacecraft, with on-the-fly guidance.

### D4. The split screen: layout and budget

**6 pending.** Prototype only after approval. The first job works with one view.

### D5. What Hard means while the catalogue is incomplete

**2 approved.** Cabin controls are optional under Hard. Keep the existing controls for other jobs.

### D6. Keys

**7 suggested default.** Arrows move, Enter operates and Shift with an arrow chooses a position. Preserve Tab, Space and C.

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
