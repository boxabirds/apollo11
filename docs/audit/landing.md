# Eagle from descent orbit to rendezvous

**Engineering check · 16 December 2026.** The automatic run landed at mission time **102:45:39.82**, 0.08 s before the reported touchdown. The predicted vertical contact speed was **0.517 m/s**. The automatic pilot cancelled nearly all lateral motion. Apollo 11 still had about **0.64 m/s** to the crew’s left. The match in vertical speed does not establish a match in the sequence of footpad strikes.

## Repeat the run

~~~sh
node --import tsx scripts/audit-landing.mjs
node --import tsx --test tests/landing-engineering.test.ts tests/lunar-save.test.ts tests/lander.test.ts tests/lunar.test.ts tests/rendezvous.test.ts tests/journey.test.ts
~~~

The [audit script](../../scripts/audit-landing.mjs) uses the flight code and the shipped Tranquility Base terrain. It starts at descent orbit insertion, propagates through both guided phases, releases the terminal hold and lets Easy fly without stick input. A second run starts on the ascent stage. Times are Ground Elapsed Time (GET) measured from Saturn V liftoff. The comparisons use one international foot = 0.3048 m, one nautical mile = 1,852 m and one pound of mass = 0.45359237 kg. A signed error is $100(q_{\rm game}-q_{\rm record})/|q_{\rm record}|$.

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
| Terminal handover | About 400 ft | 414 ft above datum, 426 ft clearance | The ground under the approaching vehicle is below the survey origin |
| Powered descent engine increment | 6,930 ft/s | 6,966.42 ft/s | +0.526%, check |
| Touchdown | 102:45:39.9 | 102:45:39.82 | 0.08 s early |
| Gross mass at touchdown | 16,153.2 lb | 16,152.99 lb | −0.0013%, mass budget fit |
| Total descent engine propellant used | 17,414 lb | 17,411.94 lb | −0.012%, mass budget fit |
| Contact speed down | 1.7 ft/s | 1.698 ft/s | −0.141%, rate programme fit |
| Contact speed sideways | About 2.1 ft/s | Below 0.001 ft/s | Automatic guidance removes the historical drift |

[The event chronology](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=62) places ignition at 102:33:05, throttle recovery at 102:39:31, P64 at 102:41:32 and P66 at 102:43:22. The game uses offsets of 386, 507 and 617 s from 102:33:05.1. [The flight account](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=53) supplies the high-gate targets. The two aft-to-forward viewing attitudes are joined by a roll about the thrust axis. Start and stop times and the four-second rate ramps are approximations.

The game integrates 754.72 s from ignition to pad contact. The mission’s event times imply about 754.8 s. [Section 9.8.1](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=179) instead lists 756.3 s of engine operation and approximately 6,775 ft/s. Against that latter engine estimate the difference is **+2.83%**. These quantities cannot all be enforced as exact targets. No measured ignition or shutdown pressure trace is available to the game.

## 2. What moves the lander

In the local west, up and north axes let $T$ be thrust, $m$ instantaneous mass, $\alpha$ tilt from vertical towards braking, and $\beta$ bank. With $a=T/m$, commanded accelerations are

$$a_w=-a\sin\alpha\cos\beta,\quad a_r=a\cos\alpha\cos\beta,\quad a_n=a\sin\beta.$$

For radius $r$, radial speed $u$ and inertial westward velocity $v$, the [midpoint solver](../../src/flight/dynamics.ts) advances

$$\dot r=u,\qquad \dot u=a_r+\frac{v^2}{r}-\frac{\mu_M}{r^2},\qquad
\dot v=a_w-\frac{uv}{r},\qquad \dot\theta=\frac{v}{r}.$$

[The braking programme](../../src/flight/eagle.ts) uses piecewise pitch and throttle. Starting from the integrated state at ignition, it adjusts three pitch commands at 120, 320 and 440 s by at most 4° each, plus throttle at 440 s within the variable-thrust limits. It targets the high-gate height and sink in the table. The additional nominal horizontal rate of 174.925 m/s and remaining 8,636 m at high gate come from the fitted approach, as does the 486.695 km starting range. These targets change the pitch and throttle commands. The integrator carries position and velocity through both gates.

At ignition $v^2/r$ nearly balances gravity. From this point the integrator retains central lunar gravity only. A flat-world descent with constant downward acceleration would lose altitude much too quickly. The surface advances east with lunar rotation. Downrange displacement includes this motion. The northward displacement uses a separate local integrator with midpoint velocity. That approximation is suitable for small final diversions. It omits full three-dimensional rotation coupling and gravity harmonics.

[Terminal control](../../src/flight/pilot.ts) shapes vertical rate and lateral acceleration in P66. In SI units the requested outward component of thrust acceleration is

$$a_r^*=\frac{\mu_M}{r^2}-\frac{v^2}{r}+\operatorname{clamp}\!\left(0.92(u_{\rm set}-u),-0.55,0.74\right).$$

The gain has units of inverse seconds. The control law combines this with lateral commands before applying the throttle limits. Pitch and bank slew at up to 6°/s. Manual throttle observes the [published 1,050 to 6,300 lbf variable range and fixed high setting](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=110). The detent transition and slew are game approximations. Hard starts the terminal phase in direct control. A depleted tank removes thrust, engine indication and plume while gravity continues to act.

The [pilot sight](../../src/world/lmCabin.ts) projects a survey-referenced target into the rotated cabin before subtracting the commander eye offset. [An independent world-space sight test](../../tests/lander.test.ts) rotates the pilot, forward and up axes into the terrain frame and checks the resulting angle. This solves the geometry of the selected target. The guidance computer’s memory, asynchronous task scheduling, radar filtering and actual manual redesignations are outside the model.

