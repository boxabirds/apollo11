# Flying the camera through the windows

The [camera](../../src/world/windowFlight.ts) follows a path in metres, relative to the live spacecraft transform. An exterior orbit aligns with the chosen opening. The lens moves along the sight through the pressure pane at 62% of the travel time, swings toward the panel to clear the pilot's face, then takes up the current cockpit view. Reversing the view control reverses travel along the same route. The 1.93 s parking shot, 2.86 s boost-cover shot and 2.20 s other moves are directing choices. The virtual eye can pass through solid glass.

- Columbia uses the left rendezvous window through the round opening in the boost protective cover, then the left side window after the cover clears. The [new shield cuts and returns](../../models/portReveals.mjs) follow the [Block II pressure-port model](../../models/ports.mjs). The tapered surrounds are a reconstruction.
- Eagle uses the commander's triangular window, avoiding the physical Landing Point Designator marks. The [LM handbook, §1.2.2.1.3](https://web.mit.edu/digitalapollo/Documents/Chapter8/lemhandbook.pdf#page=23) shows the window assembly. The [procedural model](../../models/lmCabin.mjs) keeps the 26 mm scale-plane spacing used for the [landing sight](lm-controls.md). Its 6.35 and 4.76 mm glass thicknesses are estimates. The renderer approximates the optical coatings and omits multiple internal reflections.

Run `node --import tsx --test tests/{windows,windowFlight}.test.ts` to check the actual packed triangles, optical axes, pane crossings, lens travel and reversals. These checks cover the three primary sight lines and selected approaches. They cannot guarantee clearance for every manually offset viewing angle or nearby vehicle.

## Lunar map on 21 December

A large pan could carry the camera almost directly below the spacecraft as it left the map. The old route inferred the direction of the horizon from a horizontal vector that shrank to zero. One frame turned 119.5° in a fixed-orbit replay. During the return to the map, the tracking shot could also reverse direction as Earth passed behind the Moon.

The [camera](../../src/world/navigation.ts) now keeps turning on the same side through that vertical position. At large offsets it pulls back sooner, keeping the player's framing. A separate radius check keeps the lens clear of the Moon. The [docked shot](../../src/world/earthrise.ts) holds the lunar horizon while Earth is hidden.

After a fixed speed, choosing **Adaptive** again in lunar orbit uses the [usual map entry rate](../../src/flight/pace.ts) for the first 315 seconds of mission time. The normal limit of 126× leaves 2.5 seconds for the two-second move. Rewinding and resuming carry the last fixed-speed time. Choosing another helmet or camera leaves the simulation clock alone.

### Motion checks

[Regression tests](../../tests/journey.test.ts) cover the original pans, an accelerated passage with the speed ramp bypassed, both screen shapes, the docked shot, all four nominal arcs, a fixed 10× passage, saving and rewinding. The nominal arcs check that the Moon never hides the ship. For manual offsets the player can aim away from the ship, so the limits cover camera altitude and rotation.

Run `node --import tsx scripts/audit-lunar-map.mjs` from the project root. This [deterministic sweep](../../scripts/audit-lunar-map.mjs) samples the camera at 60 Hz at 16∶9 and 390 × 844. It measures turns against the stars, removing the motion of the local frame. The seeded controls cover pans up to 2.5 picture heights on each axis, a full circle of yaw, pitches from −1.35 to 1.35 radians and zoom from 0.2 to 8.

| Run | Paths | Largest turn per frame |
| --- | ---: | ---: |
| Held spacecraft position | 19,200 | 4.01° |
| Fixed speed and back to Adaptive | 4,200 | 4.03° |
| Smaller offsets | 3,200 | 3.02° |
| Four map periods, including the docked pair and departure | 1,600 | 4.82° |
| Reversals partway through the move | 720 | 4.60° |

All 28,920 paths stayed at least 16 km above the reference sphere to the precision of the log. The check fails at or below 15 km or at a turn of 5° per frame. It samples chosen trajectories and does not guarantee arbitrary combinations of inputs.

[The offline browser check](../../scripts/check-lunar-map.mjs) starts at a diagnostic orbit position, simulates a held pan and uses the actual speed menu. Run `node scripts/check-lunar-map.mjs http://127.0.0.1:4197/` with the built game. On `c8fc7d2bc12c479`, headless Chrome on quintus kept the pan through 10× and back to Adaptive at 1224 × 756 and 390 × 844 with touch emulation. The largest measured turns in the local frame were 2.81° and 4.24° per 1/60 s after accounting for the elapsed frame time. The transfer map and cockpit use different routes.

### Transfer map offsets

At 91,284.4 s outbound and 503,540 s inbound, the check held mission time fixed and used [the crossing camera](../../src/world/navigation.ts) with the full [two-second move](../../src/world/cameraPath.ts) from map to ship and back. At both 16∶9 and 390∶844 it tried the normal view and four pans. One pair used (−2.2, 1.8) at 0.2× and (2.2, −1.8) at 8× with no rotation. The second pair added yaw and pitch of (2.8, −0.8) and (−2.8, 0.8) radians respectively. All 20 paths produced finite matrices at 60 Hz. The largest turns were 2.76° per frame outbound and 2.47° inbound. These measurements isolate the camera move. The spin seen from the cockpit at accelerated mission time is a separate issue.
