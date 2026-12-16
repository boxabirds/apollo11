# Moving the flagstaff and the solar wind collector

[Retrieve the staff](http://127.0.0.1:4197/?eva=station) · [Recover the collector](http://127.0.0.1:4197/?eva=basalt) · [Carrier mechanism](flag.md) · [Workbench](equipment.md)

Two astronauts can support the same pole. A hand reaches the pole before the preceding hand opens. The shaft, grip targets, fingers, sleeve, hanging foil and cloth attachment all refer to the same moving hardware. Neither the camera angle nor the rendering frame rate advances this mechanism.

## What the record establishes

- [Apollo 11 Preliminary Science Report, printed p. 92, fig. 4-8](https://ntrs.nasa.gov/api/citations/19700000726/downloads/19700000726.pdf#page=100) gives 1 lb 14.125 oz for the staff and flag together. At 28.349523 g/oz the mass carried after unpacking is 854.03 g. The game assigns 195.54 g to the lower staff and 658.49 g to the upper staff, latch, crossbar and nylon. Only the combined mass is documented. The [larger figure in the assembly history](https://www.apollojournals.org/alsj/alsj-usflag.html) includes the protective case.
- The lower tube measures 0.875 in across, with 0.035 in wall and 46.87 in length. For aluminium at 2,700 kg/m³ the annulus weighs 191.54 g. A 4 g allowance for the lower rim makes the centre of mass 0.583 m up the tube, 0.193 m below the pilot’s hand. The upper centre of mass is estimated at 0.650 m above the plug, 0.278 m above the commander’s hand.
- The seated procedural staff now measures 2.352675 m including the cap and collar. This removes the previous 103 mm excess. The [geometry and motion audit](flag.md) checks the drawing against the actual mesh and compares five band positions with independent lunar photographs. The longer folded crossbar and upper tube travel together. Their centres are 29 mm apart, so the [digit chains](../../src/world/glove.ts) limit closure against two separate cylinders while the commander carries the pair.
- [NASA RP-1317, experiment S-080](https://pds-geosciences.wustl.edu/Lunar/urn-nasa-pds-apollodoc/document_common/apollo_experiment_operations_catalog.pdf#page=108) lists a 430 g collector and 130 g foil assembly. The free foil itself would weigh about 17 g at 15 µm thickness, 0.30 × 1.40 m and 2,700 kg/m³. The game treats the 130 g inventory line as the returned assembly including the reel. The 430 g load weighs about 0.70 N on the Moon. It still requires 0.43 N to accelerate sideways at 1 m/s².
- In the [surface journal and crew debrief](https://www.apollojournals.org/alsj/a11/a11.clsout.html#1112011) the pilot disengaged the foil, tried to smooth its wrinkled edges, moved the staff about three feet for the second insertion, and bagged the foil at the workbench. The game uses one rewind, the final planting 0.912 m away, and the same reel all the way into the second case. It omits the failed insertion and the repeated unrolling. The chosen hands, wrist paths, grip heights and seconds spent on the motions are reconstructed.

## Motion and contact model

[Each stride](../../src/flight/toolMotion.ts) keeps two responses to eight signals. They are lateral support, vertical rise, fore/aft boot separation, the three components of acceleration, turn rate and unwrapped heading. The prescribed instrument route and freely chosen strides both update this state. Crossing the angular branch at ±π cannot reverse a load through a full turn. Saves contain both oscillator positions and velocities. An older saved gait initializes at its current inputs on the next simulation step.

For a fixed drive x over step Δt, let a = q − x, b = v + ωa and E = exp(−ωΔt). The exact critically damped update is

- q′ = x + (a + bΔt) E
- v′ = (v − ωbΔt) E

The two rates are 20 and 8 s⁻¹. The [gripping frame](../../src/world/toolGrip.ts) blends them by mass and the rod estimate I = m(L²/12 + h²), in kg m². Here L is the effective length, and h is the signed height of the centre of mass above the glove. Forward acceleration tips a tall top section back and a hanging load forward. Small angular limits and translational compliance represent active restraint by the suited astronaut. The frame rotates about the grip before the staff offset is applied. Gains, time constants, effective lengths and the grip offset model are estimates. There is no measured joint torque history or coupled rigid-body and neuromuscular solution.

The [collector](../../src/world/solarWind.ts) has a small central hook opening and a wider hand opening on one side. Holding the mast with the left glove permits the right glove to approach that same wide opening both when extending the foil and when retrieving it. The right glove guides the wire, clears the free end and takes the reel. After replanting the staff the pilot brings the left glove alongside the right, takes the reel and walks back with the right hand free for the sleeve. A scripted reach and [constrained arm solve](arms.md) drive the glove centres. Contact with the replanted staff can move the opening glove off its former centreline.

Once the staff clears the ground, the left palm acts as the fulcrum. A 20.7° roll and 8.0° pitch of the mast present the reinforced wire opening to the right hand. The pilot shifts 68 mm and turns 3.2° toward the staff. The fingers enter the open side, then slide the last 8 mm along the wire before winding begins. At the handoff the pilot extends the reel an extra 85 mm to clear the chest controls. These are reconstructed movements constrained by the hardware and pressure suit. The flight record does not give the pilot's exact joint angles.

The supporting glove displaces the middle of the [foil](../../src/cloth/collector.ts) during withdrawal. For 0 ≤ u ≤ 1 the displacement is 16 B u²(1−u)². Value and slope vanish at both attachments. At full span, B = 92 mm raises the centreline length from 1.3000 m to 1.3157 m. A 96-interval arc table maps material distance to u. The extra 15.7 mm leaves the spindle. For wound length w and gauge t the outside radius obeys R² = r² + wt/π, with r = 13 mm. The fold is prescribed. This length accounting ignores the small transverse wrinkles, edge wrinkling under friction and permanent creases.

## Reproducible checks

Run locally from the game root.

```sh
node --import tsx --test tests/tool-motion.test.ts tests/collector-motion.test.ts tests/tool-camera.test.ts
BY_TASK=1 HZ=60 SLEEVES=free9-1R,free9-1L HOSES=1 node --import tsx scripts/audit-arms.mjs
STEP=1 node --import tsx scripts/audit-mesa.mjs
for hz in 30 60 120
do
  HZ=$hz node --import tsx scripts/check-flag.mjs
  HZ=$hz STEP=1 node --import tsx scripts/audit-swc.mjs
done
```

On the nominal terrain the [retrieval sweep](../../scripts/audit-swc.mjs) checks the pilot's active approach to the shaft through insertion of the reel in its sleeve. All three runs evaluate every high-detail glove vertex using the packed Sculta skin weights. Glove and shaft overlaps measure the fit to radial envelopes. The cloth figure is an unsigned nearest-triangle distance outside the top 25 mm. It cannot exclude a crossing between samples, a compressed glove pad or an edge passing between two vertices.

| Step rate | Skinned positions | Peak closed grip error | Peak shaft overlap | Peak spool overlap | Smallest sampled glove to exposed sheet distance |
| --- | ---: | ---: | ---: | ---: | ---: |
| 30 Hz | 31,675,104 | <0.001 mm | 1.460 mm | 1.173 mm | 1.203 mm |
| 60 Hz | 63,407,904 | 0.087 mm | 1.642 mm | 1.398 mm | 1.594 mm |
| 120 Hz | 126,873,504 | 0.087 mm | 1.749 mm | 1.175 mm | 2.142 mm |

The 60 Hz run had five consecutive shared-grip samples at 168 mm spacing. The right glove cleared the mast by at least 2.05 mm and pressed up to 0.96 mm into the wire envelope. The right upper arm came within 4.47 mm of the nearest hose probe. The arm's spherical proxy overlapped the torso envelope by up to 2.61 mm. An independent [section check of the deformed sleeves](arms.md) found no corresponding penetration on either side during retrieval.

For the chest control unit, each signed face distance varies linearly along a shaft. The maximum of the six distances reaches its minimum at a shaft end or where two lines cross. Checking those candidates and subtracting the shaft radius gives a conservative clearance along the entire shaft. It measured 26.3 mm for the mast and 37.2 mm for the spool at 60 Hz. Projecting the entire shaft and every helmet vertex onto the axis toward the closest point on the shaft gave a separating margin of at least 61.8 mm for the mast and 148.9 mm for the spool. These figures do not describe loads inside the glove or cover every possible pause, camera or landing slope.

The [camera check](../../tests/tool-camera.test.ts) measures the automatic view as the pilot leaves the rack and the commander opens the flag case. Across 390 × 844, 1,472 × 848 and 844 × 390, it checked 7,242 angular increments and 672 centre rays against the submitted ladder, landing gear and carrier triangles near extraction. Peak line-of-sight rotation was 94.14°/s. No checked ray met a blocking triangle ahead of the grip in that interval. The corners of the frame and player-controlled views remain outside that check.
