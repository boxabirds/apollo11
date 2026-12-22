# Apollo 11 decisions

Updated 21 December 2026. **1–5, 12 and 13 are settled. No answer is needed to continue.** The next optional choice is [6, two views at once](#6-how-should-the-cabin-and-outside-views-share-the-screen). [7](#7-cabin-keys--only-if-you-want-a-different-layout) has a default. [8–11](#later-moonwalk-choices) can wait. The numbers stay with the decisions.

[Try Medium](http://127.0.0.1:4197/?chapter=loi&level=medium) · [Try Hard with Cabin controls](http://127.0.0.1:4197/?chapter=loi&level=hard&cabin=1) · [Computer coverage](audit/guidance-computer.md) · [Medium design](training.md)

Starting a chapter on 4197 replaces the test save there. The main flight on 4196 has its own save.

## Settled

### 13. One clock, one Director, simpler contact · Approved 22 December

#### Problem

On the Moon the mission clock was worked out from animation progress. It ran at up to 26× while the astronauts moved at 1×. The mission reported equipment as deployed on a timer while a separate contact simulation tried to make it true.

#### Solution

- **The record** decides what happens and when. **Physics** decides how loose things move. **The player** decides success only in a task the player is flying.
- One mission clock. Tasks take their recorded time. The Director sets the camera and the speed together, and sped-up playback speeds up the men and the physics with it.
- Every object is stowed, held, free or fixed. A hand has to reach the handle, then the object attaches to it. On release it falls and collides under lunar gravity. Nothing floats, jumps, passes through anything or exists twice.
- Separate runs may differ. A seek starts from the last resting state and simulates on.

This replaces the part of the 21 December policy that required measured glove grip force on every load and deliberate missed grips by the crew.

#### Proposed actions

Freeze the seismometer cord, antenna and wing physics, the missed-grip tests and the replay sweeps. The present scenes stay in the game. Prove the approach on the bulk sample, 110:12 to 110:36, beside today's version. Convert other scenes only if the owner judges it clearly better. Then fly Eagle's landing from the cockpit on its original program.

### 1. First cabin job · Approved

#### Problem

Eagle still needs detailed panels. The Saturn computer handles most of the burn that sends Apollo toward the Moon.

#### Solution

Start with [Columbia’s engine burn to enter lunar orbit](roadmap-cabin-controls.md#d1-which-job-is-the-first-slice).

#### Proposed actions

Let the player operate the switches on panels 1 to 3. Have the crew handle and identify the three steps on other panels.

### 2. How cabin jobs appear in Hard · Approved

#### Problem

The flight will have a mixture of completed cabin jobs and tasks with the existing controls.

#### Solution

Make [Cabin controls](roadmap-cabin-controls.md#d5-what-hard-means-while-the-catalogue-is-incomplete) an optional setting under Hard.

#### Proposed actions

Keep the usual controls available. With the setting on, use the cabin for completed jobs and the usual controls for the rest.

### 3. Switching moonwalk views · Confirmed

#### Problem

The useful view changes as the astronauts work together or move apart.

#### Solution

Press **C** to cycle through the available views. The player chooses the view.

#### Proposed actions

Keep both helmets available while both astronauts are outside. Show **Together** when close and **Follow commander** or **Follow pilot** when apart. Keep the [Views menu](audit/moonwalk-views.jpg) for direct selection and touch. Automatic changes of astronaut stay off unless the player enables them.

### 4. Timing and retry · Decided by the owner

#### Problem

A missed ignition changes the orbit. Replaying a long coast to try a single action makes it harder to learn.

#### Solution

A late burn fails the task. Every task the player is asked to perform must be repeatable until they get it right.

#### Proposed actions

Keep the ignition time fixed. Show what went wrong, its effect and one thing to watch. Offer **Retry** immediately. Restore the spacecraft, computer, clock and view just before the missed action, with enough time to read the cue. Keep earlier work. Allow another attempt even after a successful run.

### 5. Guidance computer in Hard · Decided by the owner

#### Problem

A display that only mirrors the flight readings cannot teach someone to operate the guidance computer or recover from a mistake.

#### Solution

Give Hard full guidance computer training in Columbia and Eagle. Keep help available at the point of use.

#### Proposed actions

Use the Apollo 11 programs as the reference. Teach real keypad entry, how to read the displays, program selection, checks, alarms, correction and recovery. Connect the computer to the simulated spacecraft. Verify the results against the original programs and checklists. Start with lunar orbit insertion and track coverage by program. Mark gaps explicitly until the full training works.

### 12. Medium · Playable trial approved

#### Problem

A generic confirmation teaches little about the spacecraft. Flying every checklist would interrupt the pace of Medium.

#### Solution

Let the crew set up the spacecraft. Give the player a meaningful decision and a short piece of real flying inside the existing handover. The Director shows the instrument, then the result.

#### Proposed actions

Try this at [lunar orbit insertion](training.md#medium-at-lunar-orbit-insertion). Run the engine steering test, watch the indicators, then authorise ignition with **PRO** when **99 40** flashes. Show the burn and the orbit. Retry the missed step. The approval covers this job. Later jobs can reuse a skill with fewer prompts.

## Before adding a second live view

### 6. How should the cabin and outside views share the screen?

#### Problem

Two live views could make switches too small to read or slow down the game.

#### Solution

I recommend an optional [split screen](roadmap-cabin-controls.md#d4-the-split-screen-layout-and-budget) during Hard cabin jobs. Keep the cabin larger and let the player swap the views.

#### Proposed actions

Try two thirds cabin and one third exterior side by side on a wide screen. On a tall screen, place the exterior below the cabin. Compare with an inset. Measure the cost and show examples before deciding on a minimum picture size and maximum slowdown. Approval here covers the prototype only.

### 7. Cabin keys · Only if you want a different layout

#### Problem

Tab hides the controls, Space pauses flight and Enter confirms an action.

#### Solution

Use the [existing keyboard proposal](roadmap-cabin-controls.md#d6-keys) in the cabin.

#### Proposed actions

Use arrows to move focus, Enter to operate a control and Shift with an arrow to select a position. Give finding the current switch and asking the crew to demonstrate it separate keys. Preserve Tab, Space and C.

## Later moonwalk choices

### 8. More named rock samples

#### Problem

The game lacks reliable identifications and masses for all the additional rocks.

#### Solution

Add [documented specimens](plan.md#moonwalk-fidelity-and-two-astronauts) in batches as evidence permits.

#### Proposed actions

Check collection records and photographs first. Only assign a catalogue number and mass where supported. Keep uncertain specimens out of the named sample list.

### 9. Preparing to open Eagle’s hatch

#### Problem

The playable moonwalk skips much of the crew’s cabin preparation.

#### Solution

Offer the preparation as a separate sequence and keep the direct start at the ladder.

#### Proposed actions

Verify the checklist and timing before modelling the crew’s actions, the hatch and the move outside.

### 10. Missing surface photographs

#### Problem

Some photographs taken during the real moonwalk still lack a matching action in the game.

#### Solution

Match the remaining frames to the crew’s positions and equipment.

#### Proposed actions

Check the frame index and transcript, add supported shots and label estimated timing.

### 11. TV setup audio

#### Problem

Twenty-one radio lines in the TV setup have text but no corresponding clip in the game.

#### Solution

Use the original recordings where a listener can identify the words.

#### Proposed actions

Arrange a listening pass to mark the start and end of each line. Keep text for any line that cannot be identified.

[Current work](plan.md#current-work) · [Handover](handoff.md) · [Cabin roadmap](roadmap-cabin-controls.md)
