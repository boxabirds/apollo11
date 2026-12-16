# From lunar soil to the return box

16 December 2026

Watch the low edge of the pan during the first bulk cut. Some soil enters the box scoop, other material piles up or rolls around the cheeks. As the commander turns the scoop over the weigh bag, clumps lose support at different times. A hard fragment can pass through the opening before the last grains leave the pan. The counter advances with material crossing the rim.

These are **precomputed particle contacts** for the five scheduled hoop sweeps and 22 scheduled box-scoop strokes. The player authorises each action or lets the crew assist. The game can pause at the blade or immediately before the roll, change speed, seek a mission time or reopen a saved game without advancing an independent particle clock.

## Evidence and reconstruction

- The [contingency sample film analysis](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11ContingencySample.html) identifies five collection locations. [JSC 12522, table 2, printed pages 20–21](https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf#page=27) gives 492.12 g of fines and 523.17 g in twelve basalt and breccia pieces. The solver starts with those twelve masses. The division of small pieces between strokes and the depth of each bite are estimates.
- The [Apollo 11 mission report, §11.1.6](https://sma.nasa.gov/SignificantIncidents/assets/apollo-11-mission-report.pdf#page=208) estimates 22 uses of the large scoop and describes spillage. The [journal and technical debrief](https://apollojournals.org/alsj/a11/a11.mobility.html) describe walking to sunlit ground for rocks and fines, carrying the scoop back and emptying it into the bag.
- [SP-214, p. 115](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=115) gives 14.6 kg for the bulk sample. The later [sample catalogue, table 2](https://an.rsl.wustl.edu/apollo/data/A11/resources/A11_SampCat.pdf#page=27) gives 14.8974 kg for ALSRC 1003, including 3.7415 kg of individually listed loose rocks. The game uses the preliminary total for calibration and a 3.741 kg reconstructed distribution of larger fragments. The 22 visible bulk fragments are a representative grouping. Their individual sizes, number per trip and locations were not recovered from the film.
- [Allton, JSC-23454](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=29) gives the scoop shape and size. The box measures 93 × 152 × 152 mm. The [weigh bag dimensions](https://www.lpi.usra.edu/captem/lsac/alltonLunarToolCatalog.pdf#page=71) use a similar bag as a guide. The [Sculta scoop, support and grains](../../models/bulkTools.mjs) share their dimensions with the contact model.
- [NASA’s lunar surface data book](https://ntrs.nasa.gov/api/citations/20220015275/downloads/ACD-50044%20Lunar%20Surface%20Data%20Book_100622.pdf#page=22) gives a reference soil weight density of 2,470 N/m³. Dividing by local gravity gives about 1,520 kg/m³. The two fitted effective bulk densities are 1,500 kg/m³ for the hoop and 1,650 kg/m³ for the box. The 3,100 kg/m³ particle density converts parcel mass to excluded solid volume. The empty space between parcels lowers the bulk density.
- [Apollo 11 fines](https://www.lpi.usra.edu/meetings/lpsc2000/pdf/1306.pdf#page=1) include particles far smaller than a rendered grain. [NASA’s sample acquisition work](https://ntrs.nasa.gov/citations/20200001431) provides a precedent for modelling discrete contacts. A [laboratory excavation study](https://www.mdpi.com/2226-4310/12/4/315) uses friction coefficients of 0.75 and 0.5 for particle pairs and a scoop. The parameters below represent coarser, more dissipative clumps. No coefficient of restitution, breaking threshold or per-trip yield has been measured for the simulated stroke.

## What moves the grains

The [initial bed](../../src/sampling/simulation.ts) partitions the disturbed volume into irregular cells. A cell becomes mobile as the blade reaches it. A hard fragment already protruding through the surface displaces a spherical cap of surrounding material. For a blade width $b$, stroke $L$, mean depth $\bar d$, stone radius $r$, buried height $h$ and fragment mass $m_r$,

$$
d(u)=6\bar d u(1-u),\quad V_c=\pi h^2(r-h/3),\quad
m_{\rm disturbed}=\rho (bL\bar d - V_c)+m_r .
$$

The [hoop](../../src/sampling/pouch.ts) has a 46.5 mm internal radius $R$. Its depth $d$ rises and falls sinusoidally along the stroke. The cut area at each station is the circular segment

$$
A(d)=R^2\arccos\left(\frac{R-d}{R}\right)-(R-d)\sqrt{2Rd-d^2}.
$$

Midpoint quadrature over the 421 mm stroke gives the fine volume before displacement by the rocks. The [rendered terrain](../../src/gpu/surface.wgsl) follows the same edge and stroke. The terrain stores the imprint independently of the short-lived motion.

The [contact integrator](../../src/sampling/granular.ts) advances translations, rotation and free flight at 240 Hz in the pan and 180 Hz in the pouch. It sorts active bodies by height, tests overlapping pairs and applies four contact passes per coarse step. A tool collision uses the relative velocity at the point of impact, including rotation of the metal. For approaching surface speed $v_n$, reduced mass $m_*$ and restitution $e$,

$$
J_n=-(1+e)m_* v_n,\quad |J_t|\leq\mu J_n,\quad
I=\frac{2}{5}mr^2 .
$$

The normal impulse, limited tangential impulse and angular resistance act on both members of an active pair. Restitution switches to zero below 0.041 m/s. Nominal particle-pair friction and restitution are 0.70 and 0.22. The pan values are 0.45 and 0.23. Rolling and torsional resistance are limited by 0.39 times the normal impulse and the effective radius. Ground, the cloth envelope, scoop cheeks, sloping lip and rounded hoop have individual contact tests. The solver checks support against earlier loads before adding a newly settled layer.

The [fine population](../../src/sampling/dispersal.ts) can separate from a rotating clump during shearing at the lip or tipping into the bag. Six opposite grains each take one thousandth of the original mass. Their centre-of-mass velocity equals the parent velocity. Tangential speed preserves the released share of angular momentum. Part of the remaining rotational energy separates the grains and the rest dissipates. The split waits for clearance from neighbours. Tiny grains then collide with one another, moving clumps, metal, bag, earlier deposits and ground. Extra time subdivisions follow the cutting edge during rapid tool motion. The larger population drives the smaller after separation. The small grains do not impart recoil back to the larger bodies.

In vacuum, each flight segment uses $\mathbf p_1=\mathbf p_0+\mathbf v_0\Delta t+\mathbf g\Delta t^2/2$. No horizontal acceleration targets the bag. The 1.22 s cutting stroke continues into a lift with matching edge speed. The commander spreads the turn over the return walk and rolls the pan through 149° above the opening. A second hand braces the shaft. The hoop sweeps take 2.32 times the previous action interval to keep the load in the pouch. Checklist positions and ground elapsed time anchors are unchanged.

## What takes the impact

The [lower hoop and film](../../src/sampling/bagSupport.ts) give way when grains strike the floor or the pile. The upper hoop stays on the table. Let $x$ be the downward displacement from the empty bag, $m$ the settled payload and $M=m+0.054$ kg the effective moving mass. During contact a particle can change the speed of the lower hoop. Between contacts the solver integrates

$$
M\ddot x=mg-c\dot x-kx\left(1+\frac{x^2}{a^2}\right).
$$

The 54 g effective frame, $k=1,450$ N/m and $c=54$ N·s/m reuse the estimates from the [documented specimen drop](../../src/flight/specimen.ts). The cubic term models tightening film under a larger distributed load. The 10 mm scale $a$ is an assumption. No instrument recorded a flight load curve for this bag.

The force solve uses backward Euler. The inverse normal mass of a clod against the moving layer is $1/m_p+n_y^2/M$, with clod mass $m_p$ and contact normal component $n_y$. Each coarse contact applies equal and opposite vertical impulses. A resting parcel joins the moving mass inelastically. During each pour the coarse solution represents the parent mass before fragmentation, so the fine solver does not add a second reaction. The next pour starts with the actual retained mass after separation. Previously deposited fines and clumps are obstacles in the moving frame.

The first pour displaced the floor by 2.78 mm at peak. Its 660.709 g payload then held the floor 0.736 mm below the empty position. The final 14.634 kg load gave 9.03 mm of static extension. Once the commander takes the bottom hoop, the glove braces it for rotation into the case. This handoff uses the animation's grip interval. The spring is solved only during vertical filling at the table.

The [support tests](../../tests/bag-support.test.ts) check impulse and energy on level and inclined contacts, the static load after all 22 pours, the film on replay, and agreement between the binned and exhaustive scans of a deep pile. The saved floor trajectory retains the instant before first motion and resolves changes to within 0.016 mm. A particle remains in inertial coordinates until its last contact. Its stored seat height then moves with the hoop. Across the 11,967 captured bulk parcels the reference change added less than 0.001 mm of discontinuity. Reconstructing all 22 pile heights from the packed terminal points agreed with the solver to 0.125 mm.

## Mass and motion checks

| Collection | Disturbed | Retained | Left on the surface | Historical comparison |
|---|---:|---:|---:|---|
| Five hoop sweeps | 1.116774 kg | 1.011267 kg | 0.105507 kg | 4.02 g below the catalogued 1.01529 kg |
| Twenty-two pan cuts | 19.416298 kg | 14.633566 kg | 4.782732 kg | 0.23% above the preliminary 14.6 kg and 1.77% below 14.8974 kg |

The digits above make the ledger reproducible. Cut depths were calibrated using the historical totals. The agreement does not establish independent predictive accuracy. Material outside the bag includes disturbed soil that never entered the pan. The historical mass spilled in transit is unknown. The [surface audit](surface.md#3-the-collection-and-the-two-return-boxes) includes the drive tubes and documented specimen.

- The nominal run tracks 14,233 bodies. Of 942 grains detached at the cutting edge, three were recovered in the pouch and 44 reached the pouring interval. The solver followed 9,782 loose grains through that interval. The final weigh-bag pile reaches 342 mm above the lower hoop. For each pour, summing the residual kinetic energy of each parcel relative to the support at the instant of capture gave less than 4.57 μJ.
- The [regression suite](../../tests/sampling-soil.test.ts) checks normal impulse, angular and linear momentum, breakup energy, the hoop opening, all 27 mass balances before and after each fracture, free-flight acceleration and the effect of varying friction. A 4,096-strip independent depth integral including displaced caps gave at most 0.514 mg error against the rounded bulk ledger.
- A full 60 Hz arm trace covered 68,571 frames and 81,622 closed grips. No joint stop failed or closed marker missed its adjusted target by more than 1 mm. The [equipment probe](equipment.md) checked 27,079 bulk frames, 47,316,914 tool vertex samples and 81,066,438 glove vertex samples. The pan clears the rim by 44.60 mm and the tether by 24.13 mm. Sliding the left grip 16 mm up the shaft removed a 4.97 mm socket overlap. The residual tether hinge overlap during packing was 3.77 mm in this sweep. The [pocket test](../../scripts/check-pocket.mjs) found zero penetration in 35,886,912 glove samples at 60 Hz. The hoop grip allows up to 3.45 mm of local compression.


### Sensitivity to numerical and material assumptions

The figures below measure the primary population at the end of acquisition, before later transport losses. Blade positions and initial bed stay fixed. The pan columns are kilograms lifted clear at local time 10.25 seconds. The first three use contact friction 0.45.

| Cut | 120 Hz | 240 Hz | 480 Hz | 240 Hz, friction 0.35 | 240 Hz, friction 0.55 |
|---|---:|---:|---:|---:|---:|
| 1, first | 0.67188 | 0.67210 | 0.68875 | 0.67069 | 0.67534 |
| 6, deepest | 0.94275 | 0.91815 | 0.89320 | 0.93551 | 0.91157 |
| 20, shallowest | 0.46441 | 0.49861 | 0.51595 | 0.50752 | 0.50443 |

Doubling the pan solver frequency changes these lifts by up to 3.5%. In the five hoop cuts, 90, 180 and 360 Hz retained 0.94086, 1.01131 and 1.03067 kg before fragmentation. At 90 Hz one hard fragment escaped. Changing hoop bulk density by ±10% at 180 Hz gave 0.96350–1.04555 kg. Grain paths and the last few percent of mass are sensitive to modelling choices. The nominal contact solve runs independently of the display rate.

## Playback and limits

The [cache generator](../../scripts/sample-cache.mjs) reduces 10,271,535 sampled states to 530,498 knots. It keeps the full acceleration term in 108,879 free-flight intervals. Before quantisation it bounds centre error at 0.48 mm and the fitted rotation error at 1.14 mm at the representative edge. Coordinates use 1/4,096 m units and orientations are renormalised from four signed bytes. The compressed offline file is 5,228,222 bytes. Running the generator again matched the decoded asset and mass ledger exactly on the same host.

The [WebGPU path](../../src/world/soilSamples.ts) evaluates a particle in its local survey, carried-tool or receiving frame. Rendered meshes use the solved orientation. Remote clods use a simpler angular shape and subpixel particles can be culled. The controls continue to use the ordinary [mission clock](../../src/flight/eva.ts). A pause, JSON restore, GET seek and 30, 60 and 120 Hz steps all reproduced the same pour within 0.1 mm in the replay check. With an offset landing the tool, bag and captured material move together. Resting debris is seated on the local ground. A different slope does not trigger a new contact integration. The bake uses the nominal landing elevation, prescribed crew path and a stabilised hand frame. Live carriage motion adds secondary motion to the held contents. Older saves keep already-recorded masses until an in-progress delivery is weighed again.

The procedural clods model a volume of finer material. Particle collision shapes are spheres even where visible facets are angular. Small clods may overlap during compaction. The bed outside a cut is a height field and deposits do not change the subsequent footstep support plane. The simulation omits particle-scale electrostatics, measured fracture toughness, pressure feedback to the hands and stress redistribution once the bag has been laid on its side. Previous settled layers move together in the vertical direction. Their internal arrangement stays fixed. The moving [pouch](../../src/cloth/pouch.ts) follows the convex support of recovered particles, while a rounded envelope stands in for the moving fabric during the contact solve. The bulk bag keeps its loaded cross section and follows the lower hoop and the settled height. The [glove contamination model](dust-evidence.md) tracks a separate optical layer.

Disposable headless Chrome profiles exercised ten close views and a return to the first cut. The first 1.77 seconds of the pour averaged 59.48 Hz at 1536 × 900 and 59.76 Hz at a 412 × 898 touch viewport on the same machine. Both showed 414 small grains in one frame. In each viewport the two hoop transforms gave 2.777 mm of deflection at first impact, 0.736 mm after settling and zero once packed. The final pour used 4,942 of 6,144 instance slots and at most 166 draw batches in these views. The phone-sized viewport tests layout and WebGPU behaviour. It does not measure a phone GPU or guarantee sustained full-screen rates.

## Reproduce the checks

Run from the project directory with the packaged assets available. The browser check takes a local game URL as its argument.

~~~sh
node --import tsx scripts/sample-cache.mjs
node --import tsx scripts/sample-cache.mjs --sensitivity
node --import tsx --test tests/sampling-soil.test.ts tests/bag-support.test.ts tests/bulk.test.ts tests/pocket.test.ts
node --import tsx scripts/audit-surface.mjs
HZ=60 BY_TASK=1 node --import tsx scripts/audit-arms.mjs
TASK=4 HZ=60 STEP=1 SAMPLE=11 ALL=1 node --import tsx scripts/audit-sampling.mjs
node --import tsx scripts/check-pocket.mjs
node --import tsx scripts/check-sampler.mjs
node scripts/check-soil-samples.mjs http://127.0.0.1:4196/
~~~

After changing a scoop path, friction, bed parameters or contact geometry, regenerate the offline trajectory and ledger together with `node --import tsx scripts/sample-cache.mjs --write`. The ordinary build uses those checked-in files.

