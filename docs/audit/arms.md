# Pressure garment, arms and hand contact

A tool can meet the centre of a glove while the wearer's elbow is reversed or a finger passes through the handle. This audit checks the joint frames, targets, moving suit envelopes and rendered glove mesh separately. The characters are procedural crew with the same nominal segment lengths. Individual body scans and muscle forces are outside the model.

## Repeating the checks

~~~sh
node --import tsx --test tests/{armature,trunk,gloves,cover,garments,sleeve,pocket,ladder,boarding,precision}.test.ts
CUTS=1 BY_TASK=1 HOSES=1 HZ=60 SLEEVES=2-1R,3-0L,5-1R,6-1R,6-1L,7-0L,8-1L,10-0L,11-0L,12-0R node --import tsx scripts/audit-arms.mjs
COLD=1 HZ=30 node --import tsx scripts/audit-arms.mjs
node --import tsx scripts/check-pocket.mjs 1 2 3 4 5 6
node --import tsx scripts/check-sampler.mjs 60 30
node --import tsx scripts/audit-mesa.mjs
STEP=1 SAMPLE=1 HZ=60 node --import tsx scripts/audit-seq.mjs
STEP=1 SAMPLE=1 HZ=60 node --import tsx scripts/audit-deployment.mjs
~~~

The [pose sweep](../../scripts/audit-arms.mjs) drives both crew from the first hatch exit to the return phase, including the walks between jobs. It reads the markers and joint frames after the solver has run. It checks every simulated tick, irrespective of display rate. The cold pass discards previous poses to exercise chapter entry and seeking. At normal rates the solver can use prior orientations to choose between several feasible reaches.

In the output, 5-1L means job 5, pilot, left hand. Crew 0 is the commander. Suffix T is the torso. During work the timestamp counts seconds in that job. A free segment uses simulation age and the number of the previous completed job. The CUTS option prints the change in millimetres during each handover between actions. The angular step fields use degrees per tick and the DPS fields use degrees per second.

## Which limits apply

