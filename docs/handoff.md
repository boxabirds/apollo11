# Resuming Apollo 11

**22 December 2026 · checkpoint for the next agent**

[Ordered work](plan.md#current-work) · [Reproduce the checks](#reproduce-the-checks) · [Owner decisions](decisions.md) · [Five moonwalk views](audit/moonwalk-views.jpg) · [Earlier handoffs](#earlier-handoffs)

**Start with the [full-suite failures](#full-suite-results) and the [accelerated playback discrepancy](#accelerated-playback-discrepancy).** Both science packages seat in the 60 Hz replay. An accelerated browser run can report success with both still upright. Keep the installed game in place. The next unfinished mechanism is the passive seismometer antenna, pull cord and two solar wings. No owner decision blocks the work. The owner requested this checkpoint and an end to agent activity. Resume development only on a new request.

## Which version is where

| Location | What it contains | How to use it |
| --- | --- | --- |
| `/Users/julian/expts/moonlander` | Git branch `main`, [origin](https://github.com/boxabirds/moonlander) · game code through `c938b51`, replay check `cc4a509`, then this documentation | Start from the tip of `main`. `9fa7b1c` is the original import. Local commits had accumulated since `292cf19` on the remote. |
| [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/) | Same local `dist/`, installed bundle **`6e5e006f44b88f4`** through `be829f6`. Both served all 1,527 files with matching digests on 22 December. | Leave the player's 4196 save alone. Use 4197 in a disposable headless browser. The links below show this earlier build. |
| `quintus:~/moonlander-checkpoint22` | Clean export of `c938b51` plus the replay script and test logs. Offline build **`35c0569e1a2826a`**, 1,527 files, generated rehearsal `assets/rehearsal-7134e06ec03cfade.bin` | Tested separately. **The new science code is not installed on either local port.** Build a fresh export of `main` for new development. |
| `.work/handoff-20261222/` on the Air | Ignored local evidence, diagnostic helpers and a recovery patch for the 23 science files | Optional. The source, tests, replay check and instructions travel with Git. The patch is already in `c938b51`. Do not apply it again. |

Git commits identify source. `data-bundle` on the served HTML identifies what is actually playing. A production build regenerates an archived flight and fingerprints the assets. Testing one archive does not validate a different one. The checkout's `npm run build` replaces the files served on **both** ports. A Git push alone changes neither server.

## First five minutes

1. Read [Current work](plan.md#current-work) and the policy below. In the checkout run `git status --short --branch`, `git log --oneline -15` and `git show --stat c938b51`. Preserve other people's edits. Check which build you are observing with the commands below.
2. Look at [the crew reports](#historical-evidence-and-reconstruction) and the three consecutive local images `public/assets/learn/surface-as11-40-5946.jpg`, `5947` and `5948`. Compare the folded array, one wing down and both down. Check the hinge and catch side in pallet coordinates.
3. Read [the science update](../src/world/instruments.ts) at `instrumentWork`, `seismicPanels` and `deploySeismic`, then [SetDown](../src/world/setDown.ts), [Guide](../src/world/guide.ts), [the open-glove test](../tests/science-work.test.ts) and [the time-link replay](../scripts/check-science-grips.mjs). Reproduce the normal and missed set-downs in a fresh build.
4. Run the complete rig through `job.reflector` beyond `workAt=22.16`. Trace the first frame that the antenna moves with the pilot's pull disabled. That is the first failing case to add. Keep the right wing and delayed left release as independent assertions. See [next change](#next-change) before editing.

```sh
cd /Users/julian/expts/moonlander
git status --short --branch
git log --oneline -15
git show --stat c938b51
for port in 4196 4197
do
  curl -fsS "http://127.0.0.1:$port/" | grep -o 'data-bundle="[^"]*"'
done
```

## Policy for astronaut motion and objects

> **Relaxed by the owner on 22 December.** Read [decision 13](decisions.md#13-one-clock-one-director-simpler-contact--approved-22-december) first. It governs wherever the text below asks for measured grip force, crew misses or replay sweeps.

The owner requires **realistic motion, collision and gravity for both astronauts and every object**. This applies in close-ups, helmets, follow views, the overhead camera, playback and interactive tasks. A task supplies an intention such as reaching for a handle. An astronaut controller has to find a reachable posture. A closed glove needs actual contact and purchase. A hinge, fixture, taut line, second hand or the ground must account for the load. On release preserve linear and angular momentum and use lunar gravity. A missed grip leaves a supported object where it is. An unsupported one falls.

- Model the space occupied by fingers, palms, wrists, sleeves, torso, backpack, hoses, cameras and their projecting lenses, pockets, the other astronaut, the LM and nearby equipment. Measure the moving edges, including the inside of a flap and the end of a long tool. A good hand position alone can hide a collision elsewhere.
- Let the arm and wrist solver favour a supported, comfortable grasp, usually palm down. Keep a legitimate palm-up grip when required by the work. Fix the geometry, approach, available slack or stance that caused an impossible pose. Avoid individual frame corrections, fixed palm flips and scripted success when a grip fails.
- Distinguish intentional contact from penetration. Check approach, closure, load, transfer, release and settling. Test at least a missed grip, a changed obstruction and loss of support where applicable. Keep the player, automatic crew, helmet views, TV and Director on the same physical result.
- Target **60 fps on the owner's M2 Air**, 16.67 ms per displayed frame. Use a 60 Hz motion pass and profile the real draw loop. The owner explicitly deprioritised repeated display-rate matrices. Use headless Chrome only. The owner is using the browser.
- Keep mission trajectory, task results, time links and saves exact. Live secondary motion can differ after a seek. Restore from a physically meaningful prior support and integrate forward. Check for an initial pop, an empty scene and stale contacts after a backwards jump. Keep pause, photo mode and retry safe.
- The owner wants fast, repeatable learning loops. Give a player who misses an action an immediate retry from just before it. A late burn fails with its original deadline. Crew playback must recover or retry a missed reach without locking up. A visually failed interaction must not silently earn success.
- Make camera transitions continuous in 3D. The exceptions are quiet orbits and Earth–Moon transfers. Keep orange for player control. Grey handback says **Computer has control**. Ask for decisions only when needed. Give each a number, **Problem**, **Solution** and **Proposed actions**. Update this handoff when requested.

## What works and what still needs inspection

The rows through `be829f6` are in the local game. They identify the latest implementation and useful entry points. A tested contact in one scene does not certify the whole moonwalk.

| Commit | Where to look | Evidence or remaining limit |
| --- | --- | --- |
| `0f3110c`, `3d300a7` | [Sample into pocket](http://127.0.0.1:4197/?present&t=109:36:34), [TV](http://127.0.0.1:4197/?present&t=109:53:49), [flag kit](http://127.0.0.1:4197/?present&t=110:04:36), [flag](http://127.0.0.1:4197/?present&t=110:07:19) | Shared handling, camera and hose contacts, pocket folding, TV and flag assembly. Measured commander flap clearance of 11.65 mm in the tested stroke. Recheck the early [inspection camera exchange](http://127.0.0.1:4197/?eva=inspection) against the entire lens and both sleeves. |
| `5c190c8` | [Joint limits](../src/world/handPose.ts), [arm solver](../src/world/armature.ts), [grip tests](../tests/grip-test.test.ts) | Ranks reversible grips using effort and support. In one comparison of 140,780 hand samples, palm-up angles above 35° fell from 7,902 to 2,154. This is a pose diagnostic. Inspect sustained outliers under load. |
| `a86a7b0`, `569083a` | [Retrieve stereo camera](http://127.0.0.1:4197/?present&t=111:22:55), [pass film](http://127.0.0.1:4197/?present&t=111:24:14) | Cover, shutter, cassette transfer and pilot's sewn thigh pocket. The opening has to admit the load and support it after release. See [utility](../tests/utility-work.test.ts) and [stereo](../tests/stereo-work.test.ts) tests. |
| `9b77d3d` | [Magazine to case](http://127.0.0.1:4197/?present&t=111:25:31), [drop and recovery](http://127.0.0.1:4197/?present&t=111:31:04) | Release is cued, then the falling magazine, bounce, rest point and pickup depend on contact. The exact historical cause is uncertain. Verify that removing a support wakes a settled object. |
| `1c61b35` | [First core](http://127.0.0.1:4197/?present&t=111:14:22), [handover](http://127.0.0.1:4197/?present&t=111:16:24), [second core](http://127.0.0.1:4197/?present&t=111:17:32) | [Core work](../src/world/coreWork.ts) uses swept hammer impacts, tube resistance, extraction, unscrewing, capping and receiving grips. [Perturbation tests](../tests/core-work.test.ts) include the camera in the transfer path. Earlier `10e87387b596c5b` checks covered 36 core and 52 recovery starts. |
| `be829f6` | [Rendering budget](#rendering-budget) | Reduced shadow casters, specialised visor rendering and bounded landing marks. Eight comparison frames agreed. The Air still drops below 60 fps. |
| `c938b51`, `cc4a509` | [Science mechanisms](#science-mechanisms) · use an isolated build with `?present&t=111:02:45` or `?eva=science` | New source and repeatable negative checks. Normal set-downs passed from 42 start times. Antenna, wings, earlier bay work and transport still need physical implementation. |

## How the moonwalk is simulated

Think of a goal, an arm reaching for it, a contact test and a load responding. Physics supplies the forces and limits. It cannot decide to reach for the red catch, choose the grip or remember which latch jammed. This game uses a **hybrid** model. The astronaut is an articulated, driven skeleton. Some mechanisms have one constrained degree of freedom. Rapier handles dynamic contacts, joints and free objects. There are still sections where time drives the hardware directly.

| Stage | Code and contract |
| --- | --- |
| Mission | [Jobs](../src/flight/jobs.ts), [operations](../src/flight/operations.ts), [science](../src/flight/science.ts) and [survey](../src/flight/scienceSurvey.ts) schedule the work, paths, challenges and holds. `s.time` is mission time, `s.age` is the simulation age used for contact time steps, and `s.astronaut.workAt` is the task's local clock. Use `deploymentElapsed` for the nonuniform deployment intervals. A GET link cannot be computed by adding `workAt` to a start time. |
| Frame preparation | [World.fieldStep and equipmentStep](../src/world/world.ts) manage restarts, call `loose.begin` and `beginWork`, prepare [equipment](../src/world/moonwalk.ts), finish the pilot's `seismicStation` pose, then run `poseSurface`. `Bench.keep` in [handling](../src/world/handling.ts) holds named mechanism state across frames. Respect zero elapsed time on pause. |
| Reach | [Manipulator](../src/world/manipulator.ts), [ReachMotor](../src/world/reachMotor.ts), [WorkStance](../src/world/workStance.ts) and [armature](../src/world/armature.ts) choose and approach a target with clearance, wrist, elbow and torso constraints. Define a handle in the object's local space. Hand IDs 0, 1, 2, 3 are commander right, commander left, pilot right and pilot left. |
| Contact | [surfaceWork](../src/world/surfaceWork.ts) builds [HandSpace](../src/world/handSpace.ts) from the same rigs that skin the scene. Earlier work establishes obstacles for subsequent work. Keep `utilityWork` before `instrumentWork`. [GripJoint](../src/world/gripJoint.ts) requires actual glove purchase. `holding` alone does not establish a grip. [Suit contact](../src/world/suitContact.ts), [digit contact](../src/world/digitContact.ts) and [contact geometry](../src/world/contactGeometry.ts) use approximations to the visible meshes. |
| Guided loads | [Guide](../src/world/guide.ts) projects loaded hand motion onto a constrained stroke or hinge with travel limits, optional gravity torque and collision stops. [Workpiece](../src/world/workpiece.ts) and [HandLoad](../src/world/handLoad.ts) cover held loads. Check the swept volume of all linked parts. Supply explicit support or allow the part to move freely. |
| Released loads | [HandTool](../src/world/handTool.ts), [LooseScene](../src/world/loose.ts) and [LooseWorld](../src/world/looseWorld.ts) connect to `@dimforge/rapier3d-compat`. The physics step is 1/120 s, normally two substeps per 60 Hz tick, with lunar gravity. Check inertia, friction, collision groups, continuous detection on thin/fast parts, moving contacts, the hand pivot or keyed grip and any tether. `transportAxis` removes artificial axial flips of round limb colliders. Preserve roll on keyed parts. |
| Readback | `loose.end` gets the actual boot soles. Resolve callbacks before using the resulting transforms for the camera, helmets or TV. A standalone `equipment()` preview can follow a scripted fallback. [The full-rig harness](../tests/evaHands.ts) plus `surfaceWork` and a prepared `LooseScene` exercise the physical path. Inspect pixels separately. |

### Science mechanisms

[`job.fetch` and `job.reflector`](../src/flight/science.ts) are different jobs. `c938b51` focuses on deployment at the site. The earlier bay extraction and two-package carry still have scheduled paths. In [instruments.ts](../src/world/instruments.ts), follow `rig`, `deployLaser` and `deploySeismic` to `instrumentWork`. Search by function name. These local seconds are reconstruction and interaction cues, not historical timestamps.

| Local time or stage | Mechanism | Boundary to preserve |
| --- | --- | --- |
| Around 4.56 and 16.64 | [Carrier](../src/world/carrier.ts) and `Throw` | Pin, ring and detachable crossbar require release and contact. The discarded unit continues in the physics world. |
| Cover, elevation and first handle | [DustCover](../src/world/reflector.ts), [AimingHandle](../src/world/aimingHandle.ts), [alignment](../src/world/alignment.ts) | Tethered cover, turning and extending the aiming handle, 23.47° site detent and first 6-inch alignment extension. Check the strap and the load at opposite ends, not just the ring. |
| Around 14.21 and 15.47 | [Retainers](../src/world/retainers.ts) | Two bracket withdrawals, each with a short guided stroke before the loose part comes free. `unlocked(k)` gates the corresponding folded leaves. Removing a bracket is distinct from pulling the release cord. |
| From 15 to seating | [SetDown](../src/world/setDown.ts) · `tip laser` | Commander's right hand takes the trigger and extends the T a further 27 inches, then tips the pallet about its lower support. The released handle can fall about its socket. The low angle is reconstructed. The solar compass player stop remains at 18.271. |
| From 18.06 to seating | Same class · `tip seismic` | Pilot grips the crossbar and braces the stem. Quarter turn, extension to a 30-inch working height and rotation about the skid require clearance. The guide includes the weight as the balance changes. The pilot approach in `operations.ts` affects reach and clearance. The two set-down paths are constrained approximations. |
| After seating | `deploySeismic.draw` and [`seismicDeployment(t)`](../src/flight/science.ts) | The bead, shake, antenna, catches and wing motion still use time curves. The drawing code checks the retainers, but the pull and catch release can succeed without contact. This is the next gap. |

### Time links and continuity

[`Bench.needsStart`](../src/world/handling.ts) detects new state identity, backwards time or an age gap over 0.48 s. [`approach`](../src/world/approachWork.ts) can replay a preceding supported configuration through both skeletons and the contact solver in a throwaway `Mission('easy')`. It uses a matching archived survey at the same landing coordinates. `Bench.resume` and `LooseScene.resume` attach the result to the live state. Keep the archive and player's mission unchanged.

- Current restart windows begin after 3.58 and end before 22.23. The last window goes back to 15.4. Other entry paths, a missing rehearsal and a different site can miss this reconstruction. Extend the restart coverage through the solar wings when the next mechanism is ready.
- A loop is capped at 960 simulation steps. `111:04:36` required **741** pre-roll steps in the clean replay. Those are simulated frames. The first-frame wall time and interaction latency on the Air remain unmeasured. Profile before extending synchronous pre-roll. Consider a supported intermediate state or bounded preparation while the scene loads.
- `111:02:45` was a useful failing start during development. The pilot's utility gear affected his reach. Keep the complete ordering and contact geometry when reproducing. Also test `111:03:20` with one hand disabled, `111:04:36` late entry, a backwards seek, pause and resume, retry, extended holds, and a continuous run from before the bay.
- A missed grip in the diagnostic can leave the package upright while the mission clock continues. Validate the task's acknowledgement against the actual physical state before extending this to player scoring or retries. Keep the simulation capable of recovering in unattended Present.

## Next change

First reproduce the [full-suite failures](#full-suite-results) in isolation so they can be distinguished from later changes. Then tackle the passive seismometer. A useful first commit would prove that the mast stays folded on a missed pull, independently of where the timer places the hand.

1. In [instruments.ts](../src/world/instruments.ts) separate the pilot's reach cues from `cable()`, `seismicPanels` and `draw()`. Keep the player stops at 24.723 and 28.42, and sample the fully deployed state at 31.6. The pilot's right hand (2) steadies the T. Measure the left hand (3) on the loop between `tapA` and `tapB`, then on the far catch. Check slack, the sheave and the lock. Require tension and a released retainer to permit the appropriate motion.
2. Use persistent mechanism state for the mast, catches and two three-leaf wings. Compute the hinge response from the release, stored spring load, inertia, gravity, damping and stops. Register every leaf and edge in the working collision space and measure soil and astronaut clearance. Keep the deployment orientation in the solved pallet frame.
3. In the current convention, `k=-1` is the right wing, `k=+1` the delayed left. Model the far catch staying stuck until the finger contacts the projecting catch (`seismoCatch`). A missed flick leaves that side held. Record any change in the side convention against the photographs and radio evidence.
4. Include closed-but-off-target, open glove, blocked leaf, unreleased bracket, no tension, no flick and removed support. Move an obstruction into the sweep. Verify a physical stop or a changed path, no passage through equipment, no spring release on time alone, and a clean recovery. Test both crew and the player's alignment task. Extend the replay check past the catches and verify post-deployment seeks.
5. Compare the close-ups to the three flight photos. Inspect first contact through settling from both helmets, overhead together and both follow shots when apart. Use [the rest of the plan](plan.md#current-work) for bay, samples, collector, cases and closeout.

### Historical evidence and reconstruction

- [Lunar Surface Journal, deployment radio at 111:06:34](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.clsout.html#1110634) and [the preceding leveling report](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.clsout.html#1110448). The radio and later recollection differ on which side came down first. The current convention follows the live report. The extra release, rocking and dust at the corners matter. The exact forces and hand trajectories are estimates.
- [EASEP crew handbook, deployment and figures 4-10 and 4-11](https://www.lpi.usra.edu/lunar/ALSEP/pdf/31111000651461.pdf#page=134). Check the antenna, gnomon, dial and restraints against the procedure and [what the crew actually did](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.clsout.html). Use [AS11-40-5946](../public/assets/learn/surface-as11-40-5946.jpg), [5947](../public/assets/learn/surface-as11-40-5947.jpg) and [5948](../public/assets/learn/surface-as11-40-5948.jpg) together. The handbook gives intent. The photos constrain order and geometry.
- [Suited mobility, NASA-CR-102765, table 4-1](https://ntrs.nasa.gov/api/citations/19700023285/downloads/19700023285.pdf#page=47). The ranges used as references include 90° supination, 75° pronation, 56° extension, 57° flexion, 30° deviation each way and elbow flexion to 137°. Check sign conventions and coupled motion. A reachable endpoint alone says little about comfort or support.
- [Flown suit and thigh pocket](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/A11BA-Flown-Suit.html), [camera techniques](https://www.nasa.gov/wp-content/uploads/static/history/alsj/apollo.photechnqs.pdf#page=100), [equipment weights](https://www.nasa.gov/wp-content/uploads/static/history/alsj/WOTM/WOTM-ImageryWeights.html), [magazine drop](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.clsout.html#1113104) and [soil observations](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=111). Mark inferred friction, springs, timing, release cause, soil resistance and hand placement as reconstructions. Consult the [surface record](audit/surface-record.md), [teamwork timeline](audit/moonwalk-teamwork.md) and [activity gaps](audit/moonwalk-gaps.md) before revising the chronology.

## Reproduce the checks

The project is TypeScript, native WebGPU, Three.js geometry and Rapier. The clean run used Node 26.7.0 on `quintus`. Use `npm ci` on a new clone. The assets needed for a normal production build are in Git. [Regeneration inputs](../scripts/inputs/README.md) are only needed to rebuild their corresponding source datasets or models. Work in an unused directory under the ignored `.work/`. The owner clears `/tmp`.

### Fresh copy and production replay

From the local checkout with dependencies already installed, use a **new** directory name. [tree.sh](../scripts/work/tree.sh) exports committed HEAD and links this Mac's `node_modules`. An export omits uncommitted changes. If testing edits, record the base commit and copy only those files to the export before building.

```sh
cd /Users/julian/expts/moonlander
test ! -e .work/ml-eva-next && bash scripts/work/tree.sh .work/ml-eva-next || exit 1
cd .work/ml-eva-next
npm run check
npm run build
node --import tsx scripts/check-science-grips.mjs 111:02:45 111:04:36 --misses
node --import tsx scripts/check-science-grips.mjs --sweep --misses
```

Alternatively use a fresh clone, or transfer a clean export to a new directory on `ssh -n -o BatchMode=yes quintus`. There, link the compatible `~/moonlander-check/node_modules` in the empty export or run `npm ci`. Keep ports private and distinct. A normal offline build type-checks, builds the client, generates the flight rehearsal, writes the offline copy and builds the lab. Compare the HTML and the worker manifest after a new build.

[check-science-grips.mjs](../scripts/check-science-grips.mjs) reads the actual compressed rehearsal referenced by `dist/index.html`. It loads terrain before installing the archive and then uses both live rigs, a prepared Rapier world, `approach` and the full `surfaceWork` order. Run it from the export containing the matching source **and** `dist`. Running it at the live checkout pairs newer source with an older rehearsal.

- **42/42 normal starts** from `110:59:34` through `111:04:36`, sampled irregularly with a dense group around deployment. On `35c0569e1a2826a` the positive runs used 14,743 pre-roll steps and 35,282 subsequent 60 Hz steps. Both grips preceded seating in every case. The laser seated at 17.676–17.701 and the passive seismometer at 19.903–21.563 on the local clock.
- **2/2 deliberate misses** from `111:03:20`. Disable the relevant right limb's `holding` signal from 15 for the commander or 18.06 for the pilot. Require zero travel on that side and a successful set-down on the other. The hand still executes the reach. This injects failure at the grip boundary. It does not simulate uncurling every finger.
- The script stops at 22.16. It does not test later wing deployment, every start time, all collision pairs, pixels, time to first frame or player recovery. [rigging.test.ts](../tests/rigging.test.ts) checks slack, torque, gravity, release, cleanup and capsule orientation. [science-work.test.ts](../tests/science-work.test.ts) holds the cover in place on a missed ring.

### Focused tests and full suite

The following 51 focused tests passed on the science source. Run one full suite at a time. Keep output and exit status for failures.

```sh
nice node --import tsx --test --test-concurrency=3 \
  tests/{rigging,science-work,loose,hand-load,workpiece,instruments,science-bay,instrument-carry,science-camera,science-survey,grip-test}.test.ts
nice node --import tsx --test --test-concurrency=3 tests/*.test.ts > suite.log 2>&1
```

### Full suite results

**Hold installation.** A clean production build and successful science tests coexist with failures in the wider suite. The first five failures below were independently reproduced in an export of the installed source `be829f6`. These checks use the same assets as the candidate. Across those five test files, 18 tests passed and 5 failed on the older source. No assertions were relaxed. Start with these cases and check the same moments on the live contact path.

| Failing test | Observed assertion | Investigation |
| --- | --- | --- |
| [Eagle finish, line 152](../tests/eagle-finish.test.ts#L152) | The test matches the literal expression `if(k==95)`. [surface.wgsl](../src/gpu/surface.wgsl#L2059) now adds a `!crewGear` guard and still selects zero emission on the lunar surface. | Verify material 95 in both shader variants and a rendered LM. Update a source-pattern expectation only if the physical check is preserved. The regex failure alone does not demonstrate a glowing lamp. |
| [Elbow, line 58](../tests/elbows.test.ts#L58) | Commander's right elbow, job 4 bulk sample at `workAt=83.41`. Excess after allowing for hand height is 10.7 cm against the 8 cm allowance. | Trace shoulder, elbow, handle and wrist through the approach and follow-through. This test samples the pose solver at 20 Hz. Reproduce in the 60 Hz full rig before choosing a stance or grip change. |
| [EVA, line 204](../tests/eva.test.ts#L204) | Commander right (`k=-1`), job 3 flag at `workAt=4.20`. Reach error 3.780 mm against a 1 mm limit. | Compare intended target and `contactOffset` to measured finger pads and the flag assembly. This assertion stops the combined test early. It gives no verdict on the later anvil or boarding checks. |
| [Idle, line 103](../tests/idle.test.ts#L103) | Pilot exceeded the allowed still interval at age 4,054.6 in job 12 (seal), after job 11. This test inserts a 180 s wait at each job. | Use its own clock. Check which hands carry loads and whether motion is legitimately constrained. Examine the 8 cm visibility threshold over 4 s, 5.2 s patience and the handoff to closeout. Keep loaded hands planted. |
| [Parallel wind, line 74](../tests/parallel-wind.test.ts#L74) | The commander's camera on the pilot during the panorama exceeds the 0.17 rad sightline bound when the camera is off the mount. | Compare the held camera's local +Z ray with the pilot target 1.08 m above his frame origin. Verify the pilot's route and photo timing alongside the actual live camera. |

```sh
nice node --import tsx --test --test-concurrency=2 \
  tests/{eagle-finish,elbows,eva,idle,parallel-wind}.test.ts
```

### Browser checks

Use one disposable headless Chrome instance at a time. From the isolated export run `PORT=4371 node scripts/serve.mjs` on an unused port. Run these commands in a second terminal in the same export. Stop that temporary server after testing. Select the relevant check for a change, then perform the wider regression before release.

```sh
PORT=4371 CHECK_DIR=artifacts/checks/science SCIENCE_ONLY=1 FAST=1 node --import tsx scripts/check-eva.mjs
PORT=4371 CHECK_DIR=artifacts/checks/walk node --import tsx scripts/check-eva.mjs
PORT=4371 node --import tsx scripts/check-crew-views.mjs
PORT=4371 node --import tsx scripts/check-field-views.mjs
PORT=4371 node scripts/check-presentation-time.mjs
PORT=4371 node scripts/check-presentation.mjs
PORT=4371 node scripts/check-photo.mjs
PRESENT=1 QUIET=1 node --import tsx scripts/check-flight.mjs http://127.0.0.1:4371/
```

On `35c0569e1a2826a` the first command passed its offline progression assertions. It reached both science tasks, including the compass, antenna and panel stops, and ended at job 7 with `array=true`, 15.644833 kg, 410.82 m walked and 2,580 footprints. There are 13 capture files. `FAST=1` integrates extra steps between rendered frames. The captures reveal a physical failure despite the successful exit. A real-time close-up pass and full unattended flight on this revision remain outstanding. Earlier full flights are dated below.

### Accelerated playback discrepancy

**Reproduced in the accelerated browser test.** The 42 positive results above apply to the 60 Hz replay. On `35c0569e1a2826a` the offline chapter test with `FAST=1` completed job 7, yet the final image showed the package standing on end and the HUD reported both wings deployed. A second run measured the mechanism state. At `workAt=31.614` the mission reported `seismic=true`, but both `tip laser` and `tip seismic` had `travel=0` and `seated=false`. The right retainer had unlocked and the left remained locked. Both carrier pins and booms had released. The last measured equipment step was about 0.417 s.

[check-eva.mjs](../scripts/check-eva.mjs#L125) can advance 24 extra mission ticks between draws. [HUD readings](../src/ui/hud.ts#L324) use `seismicDeployment(workAt)`, while [the rendered wings](../src/world/instruments.ts#L1079) also check the retainers. This mismatch can pass an assertion on job completion. The effect on ordinary playback still needs checking.

**First action after isolating the regressions** · Repeat the chapter with `FAST` unset and compare with the accelerated path. At the compass, antenna, panel and final stops sample these values in the diagnostic page via `page.evaluate`. Compare the branches at first divergence. Ensure that contacts run for elapsed simulation steps, a missed pull is recoverable and the HUD and task state reflect what is actually deployed.

```js
const b = world.equipment
const rails = b.get('retainers')
const packages = ['tip laser', 'tip seismic'].map(key => {
  const unit = b.get(key)
  return [key, unit?.travel, unit?.held, unit?.seated]
})
console.log(flight.s.astronaut.workAt, b.dt, packages, rails?.unlocked(-1), rails?.unlocked(1))
```

On this Mac see `.work/handoff-20261222/evidence/trace-eva.log` and the `handoff-science/` captures there, especially `solar-compass.png`, `antenna.png`, `solar-panels.png` and `deployed-seismometer.png`. The local `tools/check-handoff-eva.mjs` is a diagnostic copy of the browser test with extra logging. Place it beside `scripts/flight-start.mjs` in a disposable export to repeat it.

## Rendering budget

**Open.** Headless Chrome on the M2 Air, Adaptive, 1,280 × 832 CSS pixels at device scale 2, 15-second samples from installed `6e5e006f44b88f4`. The GPU spans came from additional instrumentation. CPU and GPU work overlap.

| GET start | Scene | Frames | Approx. fps | GPU mean ms | CPU mean / p95 ms | Internal scale |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `111:16:29` | Core transfer | 691 | 46.1 | 19.07 | 8.75 / 11.80 | 0.84 → 0.58 |
| `111:17:35` | Second core | 832 | 55.5 | 16.71 | 7.66 / 10.50 | 0.76 |
| `111:31:04` | Magazine recovery | 832 | 55.5 | 15.60 | 7.95 / 11.40 | 0.84 → 0.58 |
| `110:07:25` | Flag | 878 | 58.5 | 14.09 | 8.48 / 10.60 | 0.76 → 0.84 |

```sh
SECONDS_EVA=15 node scripts/measure-eva.mjs http://127.0.0.1:4197/ 111:16:29 111:17:35 111:31:04 110:07:25
```

[measure-eva.mjs](../scripts/measure-eva.mjs) measures frame cadence and CPU on the Air. For the additional GPU timestamps, the local `tools/profile-eva.mjs` in the evidence directory needs to sit beside `scripts/flight-start.mjs` in a disposable export. First inspect age 1,760–1,770 in the core transfer. The Air reached the 0.58 scale floor. Terrain and the visor are worth separating from crew and shadow costs. [Adaptive](../src/gpu/adaptive.ts) has thresholds of 50 and 58 fps. An unchanged scale does not establish a 60 fps pass. Preserve readable instruments, visor reflections, terrain, contact shadows and stable stars. Keep the pinned cloud look unchanged. Recheck science seeks and frame pacing on the Air after changes. Remote throughput is useful for regression work only.

## Controls and other work to preserve

- **Watch** · [`?present`](http://127.0.0.1:4197/?present) starts unattended playback. [`?present&t=102:45:32.125`](http://127.0.0.1:4197/?present&t=102:45:32.125) starts at mission elapsed time. Esc or long press pauses. Resume, copy the link, take a photo or return to the main menu. Preserve animated orbital tracks, fading speed above 1× and timed T+ milestones.
- **Photos** · H pauses for framing, panning, zoom and a clean local PNG. Tab hides controls. [Controls](../README.md#watch-and-take-photos) and [offline evidence](audit/performance.md#present-and-photography).
- **Surface** · C cycles relevant views, Shift+C opens Views, V toggles a helmet. The five are commander helmet, pilot helmet, both from above when close and a follow view for each when apart. Choosing a walker in Tasks is separate. The optional Director waits until a task ends and at least 20 or 30 mission seconds have elapsed since a change. Default is manual.
- **Flight** · Dock with E/Q for closing and braking, A/D for lateral and W/S for vertical motion. Esc hands back. [Coast](audit/blue-marble.md#one-receding-earth-on-21-december) uses the same Apollo-derived Earth while receding. Keep the [three probes and quick dust clearing](audit/erosion.md#engine-cutoff-during-present-on-21-december) and the [overshoe motion](audit/suits.md#lunar-overshoes).
- **Cabin** · Decisions 1–5 and 12 are settled. [Medium](http://127.0.0.1:4197/?chapter=loi&level=medium) is the approved lunar orbit insertion trial for engine steering and ignition at 99 40. [Hard](http://127.0.0.1:4197/?chapter=loi&level=hard&cabin=1) has opt-in Cabin controls. Full guidance computer training and in-flight help remain in scope. [First job](audit/guidance-computer.md) and [longer plan](plan.md#hard-mode-fly-the-cabin-controls). Split screen, other keys and the later surface additions in [decisions 6–11](decisions.md) do not block the physics pass.

## Local evidence and release precautions

- `.work/handoff-20261222/evidence/` contains the run logs, earlier `science-starts.csv`, `eva-b16c.log` and `run-test.sh`. The CSV belongs to a previous rehearsal. For the clean build use `s2-sweep.log`. `local-origins.log` one directory above records the two HTTP checks. The local `tools/verify.mjs` compares the served worker and every response with `dist/sw.js`. From the root run `node .work/handoff-20261222/tools/verify.mjs 4196 4197`.
- The optional recovery diff `science-s2.patch` was verified against `be829f6` and the 23 paths in `files.sha256`. Git is sufficient to reproduce the change with `git diff be829f6 c938b51`. Use a fresh copy. Older `.work/ml-cabina21` and `quintus:~/moonlander-swing21` contain stale snapshots or experimental builds. Never copy them over the checkout.
- If a local game server has genuinely stopped, run `npm run play` for 4196 or `PORT=4197 npm run play` for 4197 from the checkout. Both read the existing `dist/`. Browser storage is per origin. A chapter can overwrite that origin's save. Switching hostnames also changes the origin.
- See [working conventions](helper-rules.md) for shared files. The current owner policy above governs interaction physics. Keep temporary outputs in ignored locations, scope every change and inspect `git diff --cached --check`. [land.sh](../scripts/work/land.sh) resets the index, stages broadly, pushes and installs the build. Avoid that combined operation for a source-only checkpoint.
- When a new build is requested, stage and test it separately. Preserve an active player's existing assets through the transition, publish hashed assets before the worker and index, then verify both origins, offline update and a saved flight. Do not promote `35c0569e1a2826a` on the strength of the focused tests. The old version is still available to players.

## Earlier handoffs

The following dated records preserve earlier tests, play links, recovery procedures and decisions. References to installed builds, pending work, helpers and next sessions below belong to those dates. Use [the checkpoint above](#which-version-is-where) and [the current plan](plan.md#current-work) for present status.

## Present, photography and boot motion on 21 December 2026

Build `b30a2b327869ea4` was installed on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). Both origins passed all 1,524 HTTP digest checks. TypeScript, the production build and all 1,181 automated tests passed. [Headless playback checks](audit/performance.md#present-and-photography) cover the animated tracks, the speed fade, time links, photo downloads and star stability. The full unattended flight on `c7b86371cd35a50` took 50 min 27 s through all 40 phases. After the final ankle and ladder changes, we checked the whole guided moonwalk at 60 Hz and repeated the presentation and photo controls offline.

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

### Next session as of 16 December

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
