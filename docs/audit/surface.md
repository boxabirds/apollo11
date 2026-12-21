# Apollo 11 lunar surface engineering audit

**16 December 2026 · From the porch through the return to Eagle**

The playable EVA covers twelve operations with an original commander and pilot. The assisted route obtains **16.190 kg** of material, deploys the flag and both geophysical packages, and rewinds the solar wind collector. The [Apollo 11 mission summary](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) gives 21.55 kg for the flight. The [scoop simulation](sampling.md) uses the preliminary mass to estimate cut depth, then obtains the delivered mass from contacts. The documented collection includes one representative rock and two drive tubes. The ground, astronaut motion, operations and instrument records have different levels of evidence.

## Reproduce the measurements

From the project directory, run the [numerical checks](../../scripts/audit-surface.mjs) and regression tests. The browser checks require a running local game and WebGPU Chrome. Replace the example port with your own. The FAST option adds fixed simulation steps between browser frames and makes these functional checks unsuitable for measuring rendering speed.

~~~sh
node --import tsx scripts/audit-surface.mjs
CUTS=1 BY_TASK=1 HZ=60 node --import tsx scripts/audit-arms.mjs
node --import tsx --test tests/gloves.test.ts tests/boarding.test.ts tests/bulk.test.ts
node --import tsx --test tests/eva.test.ts tests/cloth.test.ts tests/walking.test.ts tests/instruments.test.ts tests/coreCamera.test.ts
LIVE=1 PORT=5173 FAST=1 node scripts/check-eva.mjs
LIVE=1 PORT=5173 FAST=1 TOUCH=1 SCIENCE_ONLY=1 node scripts/check-eva.mjs
LIVE=1 PORT=5173 node scripts/check-cores.mjs
LIVE=1 node scripts/check-boarding.mjs http://127.0.0.1:5173/
~~~

**Input** means a specified measurement or recorded event. **Fit** means the observation helped select the parameter. **Check** means a separate observation or calculation. **Estimate** means a modelling choice with no matching measurement. The reported numerical precision helps identify changes in the code. It exceeds the resolution of the historical record.

The [Apollo timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) gives a hatch-open interval from 109 h 07 min 33 s to 111 h 39 min 13 s, lasting 9,100 s. The mission clock, time spent flying the game and duration of each animation differ. Scripted operations compress the work. Interactive holds allow the player to inspect objects and issue commands without using mission time.

## 1. Topography and coordinates