[Table 4-1 of NASA-CR-102765, volume II](https://ntrs.nasa.gov/api/citations/19700023285/downloads/19700023285.pdf#page=47) reproduces the 1967 ILC CEI 2001A specification for the A-7L with its outer thermal and micrometeoroid garment. It supplies equipment mobility ranges. These describe feasible travel under particular conditions. They cannot establish how fast the crew moved, whether they could hold the endpoint under load or which combinations of simultaneous bends were achievable.

| Motion | Model limit in degrees | Interpretation |
|---|---:|---|
| Raise upper arm | 125 sideways, 170 forward | Interpolated limit between directions |
| Bring arm across or behind torso | 35 across, 47 behind | Component of the humerus direction |
| Rotate upper arm | 35 outward, 95 inward | Signed swivel after removing the arm raise |
| Bend elbow | 0 to 137 | Included angle change from straight |
| Rotate forearm | 90 palm up, 75 palm down | Signed rotation about the forearm |
| Bend wrist | 56 extension, 57 flexion | Independent of forearm roll |
| Deviate wrist | 30 either way | Two source rows share a label and give 42 and 30. The smaller value is used for both directions. |
| Bend trunk | 95 forward, 5 back | Chest relative to pelvis |
| Turn or lean sideways at the trunk | 5 each way | Interprets each quoted range as excursion from neutral |

The 5° axial figure belongs to the trunk. Applying it to the entire body would prevent a wearer from turning at the hips or stepping around a tool. In particular the separate [A-7L mobility drawing, figure 1-9](https://ntrs.nasa.gov/api/citations/19720025149/downloads/19720025149.pdf#page=33) depicts a sagittal reach. A backward bend and a turn around the spine require different tests.

### Pelvis and trunk

Following the joint-axis construction in [Wu et al., ISB recommendations, section 5.3](https://media.isbweb.org/images/documents/standards/Wu%20et%20al%20J%20Biomech%2035%20%282002%29%20543%E2%80%93548.pdf#page=5), forward flexion uses the lower segment's transverse axis, twist uses the upper segment's long axis and side bend uses the common perpendicular. Here $+X$ is the wearer's left, $+Y$ is up and $+Z$ points forward. For pelvis and thorax orientation matrices $P$ and $T$,

$$R=P^\mathsf T T=R_x(f)R_z(b)R_y(t).$$

With rows and columns starting at 1, $f=\operatorname{atan2}(R_{32},R_{22})$, $b=\arcsin(-R_{12})$ and $t=\operatorname{atan2}(R_{13},R_{11})$. The [trunk solver](../../src/world/trunk.ts) eases into the side and twist limits within a degree of the stop. It then reconstructs the pelvis by inverting the three rotations around the lumbar pivot, 160 mm above and 44 mm behind the pelvic origin. Both leg chains refit to their boot contacts. The shoulder and hand objectives stay in place.

The [unit test](../../tests/trunk.test.ts) composes known independent rotations and tests the recovery, pivot and rigid transformations. Comparing the same 61,698 torso poses on a 30 Hz assisted run gave the following changes.

| Relative motion | Earlier peak | Current peak | Earlier samples past limit | Current |
|---|---:|---:|---:|---:|
| Twist | 27.37° | 5.00° | 15,475 | 0 |
| Side bend | 19.84° | 5.00° | 2,872 | 0 |

One remaining constraint concerns the legs. During the first rail transfer the estimated thigh-to-pelvis flexion reached 133.2°, compared with 115° in the specification. The right leg reached 117.3° during the crawl. The measured maximum knee bend of 119.4° fell between the specified standing and kneeling figures of 110° and 140°. The largest sideways excursion of either thigh was 35.0°. The two entries for bent-hip abduction differ by 5°. These measurements warrant caution during deep tucks and while a boot passes the hatch. A [planted sole test](gait.md#contact-slip-and-abrupt-motion) alone cannot establish joint feasibility.

## Reaching and turning the palm

The [body fit](../../src/data/anatomy.json) uses a 286.735 mm upper arm and 252.471 mm forearm. The [shoulder model](../../src/world/armature.ts) approximates clavicular elevation and protraction with a 154 mm link plus a rotating scapular offset. At the edge of reach it allows up to 57 mm further shoulder excursion. These last two values are modeling choices. During a crawl the pose instead derives the elbow and wrist from open-palm support on the deck.

For a proposed shoulder $S$ and wrist $W$ at distance $d$, let $u=(W-S)/d$. With segment lengths $a,b$, every possible elbow lies on a circle with centre $S+xu$ and radius $\sqrt{a^2-x^2}$, where $x=(a^2-b^2+d^2)/(2d)$. The bend is bounded by $\cos e=(d^2-a^2-b^2)/(2ab)$. Moving around this circle keeps the segment lengths and wrist target fixed.

A tool fixes a grip point further along the hand. The [bearing solver](../../src/world/handPose.ts) also rotates the hand and forearm together about the elbow-to-grip line. For a fixed bend, dot-product limits become bounds on $A\cos\theta+B\sin\theta+C$. The solver intersects feasible arcs on the circle. It prefers a natural elbow plane, tool alignment, a clear sleeve and continuity with the previous pose. The angular stops also apply in the absence of a previous pose.

The glove is authored for the right hand with the thumb on the negative X side in anatomical position. Left-hand vertices reflect that axis before applying the joint frame. With the palms forward and fingers down, both thumbs then point outwards. The signed tool axis can prescribe which end faces the thumb. A freely reversible cylindrical handle permits either direction. Open and closed hands use separate thumb and finger chains. The [finger solver](../../src/world/glove.ts) uses explicit shaft endpoints where available.

## Clearance and contact

Seven moving spheres along each arm represent the upper sleeve, elbow, forearm, coupling, palm and fingers. Radii range from 52 to 92 mm. The [arm solver](../../src/world/armature.ts) checks them against rounded boxes for the torso, belt, helmet, chest controls, camera and pack. Thigh guards and selected tools use moving capsules. Held shafts can admit the palm and fingers while protecting the forearm. A closed case can exclude all seven samples.

- Opposite arm spheres use the closest point on their relative path over the frame. The torso and tool sweep subdivides near surfaces when travel could consume the predicted clearance. It samples linear motion in the moving chest frame and terminates at millimetre resolution. A newly assigned guard that jumps over 230 mm starts a new track.
- In the chest frame the control-unit envelope has centre $(0,423,246)$ mm and half sizes $(151,103,86)$ mm. The camera extends out to 373 mm. The pack reserve extends 423 mm behind the origin. The doorway uses a separate 812.8 mm square aperture.
- The [panel solver](../../src/world/gloveContact.ts) can move a hand objective to a nearby surface before the final reach. The reported marker error uses this corrected goal. The displacement is reported separately because a small marker residual can coexist with a substantial adjustment.
- These collision terms guide the search. Some overlap can remain when a deep bend or a fixed contact makes alternatives costly. Sleeve compression, strap tension, cargo inertia and skin pressure are approximate. The full skinned mesh checks on selected tools provide a second test at the fingertips.

### Sleeve, liner and hoses

Each sleeve shares the 36 boundary points of a shoulder cut in the [continuous cover](surface.md#continuous-suit-cover). The [moving restraint](../../src/cloth/coverShape.ts) uses a compressible contact envelope to keep the biceps and forearm clear of the chest. In chest coordinates $x,y,z$ in metres, its boundary is

$$
(|x|/0.264)^3+
(\max(0,|y-0.330|-0.154)/0.127)^3+
(|z|/0.203)^3=1.
$$

A displaced point moves toward the outer face along the surface normal. The response eases over 9 mm and tends to a 92 mm limit for large compression. The shoulder seam and wrist bearing taper this motion. After the 60 Hz cloth solve a second check removes inward loft that would enter the same surface. It never pushes the seam out a second time. Colour, shadows and inspection all use the resulting positions.

The [independent overlap test](../../scripts/sleeve-contact.mjs) intersects horizontal sections of the actual simulated jacket triangles with rays from its axis. It measures how far a sleeve point would extend toward that axis beyond the outer jacket. It excludes the sewn shoulder and samples the exposed sleeve in the height range 124–554 mm above the chest origin. A radial overlap and the normal displacement above have different directions. Neither measures pressure or work done on a real garment.

The [hose sweep](../../scripts/hose-contact.mjs) follows the seven [current suit hoses](../../src/data/umbilicals.ts) using chords up to 14 mm long. Its clearance is $d-r-1.08R$ where $d$ is distance from an arm sample to a chord, $r$ the arm radius and $R$ the hose radius. The extra 8% allows for wrapping. This test covers the specified lines, leaving connector teeth and local jacket folds uncertain.

### Replaying a task after a wait

Turning and breathing move a glove by several millimetres, enough to miss a small handle. During two-handed fieldwork the [crew poses](../../src/world/moonwalk.ts) blend the phases of each sway and breathing signal over 0.636 s on entry and exit. The middle of the motion follows work elapsed time, with 26% of ordinary sway and 86% of breathing excursion. These are animation choices. The blend acts on the displacements, avoiding jumps in the elapsed-time argument of a sinusoid. Ordinary walking and the pilot's independent activities keep their own clock.

The [checkpoint test](../../tests/precision.test.ts) waits before starting, holds at the SEQ decisions and compares poses after a simulated 113.427 s shift in arrival time. It checks both boots, gloves, pelvis, chest and helmet. Joint continuity during actual motion is a separate check with warm solver history.

## Measurements

The following figures come from the assisted route with both sample boxes, the MESA release, the extended flag sequence and the instrument handling described in the [equipment audit](equipment.md). They include return through the hatch. Each arm contributes a separate sample. A reach counts as engaged at 99.99% of full weight.

| 60 Hz check | Result |
|---|---:|
| Simulated frames | 66,935 |
| Arm samples | 254,650 |
| Excess over angular stops beyond $10^{-6}$ rad | 0 |
| Fully engaged target errors above 1 mm | 0 |
| Largest corrected marker error | 0.0902 mm |
| Largest panel adjustment, including hand withdrawal | 28.98 mm |
| Closed grips within 3° of shaft | 62,611 of 80,274 |
| Glove rotation per tick, 95th percentile | 3.16° |
| Largest glove rotation per tick | 19.44° |
| Largest forearm roll increment | 13.47° |
| Largest upper arm axial increment | 21.58° |
| Largest wrist speed | 4.58 m/s |

The largest glove step occurred as the right hand approached the seismic T, 18.421 s into deployment. The largest upper-arm axial step came 7.668 s into the bay sequence, on the pilot’s left side. These peaks are still abrupt. The largest grip-axis discrepancy, 58.97°, came during closeout on the pilot’s right side. A centre target can be reached with a poor shaft angle. The [equipment audit](equipment.md#geometric-checks) measures contact on the hardware itself.

The separate garment sweep at 60 Hz evaluated the ten arm and task pairs in the command above. It measured a peak overlap of 37.65 mm before the support correction on the commander’s right during boarding. The 95th percentile was 21.50 mm. No positive radial penetration remained in the sampled torso sections after fitting. The largest support displacement was 58.08 mm on the pilot’s right at the equipment bay. This comparison omits the joined shoulder, other jobs and contact with loose hardware. The seven-sphere arm proxy and a section of moving cloth answer different questions.

The seven hose envelopes stayed at least 2.56 mm clear at 60 Hz. At 30 Hz and 120 Hz, the same trace reached return after 127,806 and 509,058 arm solves respectively. It found no unresolved anchors or hard-limit failures. Minimum sampled hose clearances at those rates were 5.56 mm and 0.98 mm respectively. The 120 Hz minimum occurred on the pilot’s right during closeout. These values bound the sampled poses only. At 120 Hz an earlier version of the first core cam release had 12.73 mm of intrusion on the left arm. Shifting the body rearward while releasing the cam cleared the same hose by 2.39 mm on the repeated segment. Restoring the pilot’s arm swing gradually on leaving the case reduced peak wrist speed there from 7.42 to 2.98 m/s.

Several changes reduced abrupt motion directly where an observer would see it.

| Event and measurement | Earlier | After adjustment |
|---|---:|---:|
| Pilot approaching the flag after collector deployment, right wrist speed | 21.5 m/s | 1.5 m/s |
| Folded sampler changing hands at 27.613 s, glove step at 60 Hz | 23.98° | 1.64° |
| Largest glove step from 26.74 to 28 s at 60 Hz | 26.31° | 10.28° |
| Pilot releasing the collector strap, glove step at 120 Hz | 45.25° | 5.89° |

During a 1,502-pose 60 Hz [sampler sweep](../../scripts/check-sampler.mjs), the deepest clevis overlap was 1.47 mm and the deepest handle overlap was 0.42 mm. The released hoop still passed up to 3.43 mm into the glove. The [pocket checks](../../scripts/check-pocket.mjs) found no penetration into the tested wall and flap panels at 12, 20, 30 and 60 Hz. [Equipment-specific checks](equipment.md) cover the collector, sample cases and Quad II. Finite samples cannot exclude a collision between ticks or a snag on an untested fitting.
