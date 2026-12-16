# Lowering Eagle’s equipment bay

**16 December 2026 · Descent, contact and first exit**

To see the move, use the mission clock to preview **109:21:09**, select **Jump to time** and continue down. Tracking follows the left glove, opens out to the equipment frame and returns to the ladder. A later **Equipment bay** chapter begins with this frame already down.

## What the record establishes

The Modularized Equipment Stowage Assembly, or MESA, rode under the lunar module pilot’s station. The [Apollo 11 surface summary](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.summary.html) places the commander on the upper rung for the lanyard pull. The assembly pivoted at its lower edge. Televised pictures of the descent depended on getting it down. The [Apollo 11 Preliminary Science Report](https://ntrs.nasa.gov/citations/19700000726) and [surface journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.step.html#1092109) distinguish this first operation from moving the camera and opening the sample boxes later.

| Mission clock | Recorded or inferred event | Play time from egress start |
|---|---|---:|
| 109:16:34 | Preparations inside the hatch. Reconstructed start of movement | 0 s |
| 109:19:16 | Commander reports reaching the porch | 10.201 s |
| 109:21:07 | Pilot asks about the bay | Approaching the D-ring |
| 109:21:09 | Commander announces the pull | 15.986 s |
| 109:21:18 | Commander confirms the bay is down | 19.766 s |
| 109:21:54 and 109:22:06 | Confirmation of TV power and then a picture | Compressed upper-rung wait |
| 109:22:48 | Houston reports seeing the descent | 20.946 s |
| 109:22:57 | Estimated pad arrival, two seconds before the return check report | 32.316 s |
| 109:24:17 | Reconstructed firm left boot contact | 43.716 s |
| 109:24:23 | First-step transmission | 49.716 s |

The two D-ring transmissions are nine seconds apart. The real moving time within that interval is uncertain. [The mission clock](clock.md) maps 3.78 s of movement onto the interval and compresses the subsequent wait. Only the commander makes the extra 6.75 s stop on the first exit. Both feet keep their top supports and the other hand holds the rail. The [ladder audit](gait.md#approach-and-ladder) covers the later jump and boot transfer. Player holds do not advance these clocks.

## Physical reconstruction

- [The ALSJ deployment sketch](https://www.apollojournals.org/alsj/a11/a11mesa-deploy.jpg), [camera mounting detail](https://www.apollojournals.org/alsj/a11/a11TVCameraMESA.jpg), [flight-series diagram](https://www.apollojournals.org/alsj/ap_g-h_mesa.gif) and [training photograph S69-31080](https://www.apollojournals.org/alsj/a11/ap11-S69-31080.jpg) inform the layout. The game reconstructs the bay opening and equipment supports. It omits operation, lens changes and relocation of the television camera.
- The [procedural Sculta model](../../models/mesaHinge.mjs) recesses all three sections of the octagonal descent-stage skin in Quadrant IV. It includes a black interior, two sidewalls, pivot fittings, folded upper strip, fairlead, release line, D-ring and a separate marked rear panel. The selected mission flag travels with that panel. The closed shroud on the ladder carries the surface flag separately.
- In descent the panel and lanyard use the flying stage’s transform. Below 240 m the exterior view also carries the loaded rack, folded table, clips, tools and bags. Distant and interior views omit the hidden load. The [postlanding gear motion](landing.md) takes this equipment to the same settled position as the body. Rocks on the ground retain their own reference frame.
- The [hand target](../../src/world/mesaRelease.ts) is the centre of a 142 mm bar with a 12 mm nominal grip radius. The prescribed pull moves it 24 mm sideways, 168 mm down and 240 mm out, or $\sqrt{24^2+168^2+240^2}=294$ mm. It recoils after release. The release side, travel, cable routing and hand motion are inferred.
- The nominal rotation axis is 1.389 m above the stage support plane and 2.973 m from the centre. The opening starts 0.493 s after the pull and reaches its stop 0.14 s before the down cue. Each rigid tool follows the same matrix $C(t)C_{\mathrm{bench}}^{-1}$ as its holder. The flexible sample bags and collector sheet use the same transformation at their roots. The holder starts with its contents facing into the bay, rotates them upward, then continues outward to the established working position. Adjustable supports accommodate the final height and attitude on the local slope. The 180° carrier rotation, end position and strut travel are a schematic reconstruction. The photographs do not provide a full hinge or damper history.
- The upper strip gathers into its seam by controlled scaling. The later blanket, table, collector and clips follow their separate [equipment sequence](equipment.md). Sliding returns for the empty bag and collector holders and clips retaining the folded sleeve are inferred. The model prescribes the linkage movement and restraint lengths. It does not solve strap tensions, gravity-driven deployment dynamics, latch loads or thermal-blanket contact.

## Checks

The [taper test](../../tests/spacecraft.test.ts) transforms every vertex into the stowed adapter envelope. The smallest radial gaps were 64.6 mm at the recessed descent stage, 86.9 mm at the panel, 95.6 mm at the upper strip and 58.9 mm at the D-ring. Rotation about the longitudinal axis leaves these radial distances unchanged.

The [release test](../../tests/mesa-release.test.ts) compares 65 positions from pull to confirmation with the model’s inner wall, sill and two sides. The sampled loaded-rack margins were **12.4 mm inward, 91.7 mm above and 31.0 mm laterally**. The scene includes more than the tested rigid load. The check excludes such things as flexing cloth, free cables, the D-ring and natural rocks. It samples vertices against bounding planes and cannot establish collision freedom for every triangle or possible landing. The glove centre was within 1 mm of the bar at 60 Hz during the loaded interval with and without solver history. Both treads and the other rail grip stayed fixed.

The [browser check](../../scripts/check-erosion.mjs) drives descent orbit insertion through contact and the first descent from the porch. It checks stowed equipment matrices before and after entering EVA, and reloads offline with the frame partway through its rotation. On the desktop and portrait profiles, GET 109:21:12.843 and the panel matrix came back unchanged at 17.600 s of play time. [Saved ladder states](../../src/flight/eva.ts) from the prior schedule retain their tread or transfer location, skipping the newly added hold if they had already passed it.

Run the checks from the project root against a packaged offline build.

~~~sh
node --import tsx --test tests/{spacecraft,mesa-release,seek,gaitTransitions}.test.ts
ONLY=down-cdr HZ=60 node --import tsx scripts/audit-ladder.mjs
node scripts/check-erosion.mjs http://127.0.0.1:4196/
~~~

