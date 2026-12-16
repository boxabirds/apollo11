# Eagle from descent orbit to rendezvous

**Engineering check · 16 December 2026, after the landing was reworked.** The automatic run lands at mission time **102:45:39.93**, against 102:45:39.9 in the report. Contact is at **1.68 ft/s** down and **2.13 ft/s** to the crew's left, with 0.16 ft/s forward. The report gives 1.7 ft/s, about 2.1 ft/s and "negligible" forward speed. Eagle rests turned **13.3°** left of west. The computer aims **1,100 ft short**, among the blocks of West Crater, and the commander takes over at 102:43:13 and flies on. The speeds and heights of that run follow the pilot's readings on the tape, so they agree with the record by design. [Section 7](#7-the-site-frame-and-where-eagle-stands) and [section 8](#8-takeover-and-the-run-past-west-crater) give the evidence and the differences that remain.

## Repeat the run

~~~sh
node --import tsx scripts/audit-landing.mjs
node --import tsx --test tests/landing-run.test.ts tests/site-frame.test.ts tests/landing-engineering.test.ts tests/lunar-save.test.ts tests/lander.test.ts tests/lunar.test.ts tests/rendezvous.test.ts tests/journey.test.ts
~~~

The [audit script](../../scripts/audit-landing.mjs) uses the flight code and the shipped Tranquility Base terrain. It starts at descent orbit insertion, propagates through both guided phases, releases the hold at takeover and lets Easy fly without stick input. A second run starts on the ascent stage. Times are Ground Elapsed Time (GET) measured from Saturn V liftoff. The comparisons use one international foot = 0.3048 m, one nautical mile = 1,852 m and one pound of mass = 0.45359237 kg. A signed error is $100(q_{\rm game}-q_{\rm record})/|q_{\rm record}|$.

## 1. Descent orbit and powered flight

[Mission report tables 7-II and 7-V](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) give event states and engine increments. The [best-estimate powered descent vector](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=63) gives 49,376 ft, or 15,049.8 m. The operational target was 50,000 ft. Using the local reference inferred from the crew’s descent card, that height puts the vehicle at a centre radius of 1,749,941 m. This agrees within 2 m with 6.4 nmi in table 7-II **if** that entry uses the 1,738,090 m R2 sphere. The [lunar orbit audit](lunar-orbits.md) explains the evidence and uncertainty. The global mean radius remains 1,737,400 m.

[Guidance](../../src/flight/guidance.ts) chooses in-plane pitch angles for circularisation and descent orbit insertion. The simulation integrates the four-term Apollo R2 gravity field through powered descent ignition. The descent engine rises from 13% to 40% on a one-second ramp, integrated analytically through partial steps. The centre of the ramp follows from 265.7 lb of engine flow in the 30 s firing. It occurs at 14.18 s, against [about 15 s in the propulsion account](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=179). The coast begins with the actual remaining mass and velocity. It delivers the following powered descent speed without a corrective impulse.

| Quantity | Flight record | Easy at 60 Hz | Difference and interpretation |
|---|---:|---:|---|
| Descent orbit insertion speed | 5,364.9 ft/s | 5,356.71 ft/s | −0.153%, check |
| Descent orbit engine increment | 76.4 ft/s | 76.419 ft/s | +0.025%, fit |
| High × low at insertion cutoff | See [timing and datums](lunar-orbits.md) | 58.137 × 8.630 nmi | Instantaneous ellipse above the targeted site |
| High × low at powered descent ignition | 58.5 × 7.8 nmi | 58.707 × 7.832 nmi | +0.35%, +0.42% above the same reference |
| Powered descent initiation speed | 5,564.9 ft/s | 5,563.04 ft/s | −0.033%, integrated |
| High gate height | 7,129 ft | 7,128.982 ft | Within 0.02 ft, fit |
| High gate sink | 125 ft/s | 125.000 ft/s | Within 0.001 ft/s, fit |
| Takeover, attitude hold | "Approximately 600 feet" at 102:43:13 | 541 ft above datum, 572 ft clearance, 18.0 ft/s down, 65 ft/s forward | Fitted to the readings either side, see section 8 |
| Program 66 | 102:43:22, "approximately 400 feet" | 438 ft, 11.2 ft/s down | The display changes from program 64 to 66 here |
| Powered descent engine increment | 6,930 ft/s | 6,980.53 ft/s | +0.73%, check |
| Touchdown | 102:45:39.9 | 102:45:39.93 | 0.03 s late |
| Gross mass at touchdown | 16,153.2 lb | 16,152.56 lb | −0.004%, mass budget fit |
| Total descent engine propellant used | 17,414 lb | 17,412.33 lb | −0.010%, mass budget fit |
| Contact speed down | 1.7 ft/s | 1.683 ft/s | −1.0%, follows the called rates |
| Contact speed sideways | About 2.1 ft/s to the crew's left | 2.13 ft/s to the left | Set by the last fifteen seconds of the run |
| Contact speed forward | Negligible | 0.16 ft/s | |

[The event chronology](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=62) places ignition at 102:33:05, throttle recovery at 102:39:31, P64 at 102:41:32 and P66 at 102:43:22. The game uses offsets of 386, 507, 608 and 617 s from 102:33:05.1, the third being attitude hold at 102:43:13. [The flight account](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=53) supplies the high-gate targets. The two viewing attitudes are joined by a yaw to the right about the thrust axis, so the windows pass through south. It starts at 102:36:46 ("Rolling over"), runs at a halting 0 to 2.6°/s until about 102:37:30, where the film shows the rate increase, then at 4.66°/s, and is complete at 102:37:59 as in [table 5-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=62). The report gives about 4°/s at radar lock-on at 102:37:51 and the commander a 5°/s command. The pulses of the slow part and the two ramps are a reconstruction. The jets fire for each of them.

The game integrates 754.83 s from ignition to pad contact. The mission’s event times imply about 754.8 s. [Section 9.8.1](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=179) instead lists 756.3 s of engine operation and approximately 6,775 ft/s. Against that latter engine estimate the difference is **+3.03%**. These quantities cannot all be enforced as exact targets. No measured ignition or shutdown pressure trace is available to the game.

## 2. What moves the lander

In the local west, up and north axes let $T$ be thrust, $m$ instantaneous mass, $\alpha$ tilt from vertical towards braking, and $\beta$ bank. With $a=T/m$, commanded accelerations are

$$a_w=-a\sin\alpha\cos\beta,\quad a_r=a\cos\alpha\cos\beta,\quad a_n=a\sin\beta.$$

For radius $r$, radial speed $u$ and inertial westward velocity $v$, the [midpoint solver](../../src/flight/dynamics.ts) advances

$$\dot r=u,\qquad \dot u=a_r+\frac{v^2}{r}-\frac{\mu_M}{r^2},\qquad
\dot v=a_w-\frac{uv}{r},\qquad \dot\theta=\frac{v}{r}.$$

[The braking programme](../../src/flight/eagle.ts) uses piecewise pitch and throttle. Starting from the integrated state at ignition, it adjusts three pitch commands at 120, 320 and 440 s by at most 4° each, plus throttle at 440 s within the variable-thrust limits. It targets the high-gate height and sink in the table. The horizontal rate of 151.94 m/s and the 8,161 m remaining at high gate come from the fitted approach, as does the 486.695 km starting range. The cabin stands at 55.5° before the gate, pitches over to 45° in six seconds and comes up to 17° at takeover, with the throttle falling from 58% to 33% along a sink rate that eases from 125 to 18 ft/s. These targets change the pitch and throttle commands. The integrator carries position and velocity through both gates.

At ignition $v^2/r$ nearly balances gravity. From this point the integrator retains central lunar gravity only. A flat-world descent with constant downward acceleration would lose altitude much too quickly. The surface advances east with lunar rotation. Downrange displacement includes this motion. The northward displacement uses a separate local integrator with midpoint velocity. That approximation is suitable for small final diversions. It omits full three-dimensional rotation coupling and gravity harmonics.

[Terminal control](../../src/flight/pilot.ts) shapes vertical rate and lateral acceleration from takeover on. In SI units the requested outward component of thrust acceleration is

$$a_r^*=\frac{\mu_M}{r^2}-\frac{v^2}{r}+\operatorname{clamp}\!\left(0.92(u_{\rm set}-u),-0.55,0.74\right).$$

The gain has units of inverse seconds. The rate requested is the pilot's called sink rate for the height, in the assisted run, or the one set with Lift and Sink. Pitch and bank act about the cabin's own axes, slew at up to 6°/s and are limited to 16°, or 7° below 10 m. In rate of descent the stick changes a ground speed that Eagle then holds, as attitude hold did, at 0.75 m/s². In Easy, letting go brings Eagle to a stop and the stick cannot add speed beyond 3.2 m/s. Manual throttle observes the [published 1,050 to 6,300 lbf variable range and fixed high setting](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=110). The detent transition and slew are game approximations. Hard starts the takeover in direct control. A depleted tank removes thrust, engine indication and plume while gravity continues to act.

The [pilot sight](../../src/world/lmCabin.ts) projects a survey-referenced target into the rotated cabin before subtracting the commander eye offset. Until takeover the target is the computer's, 1,100 ft short of the landing. [An independent world-space sight test](../../tests/lander.test.ts) rotates the pilot, forward and up axes into the terrain frame and checks the resulting angle. This solves the geometry of the selected target. The guidance computer’s memory, asynchronous task scheduling, radar filtering and actual manual redesignations are outside the model.

## 3. Fuel, timing and the cockpit indications

For each step, $\dot m_{\rm engine}=T/(g_0 I_{\rm sp})$ with $g_0=9.80665$ m/s². Engine thrust uses the mass at the centre of the step including concurrent consumables. The descent fit uses 43.355 kN with an effective 299.78 s for the short orbit-lowering manoeuvre and 300.79 s for the long landing burn. The second figure was refitted for the new run, which spends longer on its way across the ground. The rated maximum of 9,870 lbf is 43.90 kN. This numerical fit includes the effects of a mixed duty cycle. It cannot resolve combustion chemistry, varying injector efficiency, gimbal deflection, ullage, trapped helium, tank slosh or cavitation.

[Table A-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=335) gives 33,683.5 lb at undocking, 33,669.6 lb at descent orbit ignition and 33,401.6 lb at cutoff. The integrator charges a 13.9 lb aggregate allowance through departure from Columbia and 2.3 lb during the burn. In powered descent it allocates [44 lb to automatic and 51 lb to manual-phase attitude activity](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=55), plus 7.4 lb to other consumables. These rates reproduce a gross mass ledger. Individual jet flashes remain a visual reconstruction of attitude changes.

Three different fuel quantities matter.

- [Section 9.13.1](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=189) gives **770 lb remaining** out of 18,184 lb loaded. The simulation leaves **771.67 lb** including trapped and inaccessible material.
- [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-28a_LM_Descent_Stage_Propellant_Status.htm) counts **674 lb in the tanks**, with 96 lb in the manifolds. Depletion in one oxidizer tank can stop the engine while the other tanks still contain propellant.
- The flight display counts an estimated **436.67 lb or 198.07 kg available to first starvation**. An effective 335 lb reserve, including the manifolds, reconciles the nominal pressure-fed engine time with [the 50 s postflight estimate in §9.8.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=181). At constant hover acceleration the remaining time is $-g_0 I_{\rm sp}\ln(1-m_{\rm available}/m)/g_M$. The result is 49.77 s. The earlier model showed approximately 101 s. [The later propulsion experience report](https://ntrs.nasa.gov/api/citations/19730011150/downloads/19730011150.pdf#page=33) estimated 63.5 s, a 21.7% difference from this reconstruction.

The radio countdown estimates time to the decision, reserving 20 s and allowing the report’s five-second indication bias. The [lunar surface journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html) places the 60- and 30-second calls at 102:45:02 and 102:45:31. The automatic run makes them at 102:45:04.9 and 102:45:34.6. Steering or hovering changes these calls. The timers use the current vehicle mass and fuel.

## 4. Contact and soil

The [persistent ground record](scour.md) links the four pad impressions and three probe paths to these contact poses.

[The contact calculation](../../src/flight/landing.ts) tests each deployed shoe’s centre and four points at the 0.289 m radius of its flat underside. It evaluates the three 68-inch sensor tips at their actual mount offsets. The ladder leg has no probe. Both tests apply the same bank, pitch, local surface curvature and heading as the rendered model. Terrain heights come from [the shared landing mesh and collision function](../../src/flight/terrain.ts), with a smooth transition into local relief. The blue cockpit light and the two assisted-mode readouts indicate probe closure. Powered descent ends at pad contact.

In the reference run the first probe fires at 102:45:36.68 with 1.60 m of pad clearance. The first shoe strikes 3.25 s later. The [recorded order](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=55) placed the right and forward pads almost together. In the game the forward pad, under the ladder, is first, on ground that rises 3.4° towards it. The leftward drift at contact is now the recorded one. Sub-grid relief is procedural. A point sample on a 2 m survey grid cannot resolve a historical boot or an individual rock under a pad.

The [final velocity envelope in NASA TN D-6850, p. 4](https://ntrs.nasa.gov/api/citations/19720018253/downloads/19720018253.pdf#page=11) couples safe drift $V_h$ to downward speed $V_v$, both in ft/s. At $V_v\leq 7$, the upper bound is 4. From 7 to 10 the upper bound is $(40-4V_v)/3$. At 9 ft/s down, the lateral allowance is just 1.33 ft/s or 0.41 m/s. The previous independent 3.05 and 1.22 m/s limits admitted unsafe combinations. The game separately rejects more than 9° body tilt, 12° mean slope or 1.1 m of opposing-pair roughness. Those are conservative gameplay thresholds.

For a reduced impact check each nominal support receives one quarter of the vehicle mass, $m_p$. The stopping work is

$$\tfrac12 m_p V_v^2+m_p g_M(\delta+c s)
=\tfrac12 K\delta^2+F_1\min(s,s_1)+F_2\max(0,s-s_1).$$

Here $\delta$ is soil penetration, $s$ axial stroke and $c$ the vertical projection of the primary axis. The [NASA touchdown reconstruction, tables 2 and 4](https://ntrs.nasa.gov/citations/20260000331) gives $K=350{,}254$ N/m for the linear soil option, crush plateaux of 20,017 and 42,358 N, and 0.254 m of first-stage stroke. The geometric stroke limit is 0.8128 m. The solution first compresses the soil to the cartridge load and then expends work crushing the cartridge. The result controls settled elevation, visual pad depth and the crew’s ladder transitions.

The reference solution gives **4.66 cm** of penetration and zero primary crush. [The initial postflight estimate](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=56) placed maximum penetration at 6.35 to 8.89 cm and primary stroke below 2.54 cm. The later NASA reconstruction describes photo-based penetration bounds of 2.0 to 7.62 cm. The game uses equal static shares for the energy calculation and aligns the visible pads to irregular terrain. The resulting visual slider travel includes geometric adaptation. It cannot be used to infer individual measured honeycomb strokes. The model omits asymmetric force histories, rebound, skid, coupled contact torques, footpad flexibility and detailed soil plasticity.

## 5. Ascent and orbital rendezvous

During the last 37 m of descent the [ejecta calculation](erosion.md) intersects the tilted jet with this same terrain. It measures the force normal to the ground and transports eight fractions of soil. The [folding MESA](mesa.md) stays with the descent stage through the landing and opens at the first egress.

While waiting on the surface, the site turns with the Moon by 11.86°. The next stage starts at that continuous phase and at the landed height. The [crew account](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=57) describes roughly ten seconds of vertical rise and a turn through about 50° starting around 40 ft/s. The simulated turn begins at ten seconds with **52.4 ft/s**, 31% higher. It lasts 13 s and reaches approximately 52.8° off vertical. The engine is fixed to the cabin. [The initial leveling maneuver](flight.md#initial-attitude) follows the supported attitude, then counter-steers to arrest drift. The rendered reaction jets correspond to angular momentum changes. Liftoff exhaust confinement and the startup pressure transient remain unmodelled.

| Quantity | Flight record | Simulation | Interpretation |
|---|---:|---:|---|
| Ascent duration | 434.88 s | 434.880 s | Fitted |
| Insertion mass | 5,928.6 lb | 5,928.60 lb | Fitted |
| Integrated thrust increment | 6,070.1 ft/s | 6,074.72 ft/s | +0.076% |
| Cutoff speed | 5,537.9 ft/s | 5,534.78 ft/s | −0.056%, target compromise |
| Cutoff flight path | +0.28° | +0.281° | Fitted |
| Insertion orbit | 48.0 × 9.4 nmi | 47.87 × 9.41 nmi | Derived from target state |
| First coelliptic manoeuvre mass | 5,881.5 lb | 5,881.50 lb | Aggregate allowance |
| Eagle at docking | 5,738.0 lb | 5,737.54 lb | −0.008%, check |

The [ascent inventory](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=189) records 4,767 lb consumed by the ascent engine and 69 lb used through the attitude-jet interconnect. Another 12 lb reconciles gross mass loss. [Section 9.9](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=184) estimated usable residuals of 174 lb oxidizer and 121 lb fuel. The display allows those 295 lb at cutoff and excludes the other 107 lb. Tracking each stream independently would require a mixture and tank model.

To fit the insertion orbit in the available time with that mass change, the combined model uses **15.667 kN and 315.95 s**. The [preflight values in table 9.9-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=185) were 3,464 lbf and 309.4 s ten seconds after ignition, falling to 3,439 lbf and 308.8 s at 400 s. No measured thrust or specific impulse appears in those table columns. The effective model is about 2.2% above the mean predicted impulse per mass. This is a material limitation for an engineering reconstruction.

[The rendezvous solver](../../src/flight/rendezvous.ts) integrates each commanded pulse. It spreads 47.1 lb of auxiliary expenditure to the first manoeuvre and 60 lb over the remaining rendezvous in addition to the manoeuvre impulses. These allowances approximate [the measured trend](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=178). The nominal run has 331.7 lb left in the LM attitude tanks after docking. [The report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=190) lists 315 lb at the later jettison. The model does not reconstruct every pulse during crew transfer.

## 6. Numerical and play checks

The independent check replays the actual held commands through P63 and P64 in Cartesian coordinates with fourth-order Runge–Kutta, separate from the flight loop’s polar midpoint updates. At 60 Hz the largest position difference was below **0.08 mm** and the largest speed-vector difference below **0.000001 m/s**. This checks integration of the same inputs. It says nothing about the uncertainty of a historical thrust curve.

| Physics steps per flight second | P64 height, ft | Contact GET, s | Accessible residual, lb | Sink, m/s |
|---:|---:|---:|---:|---:|
| 30 | 7,128.918 | 369,939.833 | 436.91 | 0.51738 |
| 60 | 7,128.982 | 369,939.817 | 437.06 | 0.51743 |
| 120 | 7,128.983 | 369,939.800 | 437.21 | 0.51744 |
| 240 | 7,128.982 | 369,939.796 | 437.25 | 0.51744 |

The normal game runs powered flight at 60 physics steps per simulated second regardless of screen refresh. [Regression cases](../../tests/landing-engineering.test.ts) include early and delayed orders, terminal hold, hard arrival with lateral drift, empty tanks, the actual Sculta probe transforms, both crush plateaux, and ascent through docking. [Legacy save checks](../../tests/lunar-save.test.ts) replay incompatible guided phases and preserve active manual control, EVA progress and both rendezvous vectors. [Timing tests](../../tests/journey.test.ts) compare assisted and real-time touchdown and verify that touching the controls immediately returns guidance to real time.

Desktop and phone-size WebGPU checks in Chromium covered throttle-up, the pilot sight, the two contact indications, landing and separation of the ascent stage. They establish that the tested views rendered. They do not establish 60 fps on every mobile device.

## 7. The site frame and where Eagle stands

**The record.** Eagle came to rest yawed 13.3° to the left of its westward approach, pitched 4.4° nose up and rolled 0.5°. [Mission Report table 9.6-IV](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=169) gives yaw 13.32° from the abort guidance and 13.23° from the primary, pitch 4.40° and roll 0.46 to 0.50°. The [photogrammetry, §4.4.2](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11Photogrammetry.html) uses the same 13.3° "counterclockwise from east-west". The commander explained it in the [1969 debrief, quoted at 102:45:40](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html): "we were yawed slightly to the left so that I could get a good view of where we were going ... consequently, the shadow was not visible to me".

**The choice.** The game used the lander's axes as compass axes. The flag, both instruments, the benches, every crew path and all the tool work are written in those axes, in about fifty places and with headings throughout. They were digitised from the photogrammetric map *in Eagle's frame*, so they were already right relative to the spacecraft and wrong only relative to the compass. Two ways to correct that were considered.

| | Turn Eagle in the world | Turn the world round Eagle |
|---|---|---|
| What changes | Every surface position, heading, footprint and camera written in lander axes | The survey lookup, the Sun and Earth, the far-field shader, the crater positions, and the descent's bookkeeping |
| Risk to the moonwalk | High. Each of some fifty sites has to be found and turned, and one missed heading leaves a tool or a crew member 13° off | Low. The moonwalk code is untouched |
| Risk elsewhere | Low | The approach has to arrive along a line that is 13.3° off the frame's axis |

The second was chosen. The **site frame** is fixed to the landed spacecraft: +x leaves the ladder, +z the crew's right strut. It is turned 13.3° from west and north about the vertical through Eagle ([terrain.ts](../../src/flight/terrain.ts), `SITE_YAW`, `compass`, `fromCompass`). What follows from that:

- The survey is read at its true bearing. Beyond 700 m the ground comes from the lunar atlas in the shader, which is turned by the same angle. This is the one shared shader change: [lunar.wgsl](../../src/gpu/lunar.wgsl) reads the angle from the frame's unused `skyYaw` slot, in lunar scenes only.
- The Sun, the Earth and with them the stars are turned the other way ([celestial.ts](../../src/world/celestial.ts)).
- In lunar orbit the frame stays on the compass. It turns onto the site, with the Sun, the atlas and the spacecraft together, while the renderer pivots from the orbital view to the local one between 3.7 and 2.3 km up. The camera is carried round with it, so nothing jumps.
- The descent keeps its position in the site frame and its ground speed west and north. The track therefore runs at 13.3° across the frame. The cabin faces along the track until the commander turns it left, between 75 and 40 m up in the game. The report gives the attitude at rest and not when the turn was made, so that height is a choice. Pitch and bank act about the cabin's axes, whichever way it faces.
- On the ascent the cabin turns back onto the track during the vertical rise.
- A save made before the change keeps its place over the same ground. Positions, the aim point and the record of blown soil are turned once. A save from part-way down the braking or approach is flown again from its last phase change, because those tables were refitted.

**The descent stage in the survey.** The 2 m stereo model was made from pictures taken forty years later, with the descent stage still standing. It shows a mound 1.58 m above a fitted surface and about 10 m across, on ground that otherwise departs from that surface by 0.11 m rms and falls 3.1° to the east. The mound is 3.9 m east and 2.3 m south of the catalogued coordinates projected into the tile. The game had Eagle standing at those coordinates, on the west flank of its own image, tilted 4.8° the wrong way, and the pilot unloading the science bay from the mound. The mound is taken to be the descent stage. That is an inference from its size, its isolation and its place, and no source was found that says so. The site is now centred on it and the surface closed underneath by a membrane held on the surrounding samples. Eagle then rests **3.38° nose up and 0.21° in roll**, against the recorded 4.40° and 0.5°, and Little West crater's low point is 66 m east and 10.5 m north, against "about 60 meters east" in the Journal.

| Seen from Eagle | Record | Game |
|---|---|---|
| Ladder, +Z axis | 256.7° true | 256.7° |
| Sun at the landing | In the east, 10.7° up | Azimuth 89°, 10.7° up. Shadows fall forward and 13° to the right of the ladder |
| Earth | "Twenty-three degrees west of the zenith" (Armstrong, at 102:38:20) | 59.4° up, in the west |
| Flag | 10.7 m from the centre of the LM, north-west | 10.69 m, bearing 309° |
| Reflector, seismometer | South | Bearings 186° and 180° |
| Little West crater | "About 60 meters east" | Low point 66.8 m at 081°, west rim 51 m |
| West Crater | "Football-field-sized" | Bowl 29 m deep, rim about 85 m from a centre 540 m east and 105 m south |

The TV camera's place was not checked. The pitch at rest is one degree less than the record. The game does not reproduce the 2.1° of roll-left and pitch-up motion after contact, or the footpad order beyond the forward pad touching first.

**After the change.** The whole moonwalk was run on Auto play at 30, 60 and 120 Hz, in the flight code and in the browser, from the landing to the ascent checks. All twelve activities and the run to Little West crater completed at each rate, the clock never ran back, no hand missed its grip by a millimetre, and the browser reported no errors. One thing had to move: the pilot now stands 0.66 m farther from the science bay to peel its thermal cover, which is at shoulder height from level ground.

## 8. Takeover and the run past West Crater

**The record.** "The spacecraft was guided approximately 1100 feet downrange from the initial aim point" and "manual control began at an altitude of approximately 600 feet. Ten seconds later, at approximately 400 feet, the rate-of-descent mode was activated" ([Mission Report §5.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=54)). Attitude hold is at 102:43:13 and program 66 at 102:43:22 in table 5-I. Armstrong at 102:55:16: "The Auto targeting was taking us right into a football-field-sized crater, with a large number of big boulders and rocks for about one or two crater diameters around it". The pilot's readings of height, sink rate and forward speed are in the [Surface Journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html) from 102:43:01 to 102:45:25. Its notes on report figures 5-5 and 5-6 give a pitch of about 56° before program 64, a quick fall to 45°, about 20° at takeover, about 6° held until 102:43:40 and then "toward 16 degrees". [TN D-6846, fig. 31](https://ntrs.nasa.gov/api/citations/19720018205/downloads/19720018205.pdf#page=36) draws the planned designator angle falling from the lower window limit at 65° to 32°.

**The game.** The computer's target is 1,100 ft east of the landing, on the track. That puts it 230 m from the centre of West Crater, inside the field of blocks, which the game places by rule from the rim to four radii out, half a metre to 3.5 m across. The survey shows the bowl and not the blocks. At takeover the game stops and says so. In Easy and on Auto play the commander then flies the recorded run. In Medium the player has rate of descent and a held ground speed. In Hard the player has the throttle and the attitude. A block taller than 0.6 m under the stage or a pad ends the landing. That height is a limit for play and no flight figure is claimed for it.

The assisted run follows two tables: the sink rate called at each height, and the forward speed called at each time, turned into a distance to go by summing those speeds back from contact. Two sink rates were called without a height, and theirs are inferred. The last fifteen seconds are one steady stop over the mark and one steady push to the left that ends at 2.1 ft/s. A cabin yawed 13.3° left and moving at 4 ft/s along the track drifts 0.9 ft/s to its right, which is the pilot's "4 forward. Drifting to the right a little" at 102:45:25.

Assisted run, Easy at 60 Hz. Seconds are from ignition at 102:33:05. Heights are above the ground below. "East" and "north" are metres from the landing.

| Point | Time, s | Height, ft | | Sink, ft/s | | Forward, ft/s | | Pitch, ° | East, m | North, m |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| | | record | game | record | game | record | game | game | game | game |
| High gate, 102:41:32 | 507 | 7,129 | 7,127 | 125 | 125.0 | | 498 | 55.5 | 8,158 | 0.0 |
| "35 degrees. 750" | 596 | 750 | 792 | 23 | 24.7 | | 89.2 | 20.9 | 1,199 | 0.0 |
| "700 feet, 21 down, 33 degrees" | 602 | 700 | 685 | 21 | 20.7 | | 76.2 | 18.9 | 1,048 | 0.0 |
| "600 feet, down at 19" | 606 | 600 | 611 | 19 | 18.7 | | 68.5 | 17.6 | 961 | 0.0 |
| **Takeover, 102:43:13** | 608 | about 600 | 572 | | 18.0 | | 65.0 | 17.0 | 920 | 0.0 |
| "540 feet, down at 15" | 611 | 540 | 518 | 15 | 15.0 | | 62.3 | −0.3 | 862 | 0.4 |
| Program 66, 102:43:22 | 617 | about 400 | 438 | | 11.2 | | 59.8 | 6.0 | 750 | 2.0 |
| "400 feet, down at 9, 58 forward" | 621 | 400 | 392 | 9 | 9.0 | 58 | 57.4 | 5.6 | 678 | 2.8 |
| "350 feet, down at 4" | 628 | 350 | 345 | 4 | 4.2 | | 53.3 | 5.7 | 561 | 3.7 |
| **"300 feet, down 3 1/2, 47 forward"** | 641 | 300 | 303 | 3.5 | 3.5 | 47 | 43.4 | 16.5 | 364 | 4.2 |
| "270" | 647 | 270 | 276 | 1.5 | 2.2 | | 34.0 | 15.5 | 294 | 3.6 |
| "250, down at 2 1/2, 19 forward" | 662 | 250 | 242 | 2.5 | 2.7 | 19 | 17.2 | 7.9 | 182 | 4.2 |
| "3 1/2 down, 220 feet, 13 forward" | 671 | 220 | 211 | 3.5 | 3.8 | 13 | 12.4 | 3.2 | 143 | 4.5 |
| "200 feet, 4 1/2 down" | 679 | 200 | 170 | 4.5 | 5.9 | | 10.3 | 2.3 | 115 | 4.6 |
| "160 feet, 6 1/2 down" | 686 | 160 | 128 | 6.5 | 4.9 | | 9.0 | −0.1 | 94 | 4.6 |
| "120 feet" | 695 | 120 | 100 | | 3.6 | | 9.0 | 0.0 | 69 | 4.6 |
| **"100 feet, 3 1/2 down, 9 forward"** | 700 | 100 | 79 | 3.5 | 1.3 | 9 | 8.0 | 3.7 | 55 | 4.6 |
| "75 feet. Down a half, 6 forward" | 709 | 75 | 73 | 0.5 | 0.7 | 6 | 4.9 | 3.8 | 37 | 4.6 |
| "60 feet, down 2 1/2. 2 forward" | 723 | 60 | 51 | 2.5 | 2.5 | 2 | 2.1 | −1.0 | 23 | 4.6 |
| "40 feet, down 2 1/2" | 732 | 40 | 28 | 2.5 | 2.4 | | 3.0 | −1.2 | 16 | 4.6 |
| "4 forward ... 20 feet, down a half" | 740 | 20 | 17 | 0.5 | 0.6 | 4 | 4.1 | −1.0 | 8 | 4.6 |
| **Contact, 102:45:39.9** | 754.83 | 0 | 0 | 1.7 | 1.68 | negligible | 0.16 | 0.9 | 0.0 | 0.0 |

At contact the game has 2.13 ft/s to the crew's left (record: about 2.1), a roll of 2.2° to the left, 436.7 lb of usable propellant (record convention: 437), and it is 1 cm from the mark. The designator reads 62.5° five seconds after high gate, 50° at 102:42:19, 45° at 102:42:35 (the pilot read 47°), 36.5° at 750 ft (35°) and 35.7° at 700 ft (33°).

What still differs:

- Between 102:44:24 and 102:44:45 the game is 20 to 32 ft lower than the heights called, and passes 100 ft five seconds early, at 102:44:40. There it shows 3.6 ft/s down and 9.0 ft/s forward, which is what the tape says at that height. By the next call it is back within a few feet. The called heights and rates in that stretch do not agree with each other either: 20 ft in 8 s at a called 3.5 to 4.5 ft/s.
- The pitch dips to zero for about two seconds after takeover before it settles at 6°.
- The pitch before high gate is 55.5° as recorded, but 68° at 102:38:20 where the Journal reads 77° from the report's figure. The braking programme is a table of commands fitted to the gate, not the closed-loop guidance.
- Where the computer was really aiming is known only as "approximately 1100 feet" short. The commander thought it farther east still. A later analysis quoted in the Journal puts the target "more than 500 feet west/northwest" of where he thought.
- The yaw to the left is put between 75 and 40 m up. The record does not say when it was made.
- Redesignation in program 64 uses the real clicks, half a degree along the scale and two degrees across ([TN D-6846, p. 6](https://ntrs.nasa.gov/api/citations/19720018205/downloads/19720018205.pdf#page=14)), and moves the mark and the eventual spot by the same amount. It does not steer the approach, which is a fixed table, and the game keeps the mark within 150 m of the computer's target.

**The window.** The game's hatch housing was 1.26 m wide and stood half a metre forward of the cabin face up to the window sill, and the blanket under each window ran forward to it as a shelf. Together they hid everything below 30° on the commander's scale. Grumman's [Apollo News Reference, LV-3](https://www.nasa.gov/wp-content/uploads/static/history/alsj/LM04_Lunar_Module_ppLV1-17.pdf) says: "For maximum downward vision the upper part of the compartment is constructed to extend forward of the lower portion". The flight stations stand 44 in apart and the hatch is 32 in wide. The housing is now as wide as the hatch and its jambs, the blanket turns straight down to the front face, the roll of insulation lies under the sill, and the outer window opening is larger than the clear glass by the 5 cm that an oblique sight line needs across the depth of the retainer. The scale is clear to 62° from both seats ([test](../../tests/lander.test.ts)), where it was 30°, and the aim point is on the clear part from six seconds after high gate until takeover. No dimensioned drawing of the front face was found, so the widths rest on those two figures and the depth of the housing is unchanged. To the right of the scale the hatch housing and the porch rail still hide the ground, 3° inboard and beyond.

## 9. The ground near Eagle

**Source.** [Pustynski and Jones](https://apollojournals.org/alsj/a11/a11Photogrammetry.html) located 116 of the 123 Hasselblad pictures of the walk, and with them the rocks and crater rims seen from two or more places. Their [map of 24 January 2012](https://apollojournals.org/alsj/a11/a11photomapVP120124.pdf) is a vector drawing, north up, at 5 points to the metre. Its dots were read by program, about the centre of the LM, and matched to their letters ([siteMap.ts](../../src/data/siteMap.ts)). The sizes of the lettered boulders (73 pieces, since some are split) come from sections 3.1 to 3.7 of the paper. The other rocks have a class only: about 0.5 m or about 0.25 m.

**Rocks.** The mapped ones stand at their places. Within 130 m nothing invented is wider than 0.3 m. Smaller fragments are scattered, and their numbers follow the map: it has 69 rocks in the quarter-metre class and 14 in the half-metre class within 30 m, so numbers fall as about the 2.4th power of the size. No fragment lies on a work site. Two mapped quarter-metre rocks are left out: one inside the bulk sampling area and one beside the reflector.

**Craters.** The map gives the rims of twelve. It gives no depths. Those, and the height of the lips, are estimates, set by comparing the game with AS11-40-5888, 5890, 5909 and 5934 from the same places. The survey already shows about 0.4 m of Double Crater's western bowl and none of the small craters. Crater δ is hardly there, 5 cm deep where the map calls its rim sharp, because the pilot's guided path with the instruments crosses its edge. Invented pits keep to Armstrong's description, "literally thousands of little, 1- and 2-foot craters" (103:03:55), and nearly all are worn. There are none within 5 m of the front footpad, "a very level place" (109:26:16).

**What differs.** Shapes are three stock meshes. Heights of the unlettered rocks are guesses. The blocks on the floor of Little West are missing. The fine texture of the soil is smoother and more lumpy than in the photographs.
