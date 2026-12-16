# Mission clock and time travel

Use the top playback bar to pause or resume the flight. Rewind and fast-forward move ten seconds, or one minute with Shift. The short controls first look for a [recording of actual movement](../../src/flight/recording.ts) from this session. That recording measures seconds of play, even on a walk where the archive clock barely advances. It preserves up to about two minutes across 90 intervals. Turning, jumping and cycling through speeds therefore depend on the player's own inputs. Resuming from the middle starts a new branch. Dragging the full-width rail selects mission time instead. Escape cancels a drag.

Open the signed clock at the right end of that bar for more precise navigation. Drag the rail over the full mission or narrow the span to an hour or a minute. The arrows beside the event list select the previous and next milestones. The field accepts values such as `T−000:00:06.25`, `102:45:39.9` and `1092415`. The latter is a compact phone entry for 109 hours, 24 minutes, 15 seconds.

The preview has its own camera and a copy of the flight state. Close the panel to keep flying. **Jump to time** opens a paused reconstruction at the chosen instant. The original flight stays available through the clock, even after another jump or a reload. The adjacent speed control or **R** changes the rate of the current flight and offers nearby orbital views.

## Which clock is this?

The [Apollo 11 flight timeline in NASA SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) sets range zero at **13:32:00 UTC on 16 July 1969**. All displayed flight hours count continuously from that instant. The hold-down arms released 0.30 seconds later and the umbilical disconnected at 0.63 seconds. Subtracting either delay from every time would move the entire record.

[The formatter and event index](../../src/flight/missionTime.ts) use UTC calendar arithmetic. The time conversion in seconds is $t=\pm(3600h+60m+s)$. For example, 102:45:39.9 is 369,939.9 seconds. Adding 4 days and 06:45:39.9 to range zero gives **20 July, 20:17:39.9 UTC**. Midnight on 17 July first arrives at GET 010:28:00. The airborne HUD shows completed elapsed seconds after launch and the remaining whole countdown intervals before it. The clock field accepts milliseconds. A millisecond of input precision says nothing about the uncertainty of a reported event or of a trajectory.