[The site model](../../src/flight/terrain.ts) centres its elevation reference near 0.67416° N, 23.47314° E. West is positive x and north is positive z. The central field uses the [LROC Apollo 11 NAC digital terrain model](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO11). See also [NASA Goddard’s site reconstruction](https://svs.gsfc.nasa.gov/4185/).

- The local file contains 1,024 × 1,024 signed heights in centimetres on a 2 m grid. The reference site lies at pixel coordinates (511.5380, 512.1050). Increasing x or z by 2 m subtracts one from the corresponding pixel coordinate. The code interpolates a 4 × 4 neighbourhood with cubic curves in both directions and subtracts the interpolated origin height.
- The centre of Little West is a useful independent landmark. A quarter-metre scan of the interpolated height field from 45 to 95 m east and 30 m either side in latitude finds a low point **70 m east and 8 m north**, 4.719 m below the reference site. That height is relative to the landing point. Rim-to-floor depth uses another datum. Interpolation cannot recover quarter-metre details of the real crater.
- The simulation adds two rotated crater fields and deterministic surface texture. In a 60 m square around the site, 58,081 samples spaced by 0.25 m have a **47.4 mm RMS** deviation from the interpolated survey and a **0.504 m maximum**. This measures added relief. Absolute survey error would require independent ground truth. Individual pits, disturbed ground and scattered stones are synthetic. The height field blends to wholly procedural terrain between 910 and 1,230 m in the larger horizontal coordinate.
- Ground contact and terrain generation use the same height function. The rendered mesh is sampled at finite spacing and shading adds further detail. A hand-flown landing translates the reconstructed activity sites with the lander. Only a nominal landing places them near the historical lunar coordinates.

## 2. Surface motion, boot contact and dust

The [skeleton and reach solver](../../src/world/body.ts) uses dimensions reduced from the [OpenSim Rajagopal model](https://github.com/opensim-org/opensim-models/tree/master/Models/Rajagopal). Upper arm, forearm, thigh and shin lengths are 286.735, 252.471, 404.427 and 400.125 mm. This is a reference adult. It supplies neither an individual astronaut’s motion capture nor an inflated suit’s joint torque curves.

The [step controller](../../src/flight/steps.ts) plants each supporting sole in the site frame. Measurements below use a 20 s straight traverse at 60 Hz and discard the first four seconds. The [film-based gait study](https://pmc.ncbi.nlm.nih.gov/articles/PMC13047954/) reports short working steps. The [Apollo 16 time and motion study](https://ntrs.nasa.gov/api/citations/19730008098/downloads/19730008098.pdf#page=67) supplies a later 297 ft traverse in 99 s. A stride spans two steps.

| Quantity | Observation or target | Measured in simulation | Interpretation |
|---|---:|---:|---|
| Working speed | 0.42 ± 0.16 m/s | 0.42 m/s | Input |
| Step at that speed | 0.391 ± 0.084 m | 0.392 m | Fit |
| Double support at that speed | 40% | 38.96% | Fit |
| Stride at 0.9144 m/s | 1.390 m | 1.402 m | Fit, 0.9% high after discrete foot placement |
| Time with neither foot down at 1.40 m/s | Unconstrained | 44% | Estimate |
| Movement of a planted sole over one tick | Zero | Zero at all three speeds | Kinematic check |
| Shortest separation of crew centres before boarding | At least 0.896 m in test | 0.897 m | Collision envelope check |

The [gait and support checks](gait.md) compare midstance, stride, reaction forces, slip, clearance and the timing of the ladder transfers at 30, 60 and 120 Hz.

The [spacing model](../../src/flight/crewClearance.ts) normally reserves 1.03 m while walking and 0.897 m at shared work. Horizontal discs approximate the suited volume. Clearance of two centres cannot establish clearance of every finger, backpack and hose. The test omits the ladder transfer where one crew member is above the other. The [carried box model](../../src/flight/carry.ts) adds a 7.6 kg packing and container estimate and six damped degrees of freedom. Its spring constants approximate active support by two arms.

### The pilot's own walks

While the commander digs the bulk sample the pilot walks a fixed programme, and between jobs he takes short walks. The code is in [errands](../../src/flight/errands.ts) and [eva](../../src/flight/eva.ts). Walking and loping use the same [measured gaits](gait.md) as the commander. All of it is a function of the saved state.

| Recorded, [Surface Journal](https://apollojournals.org/alsj/a11/a11.mobility.html) | In the game |
| --- | --- |
| 110:13:15. Aldrin ran 10 to 15 m west, out of the television picture ("I believe I'm out of your field-of-view"), and back towards the equipment bay | From the start of the sample. He goes round the solar wind foil and the commander's digging, runs 11 m west, out of the picture, and back to 7.5 m in front of the bay |
| 110:13:42 onwards. He changed direction "like a football player", tried "the so-called kangaroo hop" and a sustained pace, returned to the television camera and ran back towards Eagle | Three changes of direction, three two-footed hops towards the camera, a walk to 4 m from it and a run back to Eagle, all in the picture. The game covers the first ten minutes of the sample in ten seconds, so this takes about 80 s from 110:12:32 by the game's clock |
| 110:18:31 to 110:21:08. Part way to the flag, facing Eagle, he kicked soil south, then west; past the flag, largely out of the picture, he kicked it north | He stands at those three places facing those ways. The kicks are not played |
| 110:24:35 to 110:27, took the camera and photographed bootprints | Not played. The camera stays on the table |
| 110:21:24 and 110:28:40, spoke of going into Eagle's shadow and of the light across and down Sun | He walks between nine places in front of Eagle, in and out of its shadow |
| 110:31:28, a panorama "about 30 to 40 feet out" from the plus-Z strut | He stands 14.7 m from Eagle's centre and turns, without a camera |
| 110:34:13, in the area of the minus-Y (south) strut | He stops beside it, then at the front pad |

Inference: every position, route, length of stay and speed, the number of hops and changes of direction, the order of the places in the light, and all of the walks between jobs. The hop leaves the ground at 0.82 m/s, rises 0.2 to 0.3 m over the uneven ground and travels at up to 0.9 m/s. Those figures are estimates. The footage was not measured. The television picture is judged from the tripod's mapped place, its aim at the equipment bay and the 35 degree lens.

Between jobs he goes 1.4 m or less from his mark while the commander is close. He goes farther only while the commander needs longer to reach the next job than he needs to return. A job waits until he is back. He does the same at the foot of the ladder before boarding, where he looks at the front pad and under Eagle. With the flag staff in his hand, with a hand on the table from the second core until the box is sealed, and inside his own jobs he still stands. Those need arm and hand movement, which waits for the trial of recorded movement.

[Tests](../../tests/errands.test.ts) check his distance from the commander, Eagle, the flag, the solar wind foil and the television tripod, that standing boots do not slide, that the gait trial is mostly in the television picture with every hop in it, his return, the delay to the player and a save in mid-hop. The [idle test](../../tests/idle.test.ts) fails if any point of him stays within 8 cm for over about 4 s, except for those three reasons, each named.

### Load transfer on a slope

The [slope test](../../tests/walkingSlope.test.ts) samples both crew members on ten paths, including four difficult transfers found in a longer survey. A sole in stance holds its surveyed position and the swinging leg accommodates the change in ground height. At 60 Hz the test compares the lateral movement of the helmet in two consecutive intervals, measured in the walking frame. This highlights fast changes of direction even when the overall motion is small. In a 100-path survey with 62,900 comparisons, the largest change dropped from 24.6 to 2.2 mm. The new RMS change was 0.22 mm. These are numerical motion checks. They do not establish the helmet trajectory of either astronaut on the Moon.

### Ballistic jump and first contact

With $R=1{,}737{,}400$ m and $\mu=4.902800118\times10^{12}$ m³/s², $g=\mu/R^2=1.624219$ m/s². The [jump](../../src/flight/eva.ts) uses a 0.433 s unweighting and push stroke to reach 1.23 m/s. A return to the same elevation has

$$
h_{\max}=v_0^2/(2g)=0.46573\ \mathrm m,\qquad t=2v_0/g=1.51457\ \mathrm s.
$$

A 60 Hz test measures 0.46569 m peak and 1.500 s of airborne samples. The error is below 0.2 mm and one tick. A held lateral input after takeoff produces zero sideways speed in the stationary test. Slopes can change landing time. Body positioning and leg tuck use animation, and surface motion neglects local gravity anomalies.

The [first steps](../../src/flight/firstStep.ts) include the [MESA release from the ladder](mesa.md), descent to the pad, a return-to-rung check, left boot contact, the first transmission six seconds later, then right boot contact. The model gives 109 h 24 min 17 s for firm contact and 109 h 24 min 23 s for the call. The timeline’s first-step event is two seconds earlier. The [Lunar Surface Journal](https://apollojournals.org/alsj/a11/a11.step.html) distinguishes the gradual foot transfer from the time of the spoken line. The first print and its close-up are reconstructed. The widely seen [bootprint photographs](https://apollojournals.org/alsj/a11/a11.mobility.html) document the pilot’s later soil mechanics test.

- The [medium boot reference](https://ntrs.nasa.gov/api/citations/19690028823/downloads/19690028823.pdf#page=131) gives 13 by 6 inches. The rounded print has a 177.8 mm straight centreline and 76.2 mm radius ends. The visible ribs use 29.2 mm spacing. The complete outer boot including protruding hardware extends 335.7 mm in length. Print depth and rim displacement are shading and surface displacement estimates. The [contact estimate](gait.md#contact-slip-and-abrupt-motion) uses an empirical load–depression curve and supplies the dust solver with an impulse and work budget.
- [Boot scuffs](../../src/flight/regolith.ts) use the soil crossing speed, compression, slip and available work. The [grain audit](dust-evidence.md#6-what-the-game-computes) covers 320 weighted trajectories per release, optical assumptions, separate deposits, conservation and how to repeat the measurement. The [descent ejecta](erosion.md) use the same eight sieve bins in a separate volume integral. The jet, surface stand-off and ballistic return determine its extent. Neither model resolves grain collisions, settling into voids or electrostatic forces.

### A footprint crossing a scoop cut

The [surface index](../../src/gpu/tracks.ts) reserves 32 tool cuts and grows both its list of boot poses and its cell links as the crew walk. Each boot remains addressable across task changes and through the return to Eagle. The [save check](clock.md) retains marks and contact forces through a time jump and reload. Each 12.5 cm cell stores a list of candidate marks sorted by contact time. The [surface shader](../../src/gpu/surface.wgsl) tests the newest first. If its actual outline misses the point, the test continues to older marks. That matters at a narrow bore or a rounded toe. The Learn picker uses the same order. The [index tests](../../tests/tracks.test.ts) include a single cell touched by all 512 entries.

The rounded contingency ring and straight bulk blade leave different outlines. The [bulk cuts](../../src/flight/bulk.ts) use a 93 mm wide sweep over 421 mm. At fractional travel $u$, the depth is $6u(1-u)$ times the mean. The ring leaves a curved depression set by its circular section. Both marks advance with their tools. Subsurface structure when successive marks overlap remains approximate.

## 3. The collection and the two return boxes

The [sample operations](../../src/flight/fieldwork.ts) distinguish the early contingency bag carried in the leg pocket, bulk rock and soil in the first return box, and two drive tubes and a representative basalt in the second.

| Returned material | Mass used | Evidence and limits |
|---|---:|---|
| Contingency collection | 1,011.3 g | Five cuts, the twelve catalogued rocks and 488.1 g of finer material. The [film reconstruction](https://apollojournals.org/alsj/a11/a11ContingencySample.html) gives 1,015.29 g including 492.12 g of fines. Ground positions and cut depths are estimated. |
| Bulk sample | 14,633.6 g | Estimated cut depths calibrated against 14.6 kg in the [Apollo 11 preliminary science report SP-214, p. 115](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=115). Individual scoop yields come from [tool and particle contacts](sampling.md). |
| First drive tube | 53.4 g | [10005](https://www.lpi.usra.edu/lunar/samples/atlas/compendium/10005.pdf), 10 cm of soil. |
| Second drive tube | 44.8 g | [10004](https://www.lpi.usra.edu/lunar/samples/atlas/compendium/10004.pdf), 13.5 cm of soil. The placement and historical assignment of the two tubes are uncertain. |
| Basalt | 447 g | [10072](https://www.lpi.usra.edu/lunar/samples/atlas/compendium/10072.pdf), selected as a real Apollo 11 specimen. Its precise find spot is unknown. |
| Playable total | 16,190.0 g | About 75.1% of the 21.55 kg mission-summary mass. The difference of about 5.36 kg chiefly reflects other documented samples. This tally excludes containers, tools and collector hardware. |

### The pocket and released ring

The [surface journal](https://www.apollojournals.org/alsj/a11/a11.step.html#1093633) and [tool catalog](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=11) establish collection, removal and stowage. The transfer is partly hidden in the film. The exact hand paths and timing of the flap are a reconstruction.

The [Sculta sampling model](../../models/sampling.mjs) has a clevis, folded bag, separate tab, gusset and closure. The [pocket](../../src/world/thighPocket.ts) and [hand contacts](../../src/world/gloveContact.ts) move with the leg. The solver compares the posed finger surfaces to moving panels. It then resolves the shoulder, elbow and wrist again for the constrained hand. This accommodates contact and pressure-glove limits without assuming the fingers can reach through the leg. The [released ring](../../src/world/rigidDrop.ts) retains linear and angular velocity. Ground impacts apply an impulse and friction at the support points.

Run `node --import tsx scripts/check-pocket.mjs 1 2 3 4 5 6` for 60 through 10 Hz frame samples, `node --import tsx scripts/check-sampler.mjs 60 30 20 15 12 10` for the clevis and shaft and `node --import tsx scripts/check-ring.mjs` for clearance. In the 4205 preview the panel sweep found zero intrusions. The ring cleared the descent hardware by 0.289 m. Millimetre-scale contact residuals remain at the glove skin. The glove and bag are constrained meshes, without a full finite-element solution for the textile laminate.

### Twenty-two cuts in the bulk survey

The [crew account and surface transcript](https://apollojournals.org/alsj/a11/a11.mobility.html) describe repeated walks from the shadow at the equipment bay toward sunlit ground near the solar wind collector. The [mission report §11.1.6](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=208) estimates about 22 scoop loads and notes some spillage. [Apollo tool catalogue JSC-23454](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=29) gives a 390 mm overall tool with a 93 by 152 by 152 mm box. The [Sculta model](../../models/bulkTools.mjs) including its fasteners spans 96.2 by 390.0 by 154.4 mm. A single detachable extension serves the scoop and the two tubes.

The [survey](../../src/flight/bulk.ts) uses a reconstructed density $\rho=1650$ kg/m³, width $b=0.093$ m and stroke $L=0.421$ m. A hard fragment of mass $m_r$ displaces a buried volume $V_c$. For mean depth $\bar d_i$ and stroke fraction $u$, the mass disturbed at the site is

$$
m_i=\rho(bL\bar d_i-V_c)+m_r,\qquad d_i(u)=6\bar d_i u(1-u),\qquad 0\le u\le1.
$$

The blade lip follows [local terrain](../../src/world/bulk.ts) minus the cutting depth. Each stroke starts and ends on the surface. Mean depths range from 7.32 to 15.83 mm and peaks from 10.98 to 23.74 mm. [Solving contacts](sampling.md) yields 0.499–0.888 kg per trip with 4.783 kg disturbed and left on the ground across 22 strokes. This includes material that never entered the pan. The GPU displaces the active mark at close range and retains surface shading. The marks do not reshape the terrain used for walking.

The [weigh bag](../../src/cloth/sampleBag.ts) uses a 420 by 220 by 150 mm envelope, informed by the [catalogue’s weigh bags](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=71). Its size and folding pattern are estimates. The 14.634 kg load reaches a peak height of 342 mm above the lower hoop after grains settle. The [motion tests](../../tests/bulk.test.ts) follow the pan, each rock, the cloth and the first case lid. The receiver uses a fixed rim and side walls. Its [moving floor](sampling.md#what-takes-the-impact) takes vertical impulses from arriving clumps. The film follows hoop motion and the settled fill height. The contents turn with the bag during packing.

| Bulk sequence | Clock requested | Controls confirmed | Time excluding player holds |
|---|---:|---:|---:|
| Easy, 60 Hz | Tracking | 6 | 80.72 s |
| Medium, 24 Hz | Tracking | 8 | 105.54 s |
| Hard, 30 Hz | Tracking | 46 | 452.33 s |
| Easy, 30 Hz | 1× | 6 | 451.40 s |
| Easy, 15 Hz | 50× | 6 | 9.27 s |

The 451.281 s visual sequence contains 22 walks to the sample sites and back. Automatic timing accelerates the repeated middle passes on Easy and Medium. Hard requires a separate cut and pour on each trip. Each control stops on the requested simulated instant even when an accelerated frame would cross it. The displayed mission time uses separate transcript anchors at 110 h 12 min 32 s, 110 h 22 min 40 s and 110 h 35 min 56 s. These durations describe different clocks.

### Drive tubes

The pilot carries the drive tube to a point near the solar wind collector, then moves **4.508 m** for the second core. That is near the top of the 10–15 ft range described in the [Lunar Surface Journal, 111 h 15 min onwards](https://apollojournals.org/alsj/a11/a11.clsout.html). Both hand positions drive the extensions and hammer poses. The pilot turns each tube over, takes off the extension and cutting bit, caps it and puts it into the box. The [sampling tool catalogue](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=13) and [mission report §11.1.6](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=211) describe the early tube and the collection difficulties. The procedural inner bore is 19.86 mm, useful sleeve length 318.4 mm and overall mesh length including collars 328.2 mm. The hammer mesh measures 410.35 mm overall.

**Depth uncertainty is substantial.** The pilot estimated a first hand push of 3–4 in and perhaps another 2 in under hammering. The later compendium gives a penetration around 25 cm for 10005. The 9.3 cm starting value is within the hand estimate. The calculated final depths fall between the crew’s in-flight estimate and the later reconstruction. Material compacted and could be lost during handling. The retained lengths and masses come from the compendium independently of the computed penetration. Earlier catalogue masses differ.

The [tube model](../../src/flight/coring.ts) uses a prescribed swing and an effective striking mass of 0.86 kg. Six impacts carry 0.38, 0.59, 3.67, 7.14, 13.25 and 17.41 J for 42.44 J in all. A fraction $\eta=0.39$ does work on the cutter against an estimated resistance $F_0 e^{kx}$ with $F_0=31.5$ N and extra depth $x$. Integrating this force gives

$$
x=\frac{\ln(1+k\eta E/F_0)}{k}.
$$

For $k=22$ and $19.8$ m⁻¹, final penetration including the initial push is **20.80 and 21.59 cm**. Final resistances are 396 and 359 N. The blow count, effective mass, efficiency and resistance curves are estimates. No measured force history supports those figures. The close-up shows the extension, hammer and return sequence, and [camera tests](../../tests/coreCamera.test.ts) exercise both holes, different headings, view shapes and zoom, including the hold at 9.3 cm.

The [crew debrief](https://www.apollojournals.org/alsj/a11/a11tcdb.html) explains why the tube comes back with the cutter up. Inverting it guarded against losing the sample. The [surface journal](https://www.apollojournals.org/alsj/a11/a11.clsout.html#1112011) places the extended tube in the left hand and the hammer in the right. The forearm pose is a reconstruction. The [grip model](../../src/world/toolGrip.ts) uses catalogue values from [Allton, JSC-23454, table 2](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=76). The representative hammer weighs 860 g and the extension 590 g. Each empty tube adds 236.5 g. The short tongs use 140 g and the weigh bag starts at 133 g before the 447 g rock enters it.

The [carry checks](../../tests/carried-tools.test.ts) measure both walk directions, both hands, and the line of sight to the impact and extraction at three screen shapes. During the return with the second tube the hammer hand reached 14.9° wrist bend, 16.0° side bend and 32.7° forearm roll. During the tongs and bag walks the shoulder stayed below 69° elevation. The checks compare the grip point at the glove with the point on the moving tool to 0.1 mm. That tolerance describes attachment in this rig. It is much smaller than uncertainties in the actual clothing and the hand motion.

### The basalt and equipment transfer

The [JSC sample catalogue, pp. 348–350](https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf#page=356) and compendium identify 10072 as a high-potassium ilmenite basalt. Pyroxene and plagioclase dominate, with ilmenite and minor phases. The larger gas cavities reach roughly 1 cm. The [procedural solid](../../models/basalt.mjs) and local surface guide distinguish the 447 g parent from the documented split 10072,80. The actual mesh spans 100.00 × 79.86 × 40.00 mm against nominal 100 × 80 × 40 mm. Those are bounds. Surface shape and the exact positions of crystals and vesicles remain reconstructed.

[The jaws](../../src/world/rockSample.ts) close on a fitted pair of wire-loop contacts. The rock shares the tool’s transform through the inspection hold. At release the wire jaws open. The specimen keeps its orientation until the first contact with the bag.

The [mesh check](../../tests/rock-study.test.ts) welds the coincident positions of the 37,826 triangles. Each edge has two oppositely directed uses. The [mass calculation](../../scripts/rock-inertia.mjs) integrates signed tetrahedra to obtain the centre of mass and full inertia tensor. A solid volume of 149.57 cm³ and effective density of 2.99 g/cm³ describe this reconstruction. The mass distribution assumes uniform density. The [two microscope images](https://www.lpi.usra.edu/lunar/samples/atlas/compendium/10072.pdf#page=2) show the actual split 10072,53. The scale and material appearance in the game cannot locate a particular crystal from those images.

[Release and impact](../../src/flight/specimen.ts) use the 457 convex support vertices and the position of the stopped tongs. For the lowest point, $h=0.62226$ m above the film, so $t=\sqrt{2h/g}=0.87534$ s and $v=1.422$ m/s. The rock gains 0.452 J of kinetic energy. At contact an impulse $\mathbf{J}$ at offset $\mathbf{r}$ changes linear momentum by $\mathbf{J}$ and angular momentum by $\mathbf{r}\times\mathbf{J}$. The lower frame and film share a vertical spring and damper. A 720 Hz contact solve limits sliding friction, rolling and twist. The swing of the bag is tracked separately. The [surface mesh](../../src/cloth/sampleBag.ts) uses the same deflection and stays outside the moving specimen.

The effective frame mass of 54 g, spring of 1,450 N/m, damping of 54 N·s/m, friction coefficient of 0.22 and contact radius of 7 mm are estimates. With those values maximum deflection is 8.33 mm and static deflection is 0.50 mm. Changing one parameter at a time by ±20% gives peaks between 7.36 and 9.59 mm. The contact radius has the strongest influence on lateral travel. [Tests](../../tests/specimen.test.ts) double the solve rate, compare energy and support height, and check the triangles of the moving bag at 30, 60 and 120 frames per second. The solver covers this single drop. It assumes a horizontal support and does not model individual mineral grains, crushing, slip from closed tongs or random releases against the sides.

The [folding workbench](../../src/world/fieldKit.ts) comes into use with the pilot’s arrival in the playable sequence. The [MESA frame](mesa.md) opened earlier, before the first descent from the ladder. In flight it also carried the television camera. Two [sample return containers](../../models/sampling.mjs) remain on the table, then move separately to the ladder and into the cabin. The [tool catalogue](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=51) describes a 480 × 270 × 200 mm body, approximately 300 mm wide with fittings, a 2 mm shell and a lined volume near 16 L. The model uses a 480 × 270 mm footprint and 198 mm closed height before hardware. The case base mesh spans 487 × 351 × 210 mm with external fixtures, including a projecting film hook. Each separately moving lid has two cam levers by the four strap ends. The mechanism depicts closing and latching. It omits seal contact stress, leakage and the exact force needed to overcome dust in the grooves.

### Two hoists and the film recovery

The [closeout transcript and technical debrief](https://apollojournals.org/alsj/a11/a11.clsout.html) place the pilot aboard first. The bulk sample goes up the Lunar Equipment Conveyor. The film magazine falls during the first lift, is recovered with support from the ladder, and goes up secured to the second load. The latter also carries both capped cores, the bagged basalt and solar wind sleeve. The commander boards last. A [77.29 s reconstruction](../../src/flight/closeout.ts) compresses these operations. Physical hardware passes from the table to the hands, transfer line and two separate cabin positions. The [line solver](../../src/world/boarding.ts) follows the moving hands and case. It uses prescribed swing and guidance, without a friction or tension solution. A save made after the bulk opportunity in an earlier version retains its original one-case route and tally.

The lunar surface camera carried [Hasselblad magazine 40/S](https://apollojournals.org/alsj/a11/a11LM-Cams-Mags.html). [Frame AS11-40-5970](https://apollojournals.org/alsj/a11/AS11-40-5970.jpg) shows light intrusion around removal from the camera. The [simulated magazine](../../src/world/film.ts) comes off the camera at the table and detaches from the first load 20.28 s into boarding. On the nominal ground profile its centre falls $h=2.5952$ m. At $g=1.62422$ m/s² a release from rest gives $t=\sqrt{2h/g}=1.788$ s and $v=\sqrt{2gh}=2.9035$ m/s. A 60 Hz second difference in rendered centre position recovers 1.62422 m/s². The release point, zero initial speed, tumble, 0.382 s rebound and dust fan are assumptions. Photography and dark-slide handling are abbreviated. Two prompts at 24.78 and 35.00 s cover recovery and fastening. The second lift starts at 45.92 s.

The [access model](../../src/world/lander.ts) uses a [32 inch square hatch](https://www.nasa.gov/wp-content/uploads/static/history/alsj/LM10HandbookVol1.pdf#page=21) and [nine-inch ladder rise](https://www.nasa.gov/wp-content/uploads/2023/12/ochmo-tb-022-apollo-lunar-lander.pdf#page=6). [Boarding checks](../../tests/boarding.test.ts) sweep both suited figures and both glove resolutions through the opening, follow the handles and case crossings and check that both figures remain aboard. The pressure frame is a rectangular clearance approximation. The hatch and latch are animated without force feedback. The cabin, load positions and rail grips are reconstructed from limited evidence.

## 4. Surface instruments

The [EASEP crew handbook](https://apollojournals.org/alsj/a11/a11EASEPHandbkCrew.pdf) supplies dimensions, deployment sequence and alignment tolerances. The [flight transcript and crew debrief](https://apollojournals.org/alsj/a11/a11.clsout.html) record several departures from the plan. The pilot opened the quadrant II bay with the white release tape and chose manual extraction. The spring came off the release string on the second package. The pilot pulled the pin by hand, secured the doors and carried the seismometer on the left and reflector on the right, as in [AS11-40-5942](https://apollojournals.org/alsj/a11/AS11-40-5942.jpg).

The crew paths, temporary set-downs, timing and reach transitions are fitted in [operations](../../src/flight/operations.ts) and [instrument poses](../../src/world/instruments.ts). The game gives 38.72 s for unloading, [28.32 s for carrying](gait.md#carrying-the-seismic-package-and-reflector) and 34.42 s for deployment, with additional walking, player holds and alignment time. The [equipment audit](equipment.md) describes how each pallet unlocks and where the pilot's hands support it.

| Location relative to Eagle in metres | Approximate map (west, north) | Game (west, north) | Offset |
|---|---|---|---:|
| Laser reflector | (7.13, −20.36) | (7.20, −20.605) | 0.255 m |
| Passive seismic station | (6.55, −27.72) | (6.83, −27.09) | 0.689 m |

The estimates were read from the [Apollo 11 photogrammetric map](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11Photogrammetry.html). The offset avoids small synthetic pits below the DTM sampling scale. A 5 × 7 support-plane check for each package finds residuals ranging from −16.45 to +6.00 mm for the reflector and −12.87 to +9.81 mm for the seismic package. Negative values are local penetration into the interpolated soil. Positive values are gaps. The approximation fits a plane and allows small roughness. It omits bearing stress and permanent indentation under each foot.

### Laser ranging reflector

The commander takes the pallet on end, removes the boom and pin, extends the handle, throws the dust cover clear, turns the handle through 45° and uses a 9.5 in extension to set the tilt. The pallet is tipped onto its feet. The game exposes two axes during the compass and bubble check. It uses the crew handbook’s ±5° criterion for each, with automatic settlement on Easy. The fixed Earthward detent is **23.47°**, a site approximation. Earth’s apparent position changes with lunar libration.

The [flight data](https://ilrs.gsfc.nasa.gov/missions/satellite_missions/current_missions/ap11_reflector.html) and [NASA RP-1317, reflector](https://apollojournals.org/alsj/RP-1994-1317.pdf#page=59) specify 100 fused silica corner cubes. The generated 10 × 10 array has 38 mm clear apertures and 43.2 mm outer retainers. The angle-dependent glass shader represents the front surfaces. Three-dimensional optical propagation, diffraction, laser link loss and thermal distortion are omitted.

### Passive seismic experiment

The pilot’s steel ball runs to the rim of a bowed level. A visual check precedes mast extension and opening of the two panel banks. [AS11-40-5947](https://apollojournals.org/alsj/a11/AS11-40-5947.jpg) shows the partially deployed state. The western bank opens first. A hung-up latch delays the other. The transcript’s left and right depend on where the astronaut stands. The model preserves the side seen in the photograph.

The [NASM dimensional reference](https://apollojournals.org/alsj/a11/a11PSEP_NASM.jpg) and handbook informed [the hardware meshes](../../models/instruments.mjs). The instrument deck is about 610 × 667 × 229 mm. Six hinged panels each contain 420 visible cells, 2,520 in all. The 30 × 14 visual arrangement represents the specified count. Wiring is illustrative. The 603 × 330 × 12.7 mm panel body grows to 624 × 331 × 25.5 mm with hinges and fixtures. The lowest of 35 test points per wing is 59.33 mm above the ground at full extension. An independent check samples the edges during deployment [in the equipment audit](equipment.md). The model includes mast alignment, gnomon, dust detector, recoil, retaining hardware and a separate persistent cover. It omits the operational seismic signal, thermal response, battery night cycle and solar array output.

### Numerical checks on the handling

[The instrument regression tests](../../tests/instruments.test.ts) and audit trace each simulated frame at 60 Hz. A 35,224-sample check over four breathing offsets found a **0.091 mm upper bound** on the distance from the glove’s handle centre to its adjusted target. The anchor check excludes approach and release. The solver can move targets by up to 39.26 mm for surface contact. The largest separation from an original target with a fully curled glove measured 36.22 mm. The independent [surface checks](equipment.md) compare the hand with the hardware. None of these measurements give finger pressure.

The largest motion among the five tracked equipment origins is 2.692 m/s against a 3.5 m/s continuity limit. The free cover’s vertical second difference agrees with $-g$ to better than $10^{-5}$ m/s² across its sampled airborne segment. A separate check keeps the boot centreline segments at least 152.4 mm apart during the deployment. Objects retained after setup include the cover, booms, pins and opened panels. The checks apply to the assisted path, including the west-first sequence. They cannot exclude all intersections at arbitrary manual approach angles.

### Gloves, cuffs and shaft alignment

The [Smithsonian’s flown left glove](https://airandspace.si.edu/collection-objects/glove-left-a7-l-extravehicular-apollo-11-armstrong-flown/nasm_A19730040002) measures 318 × 146 × 140 mm in its collection pose. The [EMU handbook, §2.3.1.6](https://ntrs.nasa.gov/api/citations/19730064704/downloads/19730064704.pdf#page=43) describes the protective layers, metal weave and coated surfaces. [Preflight photographs S69-38898 and S69-38937](https://apollojournals.org/alsj/a11/images11.html) show the respective left cuff cards. The [Sculta model](../../models/gloves.mjs) generates a tapered white thermal cuff over a recessed disconnect, a Chromel-R shell, stitched welts, a thumb gusset and pale silicone fingertips. Each crew role gets an abridged in-game checklist. With its unbent wrist and relaxed, partly curled fingers, the fitted glove measures about 318 × 159 × 189 mm. The different forearm fit, thumb spread and resting curl limit direct dimensional comparison. Finger lengths and joint angles are estimates.

The [grasp solver](../../src/world/handPose.ts) moves the elbow and wrist around a fixed hand target. It limits forearm roll to 90° of supination and 75° of pronation, wrist bend to 56° of extension and 57° of flexion and lateral wrist movement to 30° each way. The [digits](../../src/world/glove.ts) have three moving segments each. In a section normal to a shaft, the finger aims at a tangent to a circle of radius $r_{handle}+r_{pad}$. The thumb moves in opposition. The two meshes share identical joint pivots and 11-bit skin weights. Close inspection uses 35,252 triangles and distant views use 6,464. The same poses drive shadow geometry, colour, visor reflections and picking.

- The [mesh test](../../tests/gloves.test.ts) applies the compiled vertex weights to both resolutions for eleven handle radii from 4 through 21 mm. For each digit, the closest vertex’s radial gap or overlap is below 1.8 mm in the straight cylindrical fixture. This checks the wrap geometry. It cannot establish clearance for a trigger, cross-pin or irregular strap.
- The [60 Hz arm and trunk sweep](arms.md#measurements) measured 254,650 arm poses after introducing the garment limits. All engaged hand centres were within 0.091 mm of the target after contact adjustments. Of 80,274 closed grips, 62,611 were within 3° of their prescribed axis. The largest axis mismatch was 58.98° on the pilot’s right during closeout. Exact centre alignment can coexist with a visible mismatch at the edges of a grip.
- The [boarding test](../../tests/boarding.test.ts) checks animated glove vertices against the opening and the door. The [equipment audit](equipment.md) measures separate solid surfaces on the cargo and collector. Contact errors and sampling intervals differ between these tests.
- Condensed transfers, moving cloth, contact pressure, soft finger pads and interactions between two hands remain approximate. The solver has no feedback from measured grip forces.

## 5. Flexible materials

### Continuous suit cover

The [flown A7L photographs](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/A11BA-Flown-Suit.html) show the zipper passing from the neck, down the back, between the legs and up under the front flap. Steel-cloth patches protected the back where the pack rubbed. The sewn left pocket and right access flap differ. [Suit bellows](https://apollojournals.org/alsj/alsj-SuitConvolutes.html) accommodated elbow and knee bends. These observations constrain the visible construction. The exact pattern, wrinkle wavelengths, flexural stiffness, padding and hidden pocket reinforcement are reconstruction choices.

The [cut and seam graph](../../src/cloth/suitPattern.ts) has **4,525 moving points, 13,452 unique edges and 8,924 triangles**. The 36 edges around each shoulder cut are the first edges of the sleeve itself. The two legs share an eight-edge seam below the pelvis. Counting $V-E+F=-3$ and walking the boundary loops gives one connected surface with five openings, one each at the neck, wrists and ankles. [Regression checks](../../tests/cover.test.ts) also verify orientation, continuity at bends, collar and cuff attachment and every texture seam in the GPU index buffer. The separate light cabin clothes still use individual panels.

The [moving restraint](../../src/cloth/coverShape.ts) follows the joint centres, transports the sleeve around the shoulder and pays out cloth on the outside of a bend. The [outer layer](../../src/cloth/cover.ts) integrates displacements from this support at 60 Hz. Two alternating extended position-based dynamics passes apply 17,977 constraints with fixed neutral lengths. The effective compliances per unit inverse mass are $0.000078$, $0.00043$ and $0.0019$ s² for seams, bias and bending respectively. Gravity is resolved in the moving frame. A finite loft bounds the free displacement before contact. [The pocket gusset](../../src/cloth/pocketBinding.ts) has 216 additional moving points. Its inside rim is fixed to the trouser seam and the outside rim to the working pocket and its two tapes. The rear wall excludes the thigh from the cargo volume.

The GPU receives one lossless XYZ frame for the outer cover. All 4,814 texture corners, including duplicate addresses across panel seams, refer to the same 4,525 positions and normal samples. Each [vertex](../../src/gpu/surface.wgsl) reads the position and four material neighbours. A fold responds to compression measured against the neutral spans. The shadow, selection and colour passes use identical geometry. The pressure cover is interactive, so these live frames have no lossy video codec.

Run `HZ=60 node --import tsx scripts/audit-garments.mjs` from the project root. The [audit](../../scripts/audit-garments.mjs) solves the pilot and commander separately along their ladder and hatch paths. On 21 December all three runs included the [gathered trouser hems](suits.md#lunar-overshoes). Each input rate uses the same fixed cloth step.

| Quantity | 30 Hz | 60 Hz | 120 Hz |
| --- | ---: | ---: | ---: |
| Garment poses | 1,537 | 3,074 | 6,146 |
| Faces checked | 13,716,188 | 27,432,376 | 54,846,904 |
| Smallest triangle area, mm² | 0.173 | 0.039 | 0.033 |
| Minimum frame clearance, mm | 5.4 | 5.4 | 5.4 |
| Minimum open-door clearance, mm | 4.0 | 4.0 | 4.0 |
| Minimum thigh to pocket back clearance, mm | 3.0 | 3.0 | 3.0 |

The pocket binding error at either rim stayed below 0.000011 mm in those samples. These tolerances measure roundoff at shared attachments and the modeled margins on the two box-shaped obstacles. They do not bound every face between frames. Edges can fold to less than a millimetre and stretch where real fabric would expose additional folds. The simulation lacks a gas-volume solve, pressure-dependent joint torque and general cloth self-contact. [The arm checks](arms.md#sleeve-liner-and-hoses) cover selected reaches.

A WebGPU [boarding replay](../../scripts/check-boarding.mjs) recorded 1,895 camera samples at each of 1,512 × 924 and 412 × 892 with both crew and both boxes retained through sealing. See [the pilot climbing](../../artifacts/checks/suits/boarding-pilot-climb.png), [the same cover through the hatch](../../artifacts/checks/suits/boarding-pilot-crawl.png), [the phone view](../../artifacts/checks/suits/phone-boarding-pilot-crawl.png) and [the commander following](../../artifacts/checks/suits/boarding-commander-climb.png).

### Boarding on 21 December

The [offline replay](../../scripts/check-boarding.mjs) in `41f892f` starts at the basalt and follows both astronauts into Eagle. It uses the actual controls, lets the crew complete both pauses at the film magazine and waits for the camera to finish moving through the helmet, TV and director choices. On `3d25261c51d5521` the 1,512 × 924 desktop and 412 × 892 touch emulation each recorded 1,894 samples over 94.40 seconds of boarding. The longest gap was 0.05 seconds of simulated time. Both reached job 13 complete with no reported errors.

### Flag and solar wind collector

The [flag solver](../../src/cloth/flag.ts) uses the science report’s 36 × 61 inch nylon stock. The visible panel has a 0.83 m hoist based on the [photographic measurements](https://www.apollojournals.org/alsj/a11/a11Photogrammetry.html#4.4). The 1.1938 m support leaves 1.1328 m between the hinge and the end fitting. That is 26.9% shorter than the 1.5494 m fabric width. The [equipment audit](flag.md) describes two pulls on the stuck slider. Gravity, the accelerating support and bending memory drive the cloth. There is no wind.

The simulation runs at 90 Hz on a 49 × 31 grid. Each step has six constraint iterations and 30 yarn-length projections, rising to 100 projections during unfolding. The rolled starting shape, damping, stitch spacing, crease directions and stiffness are estimates. Free vertices are constrained outside the swept sleeve. This leaves possible intersections between triangles, especially within the roll. The sheet has no general self-contact solver.

The [geometry video](../../src/cloth/geometryVideo.ts) stores quantised changes to spatial cosine coefficients of the three displacement channels. The [codec tests](../../tests/cloth.test.ts) compare every point against the live solver, verify pinned boundaries and repeat out-of-order seeks. A final radial projection removes small sleeve intrusions after interpolation. Suit contact runs against the current poses. Before suit contact, the replay test checks all 3,111,840 free vertex samples for sleeve clearance. The largest sampled positive edge-length residual was 8.31% with RMS below 1%. This is the geometric residual on a coarse discretisation, independent of the position errors below.

| Flag replay quantity | Observed | Test limit |
|---|---:|---:|
| Samples over 24 s including endpoints | 2,161 | 2,161 |
| Spatial error RMS | 0.292 mm | Below 0.33 mm |
| Largest spatial error | 4.857 mm | Below 5.4 mm |
| Compressed asset | 1,149,496 bytes | 34.27× smaller than all XYZ float samples |

The ratio includes gzip compression. It compares positions only. The result measures fidelity to the chosen numerical model. It cannot establish how closely real nylon moved or what another garment would compress to.

The [solar wind experiment](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=173) used 1.40 m of aluminium foil, 1.30 × 0.30 m exposed, for 77 minutes. The [reel](../../src/cloth/collector.ts) follows the investigators’ 15 µm foil thickness. An earlier 1.5 mil figure would mean 38.1 µm. For length $L$ left on a spindle of radius $r$ and foil thickness $d$, the outer radius follows $R^2=r^2+Ld/\pi$. With a 13 mm spindle, the diameter change is small. The game retains the shaft and stores the wrapped foil in a protective sleeve. A 23 × 193 sampled mesh spans 1.3821–1.3991 m measured along straight edge chords at nine reel settings. The tightest turns account for most of the shortfall. The actual experiment’s ion capture, foil tearing and exact wrinkle pattern are outside the model.

## 6. What remains uncertain

The strongest checks here are event order, selected masses and dimensions, catalogue provenance, the local gravity solution and continuity of motion and equipment. The largest open uncertainties include astronaut-specific biomechanics, suit stiffness and grip forces, the exact location and shape of individual rocks, unsurveyed sub-metre ground, contact pressure, soil deformation, ejected dust velocities, and the exact visual sequence between still photographs. The compressed chronology and selected samples make this a playable reconstruction. A full physical replication would need more independent observations than these sources supply.