## 3. Fuel, timing and the cockpit indications

For each step, $\dot m_{\rm engine}=T/(g_0 I_{\rm sp})$ with $g_0=9.80665$ m/s². Engine thrust uses the mass at the centre of the step including concurrent consumables. The descent fit uses 43.355 kN with an effective 299.78 s for the short orbit-lowering manoeuvre and 300.20 s for the long landing burn. The rated maximum of 9,870 lbf is 43.90 kN. This numerical fit includes the effects of a mixed duty cycle. It cannot resolve combustion chemistry, varying injector efficiency, gimbal deflection, ullage, trapped helium, tank slosh or cavitation.

[Table A-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=335) gives 33,683.5 lb at undocking, 33,669.6 lb at descent orbit ignition and 33,401.6 lb at cutoff. The integrator charges a 13.9 lb aggregate allowance through departure from Columbia and 2.3 lb during the burn. In powered descent it allocates [44 lb to automatic and 51 lb to manual-phase attitude activity](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=55), plus 7.4 lb to other consumables. These rates reproduce a gross mass ledger. Individual jet flashes remain a visual reconstruction of attitude changes.

Three different fuel quantities matter.

- [Section 9.13.1](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=189) gives **770 lb remaining** out of 18,184 lb loaded. The simulation leaves **772.06 lb** including trapped and inaccessible material.
- [SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-28a_LM_Descent_Stage_Propellant_Status.htm) counts **674 lb in the tanks**, with 96 lb in the manifolds. Depletion in one oxidizer tank can stop the engine while the other tanks still contain propellant.
- The flight display counts an estimated **437.06 lb or 198.25 kg available to first starvation**. An effective 335 lb reserve, including the manifolds, reconciles the nominal pressure-fed engine time with [the 50 s postflight estimate in §9.8.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=181). At constant hover acceleration the remaining time is $-g_0 I_{\rm sp}\ln(1-m_{\rm available}/m)/g_M$. The result is 49.72 s. The earlier model showed approximately 101 s. [The later propulsion experience report](https://ntrs.nasa.gov/api/citations/19730011150/downloads/19730011150.pdf#page=33) estimated 63.5 s, a 21.7% difference from this reconstruction.

The radio countdown estimates time to the decision, reserving 20 s and allowing the report’s five-second indication bias. The [lunar surface journal](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.landing.html) places the 60- and 30-second calls at 102:45:02 and 102:45:31. The automatic run made them at 102:45:04.7 and 102:45:34.6. Steering or hovering changes these calls. The timers use the current vehicle mass and fuel.

## 4. Contact and soil

The [persistent ground record](scour.md) links the four pad impressions and three probe paths to these contact poses.

[The contact calculation](../../src/flight/landing.ts) tests each deployed shoe’s centre and four points at the 0.289 m radius of its flat underside. It evaluates the three 68-inch sensor tips at their actual mount offsets. The ladder leg has no probe. Both tests apply the same bank, pitch, local surface curvature and heading as the rendered model. Terrain heights come from [the shared landing mesh and collision function](../../src/flight/terrain.ts), with a smooth transition into local relief. The blue cockpit light and the two assisted-mode readouts indicate probe closure. Powered descent ends at pad contact.

In the reference run the first probe fired at 102:45:37.12 with 1.41 m of pad clearance. The first shoe struck 2.70 s later. The [recorded order](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=55) placed the right and forward pads almost together. The game’s near-vertical arrival and 2 m survey grid give first contact on the opposite side from the ladder. Sub-grid relief is procedural. A point sample on this grid cannot resolve a historical boot or an individual rock under a pad.

The [final velocity envelope in NASA TN D-6850, p. 4](https://ntrs.nasa.gov/api/citations/19720018253/downloads/19720018253.pdf#page=11) couples safe drift $V_h$ to downward speed $V_v$, both in ft/s. At $V_v\leq 7$, the upper bound is 4. From 7 to 10 the upper bound is $(40-4V_v)/3$. At 9 ft/s down, the lateral allowance is just 1.33 ft/s or 0.41 m/s. The previous independent 3.05 and 1.22 m/s limits admitted unsafe combinations. The game separately rejects more than 9° body tilt, 12° mean slope or 1.1 m of opposing-pair roughness. Those are conservative gameplay thresholds.

For a reduced impact check each nominal support receives one quarter of the vehicle mass, $m_p$. The stopping work is

$$\tfrac12 m_p V_v^2+m_p g_M(\delta+c s)
=\tfrac12 K\delta^2+F_1\min(s,s_1)+F_2\max(0,s-s_1).$$

Here $\delta$ is soil penetration, $s$ axial stroke and $c$ the vertical projection of the primary axis. The [NASA touchdown reconstruction, tables 2 and 4](https://ntrs.nasa.gov/citations/20260000331) gives $K=350{,}254$ N/m for the linear soil option, crush plateaux of 20,017 and 42,358 N, and 0.254 m of first-stage stroke. The geometric stroke limit is 0.8128 m. The solution first compresses the soil to the cartridge load and then expends work crushing the cartridge. The result controls settled elevation, visual pad depth and the crew’s ladder transitions.

The reference solution gives **4.69 cm** of penetration and zero primary crush. [The initial postflight estimate](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=56) placed maximum penetration at 6.35 to 8.89 cm and primary stroke below 2.54 cm. The later NASA reconstruction describes photo-based penetration bounds of 2.0 to 7.62 cm. The game uses equal static shares for the energy calculation and aligns the visible pads to irregular terrain. The resulting visual slider travel includes geometric adaptation. It cannot be used to infer individual measured honeycomb strokes. The model omits asymmetric force histories, rebound, skid, coupled contact torques, footpad flexibility and detailed soil plasticity.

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