The playable interval starts at T−002:35:00 on the access arm. The [Smithsonian catalogue for the launch director’s recording, reel 2](https://www.si.edu/object/archives/components/sova-nasm-xxxx-0138-ref912) places first hatch closure at T−002:07:11. Crew ingress is abbreviated. The live walk advances the clock and can hold the countdown at this marker. Confirming cabin checks advances to launch readiness, then the player initiates the final ten seconds. A seek can also visit either intervening prelaunch hold. No earlier launch preparation, countdown resets or scheduled holds are reconstructed.

The final marker is the command module’s return to apex-up at GET 195:26:15, July 24 at 16:58:15 UTC. A player can continue floating beyond that record. The crew’s transfer to the recovery ship is outside the simulation.

## Evidence and solver differences

**Flight record** markers use published times. **Simulation** marks a playable cue such as the start of the porch shot or the nearest whole second for the model’s main parachute deployment. The left side reports the actual simulated phase and flight readings. A marker can therefore show a vehicle just before or just after the event recorded in the archive.

| Event | Flight record | Guided reconstruction | Difference |
| --- | ---: | ---: | ---: |
| First motion | 000:00:00.30 | 000:00:00.30 | Shared input |
| Lunar touchdown | 102:45:39.90 | 102:45:39.80 | −0.10 s |
| Commander on porch | 109:19:16 | 109:19:16 | Shared cue |
| MESA pull announced | 109:21:09 | 109:21:09 | Shared cue |
| MESA confirmed down | 109:21:18 | 109:21:18 | Shared cue |
| First surface step | 109:24:15 | 109:24:17 left boot contact | +2 s |
| First-step transmission | 109:24:23 | 109:24:23 | Shared cue |
| Drogue deployment | 195:12:06.90 | 195:12:06.90 | Within one flight tick |
| Water contact | 195:18:35 | 195:18:35.067 | +0.067 s |
| Return to apex-up | 195:26:15 | 195:25:48.483 | −26.517 s |

Times refer to a nominal guided flight with the bundled terrain. The measured [LROC landing patch and gear response](landing.md) matter even in a background computation. In a control run omitting the elevation map, the procedure reached touchdown at 102:45:40.57. The worker now takes a transferable copy of the same two-megabyte height map used by the main flight. Removing or detaching the live copy would also affect the next landing.

The [first exit and equipment release](mesa.md) use two clocks. The game places the approach to the hatch at 109:16:34 and maps 3.78 s of the release movement onto nine seconds of transmissions. The two reports bracket the operation. No mechanical time trace survives in that record.

The [Apollo Lunar Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.step.html) distinguishes the announcement at 109:24:12 from the transmission at 109:24:23. The simulation places firm left boot contact six seconds before the latter. The flight summary’s first-step marker remains 109:24:15. The game abbreviates the television setup, collection work, transfers and intervening conversations. A long historical interval can span a short movement or a single held pose. These reconstructions do not supply independent measurements of astronaut movement.

Parachute and water times come from the [entry solver](entry.md) and [recovery dynamics](recovery.md). Release, inflation, hydrodynamic loads and the stability test drive the predicted times. The 26.5-second uprighting difference reflects the simulation of the crew response, pumps, waves and hull dynamics. A modelled stability threshold and the published observation of righting need not identify precisely the same instant.

## Reconstruction and save behaviour

The [archive](../../src/flight/seek.ts) advances the ordinary mission solver with nominal guided actions, including staging, docking, burns, crew traverse, descent and recovery. It preserves ordinary checklist stops at exact decision times. Powered motion uses the flight integrator’s 60 Hz clock and 120 Hz intervals during selected parachute events. Orbital and surface waits use propagation intervals up to 120 seconds, bounded by the next event. Surface work follows the nonlinear operation clock. The last partial movement is found by bracketing its local step. Recovery runs with time compression disabled.

Only full steps enter the chronological cache. A partial target is a disposable copy. Consequently a seek during a burn or an EVA task cannot move a later burn’s ignition, duplicate a footprint or change a subsequent resource total. The [worker](../../src/flight/seek.worker.ts) yields between chunks, accepts superseding requests and stops a pending calculation on cancellation. If module workers are unavailable the [controller](../../src/ui/timeline.ts) runs the same generator in short slices. It uses local assets and requires no connection once offline preparation has finished.

The selected flag and difficulty are reinstated on handover. Manual modes regain steering and uncommitted sequencing decisions. An already armed stage command within one second of cutoff remains armed. A reconstruction follows the nominal lead-up, even when the player’s original flight had different inputs, delays or resource use. **Return to** restores that saved mission state, its retry checkpoint and its pacing state. The camera resets for the destination. There is one retained original. Finishing a replay leaves it available from the main menu. Starting a new flight replaces the save. Persistence across tab closure requires working browser storage.

The [offline bundle](../../scripts/rehearsal.mjs) contains guided starting states and checkpoints. Rebuilding all 40 chapter states, eight field starts and 255 time anchors from the flight sources lets the simulation start from the last eligible full step. [Matching tests](../../scripts/check-rehearsal.mjs) compare entire saved states against a fresh integration at five starts and 19 clock positions.

The [save format](../../src/flight/snapshot.ts) groups settled impressions into blocks of 24. Identical blocks on the active flight, its retry, the original flight and its retry share space in one save. Each number remains a 64-bit float. The loader separates the branches again so walking over a print in one branch leaves the others intact. Partial blocks and older records remain readable. The flight keeps a copy in the current tab and displays a warning if the browser refuses a write. Leaving the tab at that point can lose progress since the last successful save.

## Verification

Run these checks from the repository root. The browser check takes the URL of a local built copy and deliberately reloads offline before opening the clock. For a Vite development server set `LIVE=1` to omit only the offline step.

```sh
node --import tsx --test tests/seek.test.ts tests/snapshot.test.ts tests/suit-controls.test.ts
node --import tsx scripts/check-rehearsal.mjs dist
node scripts/check-playback.mjs http://127.0.0.1:4197/
node --import tsx scripts/audit-clock.mjs
node scripts/check-timeline.mjs http://127.0.0.1:4197/
```

The scripted sweep exercised **774 handovers** across Easy, Medium and Hard, including ±1 millisecond around event markers, 280 surface times and 90 water-contact or flotation times. It advanced each destination through 20 neutral ticks. All 52 complete state hashes matched after revisiting the markers in reverse order. This checks reproducibility for the sampled requests. A player can still fail a manual action after handover.

The offline WebGPU test covered desktop and a touch-emulated phone, portrait and landscape, invalid input, a superseded seek, cancellation, two jumps, reload at a paused destination and return to the original state and checkpoint. The desktop run also completed the replay and returned from its flight report. These are browser checks on one machine. They do not establish performance on physical mobile devices.

