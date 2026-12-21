# Apollo 11 decisions

Updated 21 December 2026. Decisions **1–3 are settled**. Work on the cabin controls can start. **4 and 5** come next for the timed burn. The rest can wait. A reply such as “4 approved, 5 approved” is enough. These numbers stay with the decisions.

## Settled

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

## Next for the first burn

### 4. What if the player needs more time?

#### Problem

The player may still be setting switches when it is time to fire the engine. A late burn changes the orbit.

#### Solution

I recommend waiting for the player at every help level. The [timing options](roadmap-cabin-controls.md#d2-what-happens-when-the-player-is-slow-before-a-burn) also allow a late burn, either for everyone in Hard or only at the lowest help setting.

#### Proposed actions

If preparation is unfinished, pause the mission clock immediately before the computer display goes blank 35 seconds before ignition. Release the clock as soon as the player is ready. Run those final 35 seconds at normal speed.

### 5. How much of the guidance computer should work?

#### Problem

The existing display shows flight readings. Making every program in the original computer work would be a separate project.

#### Solution

I recommend [implementing the commands used for this burn](roadmap-cabin-controls.md#d3-how-real-the-computer-is) first.

#### Proposed actions

Make the actual keys and displays work for those commands and explain when an entry is unavailable. Defer an investigation into running the original flight software until after the first playable burn.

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
