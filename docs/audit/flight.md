# Does the spacecraft fly the way it looks?

[A single flight](../../scripts/audit-flight.mjs) starts at crew ingress, uses assisted control through all 40 phases, and ends after recovery. No chapters are skipped. It caught two disagreements that individual engine tests missed. The stack accelerated on small settling motors invisible in the scene. Eagle lifted at the angle of its feet while its force vector was vertical. Both now use the flight solution. The most important remaining discrepancy is **a 12.72 km difference between the propagated and reported lunar ascent cutoff longitudes**.

```sh
node --import tsx scripts/audit-flight.mjs
node --import tsx --test tests/ullage.test.ts tests/ascent-frame.test.ts tests/lunar.test.ts tests/rendezvous.test.ts
```

The first command emits JSON and fails on missing phases, reversed thrust, unexpected inventory gains, missing jet packets, excessive force or map error and broken energy or mass balances. It requires the shipped terrain, with no browser or network. It uses a 30 Hz playback clock and the game's adaptive substeps. The reference run had 402,900 steps and touched water at GET 703,115.017 s. Counts can change as crew activity and camera timing develop.

The check reads the actual 16-float nozzle records and camera-independent map transforms from [World](../../src/world/world.ts). Scratch buffers substitute for GPU allocation. This catches the wrong end of a rocket firing or terrain moving in the wrong direction. It cannot establish that a plume is bright enough to see, that the camera has line of sight or that the GPU meets the [frame budget](performance.md). Run [the browser check](../../scripts/check-launch.mjs) against an offline-capable build for launch views. The [lighting audit](lighting.md) and [orbital observations](orbits.md) cover sky and limb transitions.

The offline staging build rendered 29 launch instants and 11 lunar-ascent instants in Chromium at each of 1512 × 924 and 412 × 892. The tests inspected exterior WebGPU packets and screenshots, with both settling events, release of the two cases, the first leveling jets and ascent clearance visible. These are desktop browser runs with a mobile viewport and touch emulation. Individual motors can be occluded by the stack from a given direction.

## Force direction and gravity

At each sample the check rotates consecutive local velocities into the same midpoint frame, differences them and subtracts gravity. It removes projected drag relative to the measured launch wind profile. Near the Moon it also removes the [gravity harmonics](lunar-orbits.md) on the legs that use them. It then compares the recovered specific force with the **opposite** of the rendered exhaust vectors. Speed alone would be misleading. During braking Eagle flies engine-first and can still gain downward speed.

| Check | Result in the guided flight |
|---|---|
| Launch through Earth departure | All sampled thrust added orbital energy after the hold-down interval |
| Lunar capture, circularization and descent through contact | All sampled thrust removed energy |
| Ascent and departure | Prograde overall. The first fraction of a second of ascent includes the eastward velocity of the lunar surface |
| Rendezvous and separation | Nine distinct Eagle translation burns and the separate four-jet Columbia clearance matched the recovered acceleration |
| Outbound and inbound corrections | Three inertial vectors agreed within 0.00001° after Earth rotation and view-basis transforms |
| Two-body coasts | Relative drift in specific energy and specific angular momentum stayed below 10⁻¹² during Earth parking and from lunar insertion to the first manoeuvre |

The three corrections can fall wholly within a compressed chart interval. The check advances a separate copy of that step to mid-burn. The main route keeps its original clock. Pure steering couples are checked separately in [the attitude tests](../../tests/attitude-jets.test.ts).

Across 3,980 powered comparisons the largest direction difference was **0.0207°**, during initial leveling. The frame shows the attitude at the end of a 1/60 s step while propulsion integrates its midpoint. The maximum relative force discrepancy there was 0.0016%. Elsewhere the sampled angles agreed within 0.00001°. Those small numbers measure consistency between code paths, not uncertainty in the historical thrust. Yawed service-engine burns and the initial ascent bank use only the in-plane projection. Descent additionally propagates lateral speed. The check inverts the local tangent rotation where the scene changes from planet-centred coordinates to metres at the landing site.

## Staging

