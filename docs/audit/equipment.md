# Equipment handling on the lunar surface

The workbench, foil collector and science packages occupy different parts of Eagle. The **Equipment bay** chapter uses the Modularized Equipment Stowage Assembly (MESA) near the ladder. The **Science package** chapter uses the Scientific Equipment (SEQ) bay in Quadrant II. The sample boxes have their own lids and cam levers. The collector came out of two straps on the MESA.

## Workbench and solar wind collector

The [surface journal](https://www.apollojournals.org/alsj/a11/a11.step.html) records the pilot asking about the MESA at 109:21:07, the commander announcing the pull at 109:21:09 and confirmation at 109:21:18, before the first step. The commander reported removing the insulation at 109:49:06. The pilot began work on the collector at 109:58:32. The flight crew reported deployment at 110:03:20 and described checking the shadow at 110:03:36. These times are ground elapsed time since launch.

The [MESA frame](mesa.md) stays stowed until the first crew member pulls the release on the ladder. The game compresses later handling of insulation into the pilot’s arrival. It omits the TV lens exchange and camera relocation. The [table](../../src/world/fieldKit.ts) swings out and its tapes take up slack. The commander unfolds the hanging bag. The bulk collection precedes opening the first case, while the second case opens before the documented cores. The [collector](../../src/world/solarWind.ts) remains fixed until the two straps have peeled away. The pilot raises it to clear the case before moving into sunlight. The tip reaches its insertion stop at the deployment mark. An [old save](../../src/flight/operations.ts) in this interval retains its elapsed mission time by inverting the original interpolation.

[Table 4.2-1 of the flight crew handbook](https://www.apollojournals.org/alsj/a11/a11EASEPHandbkCrew.pdf#page=29) gives the order of operations. Four successive sections extend until the witness marks show. The shade cylinder clears the tube, swings onto the red index and unrolls to the lower hook. In the model one 400 mm packed assembly gains four 305 mm strokes. The extended tube measures 1.620 m. A 119 mm penetration leaves 1.501 m above the reference surface to the tube end, with the reel axis 11 mm higher. The crew’s estimate of four or five inches corresponds to 102–127 mm. The game prescribes penetration. Soil resistance is unknown.

The [investigators’ report](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=173) and [AS11-40-5873](https://www.apollojournals.org/alsj/a11/AS11-40-5873.jpg) inform the 15 µm aluminium strip, 1.40 m total length, 1.30 × 0.30 m exposed area and tabs. Two separate apertures leave room for the hook and a gloved hand. The [collector mesh](../../src/cloth/collector.ts) retains material on the spindle. During [recovery](tool-motion.md), the pilot withdraws the pole, winds in the foil and plants the bare pole in a second hole before walking the reel back to the case. Exact latch geometry, applied forces, local creases and the two embedded depths are estimates.

## From the workbench to the hatch

The [surface plan, pp. 51–54](https://www.apollojournals.org/alsj/a11/a11flsp.pdf#page=67) specifies one table, a quarter-turn release on each box, two strap latches, packing, a spring scale and a protective spacer over the seal. The flight record differs from the plan in several places.

| Mission time | Evidence and reconstruction |
|---|---|
| 110:01:26 | [The pilot reports a raised table and a deployed bag](https://www.apollojournals.org/alsj/a11/a11.step.html). In play the pilot handles the table while the commander carries the bag by its folding loop. The frame and keeper fingers stay in view as the straps retract. Their shapes and the division of work are estimates. |
| 110:35:56 | [The commander reports sealing the bulk samples](https://www.apollojournals.org/alsj/a11/a11.mobility.html). The debrief supports a hanging weigh bag. The first box stays shut on the bench during collection. Two cam levers release before the lid rotates. A glove guides the bag between the rims. |
| 111:09:18 | [The journal identifies the pilot returning to prepare the second box](https://www.apollojournals.org/alsj/a11/a11.clsout.html). In play the commander opens it as the pilot takes the hammer and tube. The same shared extension, carried samples, bags and empty holders stay in the scene. |
| 111:21:16 | The pilot retrieves the foil while the commander collects rocks with the right hand and carries a bag in the left. The game shows one selected basalt. The actual collection included about 20 rocks and additional loose soil. |
| 111:29:00–111:34:43 | [The closeout account](https://www.apollojournals.org/alsj/a11/a11.clsout.html) describes the hard closure, a film magazine falling and the second hook-up. The [planned conveyor attachment, pp. 54 and 69–70](https://www.apollojournals.org/alsj/a11/a11flsp.pdf#page=70) puts the lower hook on the top-left front bracket and the upper hook on the top-right rear. Two [folding loops](../../src/world/srcBail.ts) and one hatch-side strap carry each simulated load. |

[Allton’s catalogue, figs. 101–103](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=71) lists a 136 g film bag and 70 g tether hook. Its 42 × 22 × 15 cm dimensions come from a similar sample collection bag in photographs. A damped support and sliding shelf stand in for the flight scale and packing. The upper hoop of the empty [bulk bag](../../src/world/bulk.ts) reaches its support before the lower hoop falls. The nominal 313 mm of travel takes about 0.621 s at 1.624 m/s². The [drive tubes](../../src/world/driveTube.ts), [sleeved reel](../../src/world/solarWind.ts) and [documented bag](../../src/world/rockSample.ts) are guided over distinct slots. Gravity carries each through its last 174, 168 or 121 mm, respectively. Those drops take approximately 0.463, 0.455 and 0.386 s. The lanes, release heights, grip choices and timing are reconstruction parameters. The end stops represent compression of the packing without a measured crush or rebound law.

The [Apollo 11 sample catalogue, fig. 2d](https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf#page=15) identifies spring-loaded tines and a cable. Squeezing the handles opens the jaws. The [shorter model, figs. 48–49](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=33) is 670 mm long with a 100 mm T-handle and 3.175 mm wire. The jaw stop fits the selected specimen. An inferred 14 mm slider stroke opens the tines. The fixed bar carries the palm while the fingers straddle the sliding collar. The simulation limits that finger spread to an assumed 12° per side.

Two adjacent work cradles replace the single flight table so both loads remain visible. The game omits moving both boxes out of storage, removing their spacers, handling the spring scale and most of the loose packing. The journal estimates about 32 lbf (142 N) to close the cleaned, unlubricated box, compared with 20–25 lbf (89–111 N) earlier. The model constrains the hands to the operating parts. It does not calculate hinge friction, glove pressure, cable elasticity, sliding of the case on the table or flow of the soft indium seal.

## Removing the science packages

The [planned procedure](https://www.apollojournals.org/alsj/a11/a11EASEPHandbkCrew.pdf#page=30) included boom-assisted and manual methods. The [flight account and debrief](https://www.apollojournals.org/alsj/a11/a11.clsout.html) explain why the game uses the manual method. [AS11-40-5927](https://www.apollojournals.org/alsj/a11/AS11-40-5927.jpg) and [5929](https://www.apollojournals.org/alsj/a11/AS11-40-5929.jpg) show the bay during unloading.

| Elapsed time | Evidence and reconstruction |
|---|---|
| 110:52:57 to 110:53:38 | Pull off the thermal cover, uncover the lower strap and retrieve the white tape. The narrow side door swings clear before the horizontal door folds up. |
| 110:55:42 | The pilot reported manual deployment of the seismometer. The left glove takes the handle. The right unhooks the suspension, then supports the package as it comes off its rails. |
| 110:56:30 | The spring on the reflector release came off the pin. The simulated first tug disconnects the wire. The pilot presses the pin through by hand before moving the load. The cause of the wire failure is unknown. |
| 110:57:39 to 110:57:53 | The game compresses closing the door with the striped tape, working around the staged loads and taking one handle in each hand. The [carry photograph](https://www.apollojournals.org/alsj/a11/AS11-40-5942.jpg) places the seismometer on the left. |

The [crew handbook's door procedure](https://www.apollojournals.org/alsj/a11/a11EASEPHandbkCrew.pdf#page=30) identifies the white and striped runs used for opening and closing the door. In his [technical debrief after 110:53:38](https://www.apollojournals.org/alsj/a11/a11.clsout.html) the pilot described pulling off the insulating cover. In the game he grips the red stiffener. After release the panel falls under lunar gravity with an assumed downward speed of 0.405 m/s. It moves 0.39 m laterally and 0.084 m outward before landing. Its launch velocity, shape, orientation and landing point are reconstructions. The [bay test](../../tests/science-bay.test.ts) follows the centre from release to rest, one sample per 1/60 second.

The gloved hand passes above the metal ties to the white run. Two fabric cuffs on a 188 mm transverse grip leave a 146 mm clear opening between the welt edges. These dimensions accommodate the simulated glove. No measured flight dimensions were found for that opening. Webbing leads from the fairleads to the cuffs. The solver updates the bend direction, width, slack and projected sag as the pull changes. It applies no cable tension to the arms.

After closing the door, the pilot [drops the grip](../../src/world/instruments.ts). Its descent follows $y(t)=y_0-gt^2/2$ with an estimated lateral velocity. The terrain under the cuffs determines the final pitch. The animation omits bouncing and sliding after first contact.

The [release mechanism](../../src/world/seq.ts) limits initial motion to 87 mm. The pin must travel at least 87 mm before the hanging support can lift clear. Only then can a pallet slide the remaining 698 mm. A pivot and set-down follow. The [assembly](../../src/world/instruments.ts) retains the pusher, wire, hanging tapes and withdrawn pins. A modelled 87 mm initial stroke represents the pilot’s estimate of a few inches. Rail dimensions, pin stops, lid angles and hand positions are reconstructed. The real pilot moved the first package roughly ten feet to avoid a small crater. The playable sequence shortens that excursion.

Unloading takes 38.72 seconds of active simulation. Eight extra seconds for the two releases are distributed across the 110:54:04 and 110:56:30 intervals. An [invertible time map](../../src/flight/science.ts) preserves the original mission clock at each checkpoint. Walking and waiting for the player are separate.

The [loaded walk](gait.md#carrying-the-seismic-package-and-reflector) lasts 28.32 s. The mission clock advances from 110:57:53 to 110:59:03 as the pilot skirts a crater and arrives with both packages. Both packages hang from the working bars. At the reflector site the pilot sets down the right-hand case, steps around it, then takes the seismic package farther from Eagle. The pilot faces the second location at an angle to keep the wrist aligned as the heavier payload reaches the ground. Each case rotates about its bar on the way down, then rests on the support points at its heel. During bracket release the pilot’s foot plan puts both boots 98 mm behind the standing reference and increases this setback to 170 mm to lean into the crossbar. As the package rolls away, both feet step forward. These distances are reconstructed from clearances to the hardware.

The [crew handbook, table 4.2-1](https://www.apollojournals.org/alsj/a11/a11EASEPHandbkCrew.pdf#page=32) gives the deployment sequence. On the reflector, the long **deployment handle** extends 6 inches to a detent. The commander removes the cover, turns the separate **tilting handle** 45° and draws it out 9.5 inches. Pressing an [outboard trigger](https://www.lpi.usra.edu/lunar/ALSEP/pdf/31111000651461.pdf#page=116) frees another 27 inches of travel on the long handle. The model applies travel along the shaft while the socket swivels. Pivot angle, nested tube lengths, trigger shape and spring travel are reconstructed.

The [release lanyard](https://www.lpi.usra.edu/lunar/ALSEP/pdf/31111000651461.pdf#page=134) connects the red loop to the reflector dust cover. Fixing the loop close to the foil originally put a glove through the cover by up to 9.5 mm. The short tape now reaches 61 mm from the tab to the nearest side of the loop, including on the way to the ground. The straight part of the loop is 102 mm long, with a 38 mm bend radius at each end. Those dimensions and the way the loop unfolds are estimates fitted around the pressure glove. The [continuity test](../../tests/instruments.test.ts) measures both the attachment length and the hand target on the moving loop. The throw uses a ballistic centre, with estimated angular motion into the final surface pose.

The pilot steadies the seismic package with one glove, removes a bracket with the other and repeats on the opposite side. Removing the boom, nicknamed the hockey stick, frees the deployment handle. A [quarter turn](https://www.lpi.usra.edu/lunar/ALSEP/pdf/31111000672574.pdf#page=10) locks this handle. The handbook specifies a 30-inch working height. The [crew reach analysis](https://www.lpi.usra.edu/lunar/ALSEP/pdf/31111000672574.pdf#page=31) supports measuring that height from the ground. Here it refers to the T-grip centre above the terrain below the socket after set-down. With ground clearance $c=5$ mm, socket height $a=148$ mm and horizontal reach $d=571$ mm, the estimated shaft length in millimetres is

$$
L=\sqrt{(762-c-a)^2+d^2}\approx835.
$$

The [geometry regression](../../tests/science-bay.test.ts) checks vertical height to 6 mm on the played surface and verifies a 90° lock rotation relative to the shaft. The height tolerance accounts for the pitch of the local terrain and fit of the support points. The reconstruction follows the flight crew handbook for the order of these motions. The [earlier familiarization manual](https://www.lpi.usra.edu/lunar/ALSEP/pdf/31111000651461.pdf#page=131) describes different timing for handling the seismic package during unloading. One such difference is the use of booms to lower the packages instead of the manual method flown. The pilot’s lanyard release for the antenna feeds through the grip. Pin, bracket and boom remain on the surface.

[AS11-40-5947](https://www.apollojournals.org/alsj/a11/AS11-40-5947.jpg) shows a partly unfolded seismic station. The 111:06:34 radio report and later debrief differ on which bank required assistance. The game preserves the photographed order. The first bank opens automatically, then the pilot works the other latch. A support folds out before the outer panels lower. The lower edges stay above the nominal terrain throughout the sweep. The debrief leaves open whether corners touched lunar soil. The [instrument audit](surface.md#4-surface-instruments) covers alignment and dimensions.

## Geometric checks

Run from the project root.

```sh
node --import tsx --test tests/equipment-bay.test.ts tests/science-bay.test.ts tests/instruments.test.ts tests/instrument-carry.test.ts
node --import tsx --test tests/sampling-contact.test.ts tests/boarding.test.ts
STEP=1 node --import tsx scripts/audit-mesa.mjs
TASK=2,4,7,8,9,10,11 STEP=1 SAMPLE=1 node --import tsx scripts/audit-sampling.mjs
for hz in 30 60 120; do
  TASK=4 HZ=$hz WHO=CR START=.01 END=4.12 STEP=1 SAMPLE=1 NOPROP=1 node --import tsx scripts/audit-sampling.mjs
done
TASK=4 SCOOP=1 NOARMS=1 STEP=1 SAMPLE=4 node --import tsx scripts/audit-sampling.mjs
TASK=9,10,11 NOARMS=1 STEP=1 SAMPLE=4 node --import tsx scripts/audit-sampling.mjs
HZ=60 node --import tsx scripts/audit-carry.mjs
for hz in 30 60 120; do
  HZ=$hz STEP=1 SAMPLE=1 node --import tsx scripts/audit-seq.mjs
  HZ=$hz STEP=1 SAMPLE=1 node --import tsx scripts/audit-deployment.mjs
done
```

The checks use the assisted route on the shipped terrain. The [hand probe](../../scripts/contact-mesh.mjs) decodes the same quantised weights used by the renderer and evaluates the solved finger transforms on the CPU. A fully engaged grip uses the centre of the handle inside the closed hand. It is possible to meet this point exactly while a fingertip intersects a shaft. The two measurements are reported separately. The collector check follows the crease positions and both edges of the glove opening. It measures the distance to nearby cloth triangles outside the 25 mm reel zone. The comparison samples vertices at frame boundaries and cannot exclude all edge crossings between samples.

| Nominal 60 Hz check | Result |
|---|---:|
| Folded weigh bag hook to closed thermal cover | 24.50 mm clear |
| Folded bag base to support fingers and retaining lips | 1.20 and 0.75 mm clear |
| Commander’s nearest glove to thermal cover and folded bag envelope | 10.32 and 2.48 mm clear |
| Staff to bracket, tool rack, case and pilot’s chest controller | 10.00, 49.00, 65.86 and 15.92 mm clear |
| Closest glove to a lid pull during bench preparation, commander and pilot | 24.95 and 2.33 mm clear |
| Pilot’s glove vertices to exposed collector triangles, left and right | 2.81 and 2.99 mm clear |
| Peak glove overlap with collector shaft, left and right | 0.78 and 1.51 mm |
| Peak right glove overlap with wire at foil aperture | 0.98 mm |
| Peak hand-centre error on collector | 0.03 mm |
| Scoop pan to weigh bag rim and tether during 22 pours | 44.60 and 24.13 mm clear |
| Parked core tube to extension and scoop pan | 18.00 and 56.59 mm clear |
| Retracting empty tong jaw to documented sample bag rim | 28.53 mm clear |
| Collector sleeve, documented bag rim and base to second case seal | 3.00, 3.20 and 3.97 mm clear |
| Pallets to divider, back, floor and closed door | 6.50, 8.00, 22.50 and 20.00 mm clear |
| Pallets to side stop and jamb over full rail travel | 9.00 and 4.50 mm clear |
| Pilot’s nearest glove to moving science door plates | 38.80 mm clear |
| Glove to detached SEQ cover, metal ties and grip cuff | 1.82, 1.86 and 7.11 mm clear |
| Glove overlap on the cover bar and stitched door grip | 0.85 and 0.94 mm |
| Glove overlap on white and striped webbing | 0.99 and 2.00 mm |
| Closest glove to the pallet cores | 2.70 mm clear |
| Peak glove overlap with the carry bar during release and under load | 1.03 and 1.65 mm |
| Peak science grip error over 9,488 engaged samples | 0.09 mm |
| Panel edge to terrain during opening | 47.54 mm minimum clearance |

The [workbench sweep](../../scripts/audit-mesa.mjs) evaluated 221,206,464 skinned glove vertices in 3,455 simulated frames. It includes the interval when the pilot descends the ladder and the bench clock holds. Each glove contributes once per included frame even when tested against multiple fixtures. The [saddle and foil tests](../../tests/sampling-contact.test.ts) take support dimensions from the [rack geometry](../../models/equipment.mjs). The modeled wire radius is 1.45 mm. A closed glove grips the wire through a slot in the foil. Its centre sits 2 mm below the wire axis.

The [tool sweep](../../scripts/audit-sampling.mjs) checks the near-bench phases of all 22 pours. With `SAMPLE=4` the sweeps use every vertex of each rigid part and every fourth glove vertex when hands are enabled. The 9,613 sampled poses cover 33,981,232 rigid vertex positions around the bench. The separate tongs, basalt and seal sequence evaluated 65,570,478 positions in 2,251 frames. The camera follows hardware through pickup and release. The sweep uses the scripted tool paths and fitted shapes for obstacles. The folded fabric itself can move between the rigid hoops.

The latest [scoop audit](sampling.md) checks all 22 pours and the slower turns with a loaded pan. The left glove braces the shaft 441 mm below the T. The socket clears the glove by 0.14 mm in the every-eleventh-vertex sweep. The largest remaining overlap when lifting the bag is at the small tether hinge, 3.77 mm in this sweep. These are numerical clearances against simplified bounds.

The [extension](../../models/sampling.mjs) has a striking face above the T, a narrower boss and a shoulder below. As the shaft comes out of the rack, the commander seats the right palm at the end of the crossbar. The hand solver tests those three metal surfaces separately. In the first 4.12 seconds of bulk collection at 30, 60 and 120 Hz, the glove cleared the striking face by at least 0.05 mm and the parked hammer by at least 1.69 mm. The held bar touched the glove with 0.66 mm peak overlap. The hand target can move to accommodate contact. The largest such displacement was 6.34 mm at 30 Hz and 1.64 mm at 60 Hz. Grip error measures distance to the adjusted target.

On approach the commander’s right glove keeps 1.50 mm clear of the wire arm, with 0.99 mm of local overlap at the held crossbar. Passing the bag on the way back, it clears the projecting snap by 10.07 mm. The pilot turns away from the open table palm down, restoring the vertical component of the stride as the hand withdraws. In the joined 60 Hz run, the pilot’s left wrist peaked at 1.81 m/s during this chapter. The bulk handler’s left upper sleeve still overlaps the rounded trunk proxy by as much as 8.95 mm. These are simulation checks. There is no measured film trace of the wrists at these points.

The [bay test](../../tests/science-bay.test.ts) exercises opening, withdrawal, pin interlocks, final set-down and closing at 240 Hz. [The sweep](../../scripts/audit-seq.mjs) checks 97,904 material vertices against the rack and tests clearance to the jamb along each vertex’s full axial path. At 60 Hz it evaluates 252,073,824 detailed glove vertex positions including 117,930,624 during the crossing. Jamb and rail tests cover continuous straight travel. Articulated motion is sampled. Doors, payload cores, staff sections and body clearances use fitted primitives. The panel sweep checks ten points per panel at each step. The static support test uses 35 points per panel on an inset rectangle.

The [carry sweep](../../scripts/audit-carry.mjs) starts before pickup and follows the pilot through placement. At 60 Hz it checked 375,509,191 vertex positions against the folded packages on the guided route. The bars and thermal covers move with the cases. Each fixed part has a local bounding box. Smaller boxes enclose groups of triangles in the seismometer housing and wire loops to preserve the open spaces. After removal the loose brackets, pin and boom drop out of this static set. The deployment probe below follows these parts separately.

| Closest separation or largest deviation | Reflector, right | Seismic package, left |
|---|---:|---:|
| Pilot’s boot to package | 34.19 mm | 51.10 mm |
| Pilot’s torso and leg fabric to package | 7.82 mm | 5.18 mm |
| Observer’s fabric to package during passage | 56.98 mm | 140.45 mm |
| Observer’s nearest glove to package | 121.93 mm | 135.95 mm |
| Bottom edge to terrain while walking | 35.51 mm | 35.84 mm |
| Elbow below shoulder during walk | 99.66 mm | 126.73 mm |
| Largest bar-axis error through pickup and lowering | 3.66° | 5.00° |

Both grip centres were within 0.01 mm during the measured full holds. The bottom-edge check samples low mesh vertices in 1 cm cells. These checks do not model cloth snagging or establish a positive continuous clearance at every point on a triangle. Different approaches, a hard landing off the assisted site or someone stepping in front of the carrier may produce different minima.

The [deployment probe](../../scripts/audit-deployment.mjs) follows both astronauts separately through the cover lift, trigger, alignment and tilt handles, the seismic restraints, their release pin, the T and its barrel. It compares every displayed glove vertex with local boxes, cylinders and pin loops during the relevant intervals. The sample count below includes each inspected vertex once per evaluated hand and frame. Gaps are relative to the fitted hardware, with a 2 mm limit on inward overlap. Projection is the change of a proposed grip position before solving the arm.

| Simulation rate | Glove vertex samples | Engaged grips | Largest overlap | Largest projection on engagement | Largest shift of fully closed grip |
|---|---:|---:|---:|---:|---:|
| 30 Hz | 35,858,064 | 1,089 | 1.461 mm | 25.137 mm | 13.817 mm |
| 60 Hz | 71,514,192 | 2,180 | 1.446 mm | 24.620 mm | 20.957 mm |
| 120 Hz | 142,855,296 | 4,357 | 1.343 mm | 25.316 mm | 20.716 mm |

At 60 Hz, the cover ring entered the glove envelope by at most 0.906 mm and the outboard trigger by 0.392 mm. The glove stayed 26.11 mm from the foil plate. At 120 Hz the worst residual was on the second wire bail as the left glove took hold. The bracket cleared the folded panel stack by 0.50 mm in each bank. This comparison covers the bracket mesh against an inset box. It does not test hinge teeth or shaft flexure.

The millimetre overlaps quantify remaining geometry errors. No independent pressure or soft-pad data establish how the real glove compressed. Fingers have joint stops and the forearm solves around obstacles. Payloads follow constrained paths. The game does not integrate latch forces, cable tension, collisions between arbitrary props or an astronaut’s strength. More complete validation would require measured fits, material properties, unloaded hand trajectories and the exact local terrain.

