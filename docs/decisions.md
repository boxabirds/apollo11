# Choices for Apollo 11

The five moonwalk views and headless tests can continue without a decision. Two choices let work start on [Hard mode cabin controls](roadmap-cabin-controls.md#decisions).

## To start Hard mode

1. **First job.** I recommend [entering lunar orbit in Columbia](roadmap-cabin-controls.md#d1-which-job-is-the-first-slice). You operate the switches on the three available panels. Your crew handles three steps on panels the game has yet to model.
2. **When to use the cabin.** I recommend an optional [Cabin controls setting under Hard](roadmap-cabin-controls.md#d5-what-hard-means-while-the-catalogue-is-incomplete). The other choice is to require each cabin job in Hard as soon as it is built.

## Optional camera preference

**Who chooses which astronaut to follow?** I recommend keeping the choice with the player. Open [Inspect Eagle](http://127.0.0.1:4197/?eva=inspection) and select **Views**. You can watch through either helmet while both astronauts are outside. **Together** shows them from above, follows one when they separate, and shows both again when they meet. Choose **Follow commander** or **Follow pilot** while they are apart.

If you prefer the game to choose, the [Director](audit/surface-record.md#optional-director-on-21-december) can switch at a break in the work. Choose a minimum of 20 or 30 seconds on the mission clock between changes of astronaut. For example, a camera handover continues in the same shot even if the interval runs out. The interval applies only to the Director. You can switch views yourself at any time.

## Later decisions

| When | Choice |
| --- | --- |
| Before the first timed burn | [Timing](roadmap-cabin-controls.md#d2-what-happens-when-the-player-is-slow-before-a-burn). Pause the mission clock if the player needs more preparation time, let a late burn affect the orbit, or vary this by help level. If it pauses, choose when. |
| Before wiring the flight computer | [Computer](roadmap-cabin-controls.md#d3-how-real-the-computer-is). I recommend implementing the commands used during this job. Decide separately whether to investigate running the original flight software. |
| Before adding a second live picture | [Split screen](roadmap-cabin-controls.md#d4-the-split-screen-layout-and-budget). Choose a layout for wide and tall screens, the smallest acceptable outside picture, the extra rendering time it can use, and whether to offer it outside cabin jobs. |
| Only if you want different keys | [Controls](roadmap-cabin-controls.md#d6-keys). Arrows move focus. Enter operates the control. Shift and an arrow select a switch position. Separate keys find a control or show what to do. |
| For further moonwalk work | [W6](plan.md#moonwalk-fidelity-and-two-astronauts) covers extra documented samples, cabin preparation and opening the hatch, missing photographs and choosing the audio clips for the TV setup. |

[Current work](plan.md#current-work) · [Handover](handoff.md)