The [AS-506 evaluation, table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=37) gives the S-II settling cutoff criterion of 75% thrust at 166.1 s and the spent S-IVB case release at 561.0 s. The fitted force curve crosses 75% at 166.105 s. The [nearby SA-507 manual, §V](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf#page=108) gives four equally spaced motors with 10° outward nozzle cant. [Section VI](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf#page=144) specifies two opposite, outward-canted motors on the third stage. The [exploded third-stage illustration](https://ntrs.nasa.gov/api/citations/19700026644/downloads/19700026644.pdf#page=3) distinguishes these from the permanent auxiliary propulsion pods.

The four interstage outlets and two skirt cases are [Sculta solids](../../models/saturn.mjs). Their [tests](../../tests/ullage.test.ts) intersect the actual nozzle rims with the six axes, check unobstructed exits and add the opposing radial components. The first four volumes can coexist with the combined F-1 field. The S-IVB gross ledger sheds 61 kg at case release. Both cases coast together axially relative to the accelerating vehicle and separate laterally. Effective axial plateaus of 336 and 32 kN, third-stage cant of 30°, shell dimensions, clocking, luminosity, outward speed of 2.8 m/s and tumble of 0.26 rad/s are estimates. The [full launch audit](launch.md) distinguishes the gross vehicle, liquid and engine-flow accounts. Retrorocket recoil is represented in discarded-body motion. It does not have individually resolved exhaust.

## Lunar liftoff and the map

### Initial attitude

The [crew account](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=57) describes about ten seconds of vertical rise before pitch-over. The surveyed ground, with the mound of the descent stage closed ([landing audit](landing.md#7-the-site-frame-and-where-eagle-stands)), places the cabin 3.38° off vertical at the site. The [Mission Report, table 9.6-IV](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=169) recorded 4.40° of pitch and 0.46° of roll. A fixed engine cannot point straight up at ignition. The [flight and display](../../src/flight/guidance.ts) use the two support angles, +3.376° of pitch and −0.213° of bank, relative to the local vertical. For the first six seconds each offset is multiplied by

$$w(u)=(1-u)^3(1+3u+6u^2-70u^3),\qquad u=t/(6\,\mathrm{s}).$$

The first term of this profile is a quintic change of attitude. The counter-steer cancels its integral because $\int_0^1u^3(1-u)^3\,du=1/140$. Both rate and acceleration vanish at the endpoints. This is a reconstructed maneuver, not a telemetry trace. Without counter-steer, simply flattening the slope leaves about 0.5 m/s of along-track speed. With it, the [slope test](../../tests/ascent-frame.test.ts) gives under 0.002 m/s residual horizontal speed on each axis at ten seconds. Peak angular speed during leveling is 2.83°/s. Projecting out lateral acceleration still omits about 0.80 m of estimated cross-track displacement. The early vertical speed near 52.4 ft/s exceeds the crew's approximate 40 ft/s figure.

The [ascent mass and duration targets](landing.md) determine gross flow from 4,848 lb over 434.88 s. Fixed thrust and effective specific impulse had already been fitted to those targets. Including the tilting loss moved cutoff 0.00314 s late on the nominal terrain. Solving again at that site gives 15,667.430 N and 315.94986 s, up 0.00091% together at fixed flow. Angular travel and speed are checks, not fitted by that adjustment. Existing in-flight saves without the two angles continue with their original radial burn and visual interpolation. The save regression serializes and resumes both models and verifies their separate retry points through rendezvous.

### Longitude at cutoff

[Tables 7-I and 7-II](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=116) give body-fixed east longitude and inertial speed and heading. An eastward-rotating Moon carries the surface beneath a westbound spacecraft. For longitude $\lambda$, west-positive inertial arc $\theta$ and angular speed $\Omega$, $\lambda_f=\lambda_0-\theta-\Omega T$. The 23.47314° E site, 12.99° E cutoff and 434.88 s ascent imply a 10.41682° westward arc in the planar approximation. The propagated value is 9.99719°, giving **13.40962° E**. At 0.73° latitude the cosine correction to 10.42° is under 0.001°. Allowing a non-westward heading would require additional travel.

The check bounds what steering alone can do under this model. Assume monotonic rise between radii $R=1{,}737{,}398$ and $U=1{,}755{,}921$ m. Use the fitted mass flow and round thrust **up** to 15,667.5 N. For the first six seconds allow 3.2° projected tilt along track, then vertical to ten seconds and the existing smooth turn through 51° to 53.1° over thirteen seconds. Steering after 23 s is unrestricted.

For acceleration magnitude $a$, let $X$ and $Y$ be the integrals of its along-track and radial components weighted by $T-t$. They have units of distance. With $\dot r\ge0$ and $\mathrm{d}(rv)/\mathrm{d}t=r a_x$, an upper bound on $|v|$ is its initial magnitude plus accumulated absolute horizontal impulse per unit mass. Denote that bound by $V$. Integrating $\ddot r=a_y-\mu/r^2+v^2/r$ twice gives

$$Y\ge 18{,}518\,\mathrm{m}+\frac{\mu T^2}{2U^2}-\int_0^T (T-t)\frac{V^2}{R}\,dt.$$

Subtract the largest permitted early radial contribution. At least 118.3 km of weighted radial acceleration remains necessary after 23 s. The length of the remaining weighted acceleration vector cannot exceed $L=\int_{23}^T (T-t)a\,dt$, about 331.2 km. Thus the remaining horizontal contribution is at most $\sqrt{L^2-Y_{\rm remaining}^2}$. For thrust at time $s\le t$, $r(s)/r(t)^2\le 1/R$. Adding the early horizontal allowance gives

$$\theta\le (X_{\rm early,max}+\sqrt{L^2-Y_{\rm remaining}^2})/R-\Omega T(R/U)^2.$$

The check uses conservative endpoint sums at 300 Hz. The upper limit is **10.398°**. It applies to this radial history envelope, elapsed time, early steering and thrust model. It makes no claim about what the actual spacecraft could achieve under a different thrust history or datum.

The former display forced the reported longitude during powered ascent. That made along-track terrain speed up to 7.12% high. The new frame follows the flown angle through insertion. A common orientation adjustment for Eagle and Columbia now reaches the next reported fix on the 3,020 s coast to the coelliptic sequence initiation manoeuvre. Without subsequent alignment, continued planar propagation would miss that fix by 0.48°, docking by 1.20° and the homeward ephemeris handoff by 4.22°. The adjustment affects the globe and sky orientation only. The encounter solver always propagates both orbits.

### Apparent terrain speed

Finite differences of successive world coordinates give the ground's along-track rate. Compare with the inertial transverse speed projected to the surface, including body rotation. Near landing, restore the moving spacecraft's terrain offset first. The figures below are peak absolute percentage differences for reference speeds above 50 m/s. They include fitted map alignment, projection and the sampling interval.

| Leg | Peak difference |
|---|---:|
| Earth ascent, worst stage | 0.450% |
| Parking and translunar injection | 0.193% and 0.751% |
| Lunar capture and coast in orbit | 0.125% and 0.207% |
| Descent orbit insertion and low pass | 0.019% and 0.046% |
| Braking and approach | 1.425% and 0.148% |
| Lunar ascent and first rendezvous coast | 0.261% and 0.431% |
| Trans-Earth injection | 1.161% |

Final descent remains below 0.020 m/s absolute difference. The inferred adjustments reach 6.93 m/s on the first rendezvous coast. The largest percentage residual is now in the projected braking arc. This comparison excludes free-camera motion, stars, near-pad scenery, chart animation and atmospheric entry.

## What the inventories establish

The test checks nonnegative tanks on every step and conservation across selected handoffs. Event masses come from the [launch](launch.md), [translunar and rendezvous](orbits.md), [landing](landing.md) and [entry](entry.md) ledgers. Detached structures and carried payloads change which vehicle the gauge describes.

| Integrated check | Result |
|---|---|
| Parking coast | 1,051 kg gross loss, 1,162 kg liquid depletion and 1,221 kg decrease in the deliverable budget |
| Translunar injection | 70,935.0 kg delivered. The sampled oxygen and hydrogen rates sum to within 0.01 kg of the gross debit |
| Service propulsion and service RCS | 16,205.66 kg and 254.01 kg spent. Long coast jet allowances use the reported aggregate |
| Descent | 3.355 kg gross loss beyond engine and attitude fuel, consistent with the 7.4 lb allowance |
| Ascent | 133.810 kg accessible at cutoff. The 5.443 kg difference between gross and usable losses matches the 12 lb allowance |
| Atmospheric return | 61.03 kg integrated shield loss and 106.14 kg CM jet firing and dump, plus the forward assembly and staged parachute equipment |

A second comparison integrates the displayed main-engine species flow from release. It subtracts the reduction in each tank inventory across that stage. These are discrepancies between two fitted quantities. Positive values mean the estimated flow exceeds estimated tank depletion.

| Leg | Fuel difference, kg | Oxygen difference, kg |
|---|---:|---:|
| S-IC | +5,763 | −9,440 |
| S-II | −905 | −357 |
| S-IVB first burn | −110 | −3 |
| S-IVB restart | −60 | −72 |

The largest raw difference is 2.04% on first-burn S-IVB hydrogen. The test allows up to 2.5% on fuel and 1% on oxygen as regression limits. Those broad limits are supplemented with tighter mass and species checks below.

### S-IVB mass closure

A tank can lose liquid while the spacecraft keeps the mass. The test subtracts gains in both tank gas spaces, helium bottles and the start sphere from the liquid loss. It adds settling propellant, dropped cases and auxiliary propellant. The rounded accounts in [AS-506 table 20-5](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=239) and [table 20-7](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=241) then give the following. Each row spans the ignition or end-of-decay times in the [inventory table](launch.md#s-ivb-liquid-inventory).

| Interval | Liquid loss, kg | Net gas gain, kg | Other loss, kg | Inferred gross loss, kg | NASA gross loss, kg |
|---|---:|---:|---:|---:|---:|
| First ignition to first decay | 31,458 | 61 | 71 | 31,468 | 31,469 |
| Coast to second ignition | 1,162 | 157 | 52 | 1,057 | 1,056 |
| Second ignition to second decay | 71,067 | 147 | 9 | 70,929 | 70,930 |

The 1 kg differences are consistent with rounding the individual entries. These rows compare NASA's reconstructed inventory boundaries. The game uses the same liquid endpoints and a 5 kg higher gross mass at second ignition to preserve the existing trajectory. The departure budget exceeds NASA's gross loss by those 5 kg. It falls 132 kg short of the full liquid loss. Of that difference, 59 kg has accumulated at the second cutoff command, followed by 73 kg during decay.

**First-burn hydrogen.** The earlier 125.11 kg gap included a 15 kg column mismatch at cutoff. Using NASA's best estimate consistently leaves 110.11 kg. [Table 20-9](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=244) charges 23 kg of hydrogen before ignition. The fuel tank gas mass rises by 33 kg and the start sphere gains 1 kg net. Allocating those two changes to hydrogen leaves **53.11 kg** of liquid depletion beyond the estimated main-engine flow. The engine oxygen estimate exceeds the corresponding liquid loss less retained gas by **23.87 kg**. For that comparison we assigned the 24 kg decrease in helium bottles to the 51 kg gain in oxidiser headspace.

The [neighbouring SA-507 manual](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf#page=117) describes warmed helium feeding the oxygen tank and gaseous hydrogen from the engine feeding the fuel tank. This supports the allocation as an approximation. The [AS-506 report](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=97) also records 0.19 kg of helium for engine control. [Section 7.10](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=109) places fuel pressure at the relief level during the burn. That establishes neither the relief flow nor the split between hydrogen and helium in the vent. The 966 kg parking vent estimate cannot be applied to this earlier interval.

As a sensitivity check the script subtracts cutoff from ignition inventories within each [table 7-3 column](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=108), expresses the result as liquid loss, then applies the same tail and gas corrections. The unexplained hydrogen change ranges from 7 to 163 kg. Oxygen ranges from −94 to +73 kg. These alternatives share data. The ranges describe sensitivity to the chosen reconstruction, without a statistical confidence level. The first-burn total unallocated mass of 29.24 kg also reflects approximating engine flow by thrust divided by a single steady-state exhaust speed during startup and shutdown. We retain the force, impulse and tank observations and report the residuals separately.

### Electrical and life-support chemistry

The simulated cell inventory used 15.623 kg hydrogen and 158.849 kg oxygen. The sum balances 139.619 kg of generated water plus 34.853 kg metabolic oxygen. Generated electrical energy of 393.944 kWh and 796.99 MJ of rejected heat close against the hydrogen higher heating value. The lowest sampled return bus was 27.76 V with 58.62 Ah entry reserve remaining at completion. [Electrical checks](power.md) cover individual batteries and switch faults. [Suit and cabin support](life-support.md), [thermal columns](heat.md), [command-module jets](cm-control.md) and [flotation](recovery.md) have their own scopes.

These balances check the bookkeeping within each system. The gross vehicle curves already include aggregate expenditures. Generated water, retention and venting do not feed a second moving centre-of-mass calculation. Combustion species are estimated from mixture and elemental balance. No exhaust spectrum, complete chemical kinetics, cryogenic slosh, propulsion feed network or per-wire electrical transient is established by this test.

## Tasks timed or flown by hand

These four moments use the original hand controls ([rules](../../src/flight/handsOn.ts), [turn](../../src/flight/entryTurn.ts), [tests](../../tests/hands-on.test.ts)). An untouched Easy flight and Auto play keep the planned instants.

| Task | What the record says | What the game does |
|---|---|---|
| Stop the engine into lunar orbit with the original controls | The computer stopped it. [Collins at 075:55:34](https://apollojournals.org/afj/ap11fj/12day4-loi1.html): “Shutdown, I'll get both Delta-V Thrust, Normal switches, Off.” He counted from 9 at 075:55:40. The residuals were not trimmed, because the second burn would put them right (075:56:20). | A cut from 8 s early to 5 s late leads to the powered descent in the tests. Each second moves the far end by about 15 km. The second burn then finds its own length and direction. |
| Stop the engine for home | [The journal](https://apollojournals.org/afj/ap11fj/21day6-tei.html) (135:26:16) thinks it likely that Collins's switches and the computer acted together. He threw them 2 s after the expected time. | Each second off adds about 23 m/s to the later course correction. The jets can afford about 3 s either way. |
| Launch Eagle | [Armstrong at 124:21:15](https://apollojournals.org/alsj/a11/a11.launch.html): “At five seconds I'm gonna get Abort Stage and Engine Arm. You're going to get Proceed.” So the tape's “Engine Arm, Ascent” is one switch, and there are three controls, not four. | Complete all three between 5 and 0. A missing step at zero fails the launch. Retry from 12 seconds out with the existing flight intact. |
| Turn the heat shield forward | [Collins in the debrief](https://apollojournals.org/afj/ap11fj/27day9-entry.html) yawed 45° left, let the service module go and yawed back in minimum impulse against the push of the water boiler. The crew's horizon check allowed 5° (194:24:43). Armstrong says the computer got control shortly before 400,000 ft. | The same 45° turn and the same 5°. The jets use the port forces of the [capsule control model](../../src/flight/cmControl.ts). The push of the vent, 0.05° per second squared, is an estimate. |

The first row applies to the original manual **cutoff** task. The late cutoff limit reflects how far the model can recover the trajectory before the scheduled descent. A real flight could have moved the landing instead.

[Medium and Hard with Cabin controls](guidance-computer.md) give the player the **ignition** decision for lunar orbit insertion. Comanche 055 sends the engine commands. The planned ignition time stays fixed. Missing the window fails the task. Retry restores the clock, computer and steering checks 12 seconds before ignition. Both that rule and the fixed liftoff window above follow [decision 4](../decisions.md#4-timing-and-retry--decided-by-the-owner).

[Practice](../../src/flight/practice.ts) keeps the start of each offered action, including separate reflector alignment, rock inspection and individual hammer blows. Pausing for **Practise a task** puts the flight aside while a copy runs. Returning restores the original flight. [Practice tests](../../tests/practice.test.ts) cover command boundaries, camera restoration and interrupted storage.
