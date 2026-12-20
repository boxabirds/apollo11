# Saturn V launch engineering audit

This audit covers Apollo 11’s SA-506 from the terminal count at Kennedy Space Center through first Earth orbit insertion. The strongest checks are the event mass ledger, independent air-pressure and density observations, and the speed and altitude history at separation. The largest unresolved discrepancies are a subsecond liftoff load, one S-II tank estimate and the geometry of the reduced orbital plane.

## Evidence and reproducibility

The principal source is Marshall Space Flight Center’s [AS-506 Flight Evaluation Report, MPR-SAT-FE-69-9, 20 September 1969](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf). The measurements below are the report’s actual or reconstructed columns. A value reported to one decimal place in kilometres has roughly 50 m of rounding uncertainty. Instrument and reconstruction errors add to that. Extra game digits reveal regression drift.

Run these checks from the repository root.

```sh
node --import tsx scripts/audit-launch.mjs
node --import tsx --test tests/launch*.test.ts tests/windows.test.ts tests/flight.test.ts tests/journey.test.ts tests/orbit-audit.test.ts tests/transfer.test.ts
LIVE=1 node --import tsx scripts/check-launch.mjs http://127.0.0.1:5173/
```

The first command emits JSON with trajectory samples, pressure, chemical accounting, stage impulse integrals, orbit elements, a coast check and a step-size sweep. The last command expects a running Vite server. Omit `LIVE=1` on a packaged build to require a service-worker-ready offline reload. Each flight starts in the actual launch chapter. The harness advances the mission clock through fixed physics steps with normal staging orders. It checks the GPU’s exhaust inputs against the engine solution and captures 26 views on each viewport. The latest verification used local Vite, Chrome WebGPU, 1512 × 924 and a 412 × 892 touch viewport. Both completed 43,163 steps and all 26 views without a console or shader error. The combined test command passed 61 cases after the service arm, window and launch lesson changes. The lesson tests check 147 mathematical expressions, local JPEG completeness, cross-references, picked hardware and stage readings. These are correctness checks. Browser emulation cannot establish handset performance or a 60 fps guarantee.

## 1. The range clock and the actual trajectory

Time zero is the range reference. The ground sequence starts at −8.9 s. Centre engine start is at −6.4 s, with the five engines reaching useful thrust at different times. Hold-down release and first motion are at +0.3 s. The code distinguishes those events. [Event table 2-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=36) gives S-IVB first guidance cutoff at +699.34 s, the cutoff interrupt near +699.6 s and parking orbit insertion at +709.34 s. The game’s `SECO` is +700 s, the modeled end of the thrust tail. For a timeline use `SECO_COMMAND` and `PARK_INSERTION`.

The following compares [tables 4-1 to 4-3](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=57) and [table 4-5](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=61) to a 60 Hz untrimmed run. The two early speed and angle references come from [NASA SP-4029, ascent phase](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11d_Ascent_Phase.htm). Speed is space-fixed, with the game column limited to the flight plane. The player’s early speed display uses motion relative to the rotating Earth. Flight-path angle γ is the elevation of the velocity vector. Commanded thrust pitch is a different angle.

| Event | Range time s | Report h km | Game h km | Report V m/s | Game V m/s | Report γ ° | Game γ ° |
|---|---:|---:|---:|---:|---:|---:|---:|
| Mach 1 station | 66.30 | 7.8 | 7.804 | 616.88 | 599.99 | 27.880 | 29.006 |
| Maximum pressure station | 83.00 | 13.6 | 13.583 | 814.40 | 803.78 | 29.230 | 30.008 |
| S-IC centre cutoff | 135.20 | 44.0 | 44.005 | 1,979.0 | 1,978.60 | 22.957 | 22.957 |
| S-IC outboard cutoff | 161.63 | 66.1 | 66.096 | 2,764.0 | 2,763.74 | 19.114 | 19.115 |
| S-IC separation | 162.30 | 66.7 | 66.703 | 2,773.9 | 2,774.49 | 19.020 | 19.022 |
| S-II centre cutoff | 460.62 | 180.2 | 180.199 | 5,707.5 | 5,707.44 | 0.897 | 0.894 |
| S-II outboard cutoff | 548.22 | 187.3 | 187.330 | 6,916.1 | 6,916.12 | 0.608 | 0.634 |
| S-II separation | 549.00 | 187.4 | 187.389 | 6,918.8 | 6,918.75 | 0.611 | 0.624 |
| S-IVB guidance cutoff | 699.34 | 191.1 | 191.188 | 7,791.2 | 7,791.99 | 0.015 | 0.013 |
| Parking orbit insertion | 709.34 | 191.1 | 191.206 | 7,793.1 | 7,793.36 | 0.012 | 0.013 |

At launch Earth rotates eastward beneath the inclined flight plane. Only the component along the launch bearing enters the planar state. This loses roughly 126 m/s of **transverse** velocity at the pad. It accounts for much of the space-fixed speed discrepancy early in flight. The Earth-fixed values at 66.3 and 83.0 s are 321.25 and 505.92 m/s, versus 321.29 and 503.96 m/s in SP-4029. The early inertial fit targets of 600 and 804 m/s are planar approximations. Later targets use the directly reported space-fixed speeds. The references themselves differ in places. For S-II outboard cutoff the table uses Marshall’s 0.608° versus 0.619° in SP-4029.

The 60 Hz solve fits the Mach and peak-pressure observations, vehicle states at the listed epochs and the pre-existing parking-orbit handoff. The fit adjusts 26 pitch stations using a shape-preserving Hermite curve, several effective exhaust-speed coefficients, a drag scale and two bounded thrust corrections. The early F-1 bias tapers from +20.86 m/s to zero. The S-II late correction peaks at +1.37% between measured slices. The S-IVB plateau adjustment peaks at +0.97%. The model still integrates acceleration, gravity, drag, mass and manual trim during the flight. Its agreement at these stations measures fit quality. It does not validate a reconstruction of the launch vehicle digital computer’s iterative guidance software.

The peak dynamic pressure appears at 82.80 s and 35,224.5 Pa, against 83.0 s and 35,200 Pa. The Mach crossing is 66.308 s. Computed peak specific loads are 38.54, 17.85 and 6.73 m/s² for stages one through three. Reported values are 38.61, 17.84 and 6.73 m/s². The initial released sample is 11.47 m/s² versus the reported instantaneous 10.47. [Structural section 9.2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=131) gives about 1.2 g steady and ±0.13 g transient. A smooth slow-release restraint captures the broad onset. It omits the short instrument-unit transient and vehicle flex. The simulated 49 kPa and 5.25 g failure limits are game rules. The real bending moment peaked later than dynamic pressure, near 91.5 s. Real loads also depended on incidence, vibration, local structural modes and tank state.

## 2. Atmosphere and force balance

[Appendix A](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=255) reports weather relative to the **Patrick reference atmosphere of 1963**. Reapplying the plotted percentages directly to the U.S. Standard Atmosphere distorts both the tropopause and Mach history. `launchAir.ts` uses the kinetic temperature column of [NASA TM-4511, table 3.10](https://ntrs.nasa.gov/citations/19940010351) and rounded temperature departures read from figure A-6. The surface boundary is 302.6 K, dew point 297 K, pressure 102,030 Pa. [Vapour pressure](https://www.weather.gov/media/epz/wxcalc/vaporPressure.pdf) and [virtual temperature](https://www.weather.gov/media/epz/wxcalc/virtualTemperature.pdf) give a surface density of 1.162 kg/m³ and sound speed of 350.65 m/s. Moisture aloft follows the reference profile’s decay. Humidity above 8 km is neglected.

With geopotential height H and a linear virtual-temperature lapse L, integrate d ln p / dH = −g/(R Tᵥ) as −g ln(Tᵥ₂/Tᵥ₁)/(R L), using the isothermal limit for L = 0. Here R = 287.05287 J/(kg K) and g = 9.792 m/s². Then ρ = p/(R Tᵥ). The actual temperature departure is the input. The pressure and density departures below were withheld for comparison with [§§A.5.2–3](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=264).

| Departure from PRA-63 | Report | Computed |
|---|---:|---:|
| Surface pressure | +0.2% | +0.32% |
| Surface density | −2.1% | −1.84% |
| Pressure at 44 km | +9.0% | +8.89% |
| Density at 46 km | +10.3% | +10.18% |

At 13.6 km the reconstructed air is 209.30 K, 16.73 kPa and 0.2785 kg/m³. At 503 m/s this gives q = ρV²/2 ≈ 35.2 kPa. The sounding blends to the shared atmosphere from 56 to 80 km. See [launch winds](orbits.md#launch-winds) for along-track and cross-track components. The solver uses both in the relative speed, including Earth rotation. Only the axial and vertical drag components can move the planar orbit. Drag uses a Mach table, 79.46 m² reference area, fitted 0.9145 scale and an extra trim-dependent term. The integrated drag loss is about 32.81 m/s. This model has no six-axis aerodynamic coefficient database, gust time series or structural feedback.

The [lighting audit](lighting.md) checks the solar elevation, local cloud shadows, direct and diffuse sunlight at Pad 39A and the handoff to the orbital view. Its solar budget uses table A-2 of the same flight evaluation.


## 3. Propulsion, mixtures and liquid accounting

There are three separate quantities. Vehicle mass is everything still flying. The tank ledger is liquid in tanks and sumps. The flowmeter estimate is the current propellant rate used to infer engine performance. Pressurisation gas, line inventory, vents, leads, frost and jettisoned components cross those boundaries differently. The HUD propellant bar counts usable liquid through each stage’s planned shutdown. It can reach zero with residual liquid in the vehicle.

[Tables 20-1 through 20-9](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=235) fix the mass knots. Between knots the model integrates piecewise linear curves and analytic tails. Removing fixed hardware creates discrete mass changes. The endpoint values below are inputs checked by regression, with mass in kilograms.

| Event | Before | After | What changed |
|---|---:|---:|---|
| Ignition to release | 2,938,315 | 2,899,008 | 39,307 left the stack while 39,374 left the liquid tanks |
| First staging | 823,625 | 658,630 | 164,995 released with S-IC and the short skirt |
| Second separation plane | — | −3,982 | Large interstage at 192.3 s |
| Escape tower | — | −4,042 | Tower and cover at 197.9 s |
| Second staging | 213,757 | 166,636 | 47,121 discarded with S-II |
| S-IVB ullage cases | — | −61 | At 561 s |
| First cutoff to mass-table endpoint | 135,182 | 135,102 | 80 by 699.54 s |

**S-IC.** [Figures 5-2 to 5-3 and tables 5-1 to 5-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=73) supply buildup, sea-level reference thrusts, mixture ratios and liquid inventory. At mainstage the force approximation is F = ṁvₑ − pA with effective vacuum exhaust speed vₑ and 10.48 m² exit area per engine. Each bell contributes separately during ignition. The five reference thrusts sum to 33.596 MN under standardised test conditions. Pressure, measured mass-flow variation and the fitted corrections change the airborne sum. Shutdown curves integrate to 2.660 MN s for the centre engine and 10.612 MN s for the outboards to separation. Subsequent outboard dribble on the detached first stage is omitted.

**S-II.** The second stage reaches mainstage at 166.2 s. [Section 6 and table 6-1](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=84) give 5.142 MN around 224 s. Centre cutoff at 460.62 s reduces this to 4.093 MN by 461.64 s. The mixture command occurs near 494.84 s. The physical change takes several seconds. A later slice at 544.04 s gives 3.059 MN at O/F 4.29. During shutdown, force reaches 5% by 0.75 s with 581,916 N s of impulse. A short final tail finishes by stage separation. Across the main burn the model interpolates effective specific impulse between 4,150.2 and 4,183 N s/kg as the mixture changes. This is an empirical performance curve.

The largest inventory conflict is [table 6-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=90) at 497.60 s. Its best-estimate column gives 35,884 kg of LOX and 10,469 kg of hydrogen. The integral gives **31,277 and 9,591 kg**, a deficit of 5,485 kg combined. To reach the reported 3,388 kg at cutoff from the intermediate table point would require a mean 849 kg/s over the last 50.62 s. The post-shift slice near 514 s implies roughly 737 kg/s. The implementation favours the measured force evolution and initial and final inventories. The intermediate disagreement remains open.

**S-IVB.** [Sections 7.3–7.4](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=97) give 857,243 N s of startup and 188,302 N s of cutoff impulse. The mass ledger says end of decay at 699.54 s. Even 909,464 N sustained for the full 0.20 s after the cutoff command would yield only 181,893 N s. The model preserves both the mass knot and total impulse using different curves. Residual force ends at 700.00 s, an estimate. This distinction also leaves discrepancies in transient flow. Integrated effective cutoff flow is about 45 kg versus 81 kg lost from the liquid ledger. The first startup estimates are 204 kg of effective flow and 165 kg removed from liquid. Table 20-9 charges 163 kg of buildup propellant and lists the 2 kg starter separately. These transient rates cannot be interpreted as a fully coupled plumbing simulation.

At 689.20 s, 901,223 N divided by the reconstructed specific impulse of 4,204 N s/kg gives 214.37 kg/s. O/F 4.932 partitions this into 178.234 kg/s oxygen and 36.138 kg/s hydrogen. [Table 7-1](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=99) gives 178.24 and 36.14. The chemistry model holds this ratio over the first burn. [Figure 7-2](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=98) shows a changing ratio, especially during buildup. One standardised slice leaves uncertainty in the species totals.

### S-IVB liquid inventory

[Table 7-3](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=108) gives several reconstructions. An earlier version mixed in the volumetric column at first cutoff, 61,354 kg of oxygen and 14,380 kg of hydrogen. The game now consistently uses the best estimate. The sums of liquid in and below each tank independently recover these entries from [table 20-5](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=239) and [table 20-7](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=241). Both tables are from the same evaluation. Agreement checks our interpretation of its columns.

| Range time, s | Event | LOX, kg | Liquid hydrogen, kg |
|---:|---|---:|---:|
| 552.20 | First ignition | 87,315 | 19,757 |
| 554.70 | First mainstage | 87,173 | 19,734 |
| 699.34 | First cutoff command | 61,300 | 14,395 |
| 699.54 | First end of decay in mass table | 61,232 | 14,382 |
| 9,856.20 | Restart | 61,151 | 13,301 |
| 9,858.70 | Second mainstage | 61,037 | 13,250 |
| 10,203.07 | Second cutoff command | 2,488 | 970 |
| 10,203.27 | Second end of decay in mass table | 2,427 | 958 |

The two coast endpoints give a liquid hydrogen decrease of 1,081 kg. [Section 7.5](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=102) estimates 1,081 kg boiled off and 966 kg vented from reconstructed temperatures. The 115 kg difference equals the increase in fuel tank gas mass, 52 to 167 kg. Helium also entered the fuel tank on repressurisation. Those totals alone cannot identify the gas composition or every flow. We interpolate coast losses over the continuous vent interval, 758.5 to 9,320.4 s. The actual vent, restart conditioning and auxiliary jets followed separate schedules.

At departure the 74,452 kg of liquid exceeds the 70,935 kg allocated to propulsion by 3,517 kg. Of this, 3,458 kg remains at the second command, and another 73 kg leaves the liquid phase during decay. This makes the whole liquid loss 71,067 kg, 132 kg above the delivery budget. The difference includes 59 kg already present at the command. Learn displays the liquid inventory, the portion outside the remaining delivery budget and the estimated coast boiloff. It holds the final inventories through the separation view. Later venting is outside that reading.

The pressure and species checks are in the [combined flight audit](flight.md#s-ivb-mass-closure). Changes to this partition leave the trajectory and force calibration intact. Gross restart mass is 134,051 kg versus 134,046 kg in [table 20-9](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=244). The effective thrust tail lasts to 10,203.624 s. The second ignition uses the 4.5 mixture position and a smooth transition toward 4.929 after 9,974.4 s. Values between the inventory knots are interpolations using integrated consumption.

### Chemical bounds

The [NASA CEA elemental representation of RP-1](https://ntrs.nasa.gov/citations/20060046631) uses CH₁.₉₅, giving a complete-oxidation O/F of about 3.41. For 2H₂ + O₂ → 2H₂O, the corresponding mass ratio is 7.936. If r is the actual O/F, fuel rate is ṁ/(1 + r) and oxidiser rate is r times that. The hydrolox slice above could make at most 200.69 kg/s of steam from the onboard oxygen. More than 13 kg/s of hydrogen would remain under this idealised calculation. Real exhaust contains radicals and other species. Kerosene combustion, soot, afterburning and radiative transfer require more information than a global O/F. The visual model scales a world-space volume with force and a carbon-feed or maximum-steam proxy. Its colour and brightness are artistic. The shader has no reacting-flow, optical spectrum or chemical-equilibrium solve.

## 4. Staging, mechanical geometry and electrical power

[Section 12](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=179) records nominal separation. There was no S-II camera for the second separation plane. The game estimates the relative motion by integrating the difference in specific force at 60 Hz, with common gravity across each short gap. The active acceleration follows the thrust ledger during ignition. The spent bodies receive finite effective velocity changes of 8.8 and 19.74 m/s rearward, estimated using the neighbouring [SA-507 flight manual, §1](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf#page=6). At one second the modeled gaps are 5.97 and 6.21 m respectively. The interstage falls behind as S-II accelerates. Exhaust impingement, differential drag, mass-centre migration and structural springback are omitted.

[The integrated flight test](flight.md#staging) also checks the settling motors on both staging joints. The four interstage jets can fire alongside the F-1 tailoff. The pair on the S-IVB skirt separate at 561 s with the case mass debit. The fitted 336 kN and 32 kN plateaus represent axial force after nozzle cant.

A useful independent scale check applies each recoil at once to its discarded stage and coasts it ballistically to zero radial velocity. First-stage apex is 114.46 km at 268.57 s against 115.0 km at 269.1 s. Second-stage apex is 188.69 km at 584.95 s against 188.8 km at 587.0 s. This calculation checks the initial speeds and gross flight geometry. It does not establish subsecond clearance.

The [Apollo 11 press kit, pp. 164–165](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=168) distinguishes one early arm, two late preflight withdrawals and five arms that follow first motion. The crew access arm has its own two-step sequence. The simulation uses the identifiers and approximate travel times in [SA-507 figure 8-8](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf#page=189). It estimates T−60 minutes for the access-only S-II arm and +0.48 s for the start of arm rotation. First motion itself occurred at +0.3 s. The [SA-507 manual](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf#page=187) describes a small vertical rise before carrier release. Separate carrier motions are omitted. The adjacent flight’s upper time bounds stand in for measured angle histories. The S-IVB aft head is placed at the aft skirt. All eight service arms reuse a representative truss mesh.

The four pressure dials in the White Room are illustrative ground-service instruments. The [historical closeout sequence](https://www.nasa.gov/history/50-years-ago-the-journey-to-the-moon-begins/) establishes the crew entry and hatch operation. No drawing or archived pressure series has been identified that assigns a specific line to each game dial. The 0–160 psig markings and needles are static. Learn explains the local pressure datum, with 102,030 Pa or 14.80 psia from the pad weather observation. That observation is distinct from pressure at the elevated crew level, suit pressure and cabin pressure.

The escape tower and boost protective cover share one transform between the cabin and external cameras. [CSM News Reference, printed pp. 142–143](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=190) describes a brief upward pull with about 4° of cant. The model assumes 1.08 s and an approximate tip rate. At +0.40 s the centre is 2.09 m ahead and 0.20 m to the side. Discards stay drawable well beyond the separation close-up. The S-IC mesh is approximately 10.06 m in diameter, with the tower tip near 110.7 m. The procedural Sculta shells, bells and fairings approximate the exterior. They omit individual engine gimbal deflections, much internal structure and the full pipe network.

[Electrical section 13](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=181) separates booster battery buses from [spacecraft power](power.md). The Learn estimates in `launchPower.ts` integrate I Δt / 3600 in ampere-hours after transfer at about T−50 s. S-IC reports ampere-minutes. Its operations and instrumentation batteries respectively use 29.6/60 and 90/60 Ah from 640/60 Ah each. S-II main load is approximated by a 36 A first interval and a 54.34 A second interval to reach 7.96 Ah. Instrumentation averages 22.84 A. Recirculation totals are allocated to the pump interval. The S-IVB battery profiles approximate the coarse steps and gaps in figures 13-1 through 13-4 only up to CSM separation. At orbital insertion these predict 2.11, 0.88, 1.41 and 12.85 Ah used by forward 1 and 2, then aft 1 and 2. Table 13-3 reports totals at 29,000 s, too late for a direct insertion comparison. The three Instrument Unit currents are means reconstructed from table 13-4 through 35,214 s. These are read-only estimates. They cannot simulate a wiring failure, switching transient, thermal derating, overcurrent or individual relay logic.

## 5. Orbit handoff, stability and player authority

Polar dynamics integrate ṙ = u, u̇ = aᵣ + v²/r − μ/r², v̇ = aₜ − uv/r and angular rate v/r. Earth’s μ is 3.986004418 × 10¹⁴ m³/s². A small geodetic radius and cross-track projection adjusts map arc during launch. The reported geodetic latitude at S-II separation is 31.883° N. The rendered ground track is near 31.948° N. The planar model omits full three-axis guidance and Earth oblateness during the powered ascent. It uses a mean Earth radius of 6,371 km for the shared orbit. At insertion, the integrated state has radial speed +1.8153 m/s, transverse speed 7,793.3585 m/s and period 88.161 min. AS-506 reports 88.18 min.

The report’s apogee and perigee use a **different radius datum**, 6,378.165 km. With that radius subtracted, the simulation gives 185.095 km and 181.823 km versus 186.0 km and 183.2 km. Eccentricity is 0.000249 versus 0.00021. This residual matters more than agreement to many digits against the previous game’s insertion state. The latter is a compatibility check protecting the downstream transfer.

The physics rate is independent of the display rate. Relative to the calibrated 60 Hz flight, the 30 Hz diagnostic gives −18.91 m radius, −0.0378 m/s radial speed and +0.0035 m/s transverse speed. At 120 Hz those differences become +9.08 m, +0.0186 m/s and −0.0012 m/s. At 240 Hz they are +13.53 m, +0.0274 m/s and −0.0022 m/s. All three difficulty modes land on the same nominal trajectory if correctly armed and left untrimmed. Manual intervention changes the integrated path. The 15 s arming window and training prompts are gameplay choices. The actual launch vehicle sequencer handled these timed events. The v1 save adapter transports the old departure from the nominal path into the revised model while preserving user trim, phase, order and clock.


## 6. What the first-stage tracking camera sees

Watch [the launch](http://127.0.0.1:4197/?chapter=count) from the side and rotate toward the exhaust axis. NASA’s [AS-506 tracking film, VJSC 1425D](https://commons.wikimedia.org/wiki/File:Flight_of_AS-506_%28Apollo_11%29_from_lift-off_to_1_min_after_S-IC_stage_separation%2C_VJSC_1425D-q1.ogv) shows individual bright regions near the base, a widening common plume and a much dimmer late first stage. The numerical reference comes from [the earlier Saturn V flight evaluation, §4.1.1 and figure 4-2](https://ntrs.nasa.gov/api/citations/20160013592/downloads/20160013592.pdf#page=64). The observations there cover AS-501 through AS-503. Applying the same limits to AS-506 is an estimate.

| Observation | How it enters the rendering |
|---|---|
| Fuel-rich gas between the exit and the flame front | The midpoint of the brightness ramp is 1.5 exit radii downstream, or 0.75 nozzle diameters, before turbulence. |
| Strong luminosity up to roughly 25–28 km | The bright end is fixed at the AS-506 pressure at 27 km. |
| Grey, faint plume from 40 km until first-stage cutoff | The visible emission falls to zero at the pressure at 40 km. A thin scattering envelope continues while engines are firing. |
| Four outboard engines continue after centre cutoff | Each source carries the individual power returned by the propulsion model. The centre can fade independently. |

[The CPU](../../src/world/plumes.ts) sends the exit coordinates, axis, power and pressure to WebGPU. For pressure $p$ the transition parameter $u$ is the clamped ratio $\ln(p/p_{40})/\ln(p_{27}/p_{40})$. The brightness control is $u^2(3-2u)$. It has no effect on thrust, propellant use or stage timing.

[The shader](../../src/gpu/exhaust.wgsl) intersects each sight line with the bounding cone, cylinder and distance to the nearest opaque object. For each integration point it adds the five cross-sectional density profiles before computing extinction and emission. For local extinction $k$ and path length $\Delta s$ the transmission factor is $\exp(-k\Delta s)$. This lets one part of the plume obscure another as the camera moves. It avoids a fixed drawing order for overlapping jets. The pad deflector limits the free path at launch.

The nominal 235 m luminous envelope, radius growth, density variation, apparent colour, mixing and wake length are visual fits. Neither gas chemistry nor temperature is inferred from film brightness. The simulation does not resolve the full flow through the trench, reverse flow onto the heat shield, base heating or the spectral response of the tracking film. Vent vapour, the ice shower, deck spray and the Mach 1 collar use particle images. The launch cloud is a volume: see section 7.

```sh
node --import tsx --test tests/booster.test.ts
URL='http://127.0.0.1:4197/?diagnostics' node scripts/check-exhaust.mjs
```

## 7. Liftoff as photographed: flame, cloud, ice, ground and staging

This section covers audit items L02, L13, L14, L16, L49, L51, L52, L57, L64, L66, L71 and L72. The references are KSC-69PC-442 (about 20 m up), S69-39525 (first motion), S69-40640 and S69-39961 to S69-39963 (tower clear, from across the water and from the tower top), S69-39526 (about T+12 s), KSC-69PC-397 and KSC-69PC-413 (climb and high altitude), and S69-39957 and S69-39958 (first separation, from the ALOTS aircraft). No Apollo 11 photograph of second separation was found. For the cloud, film [255-S-4655](https://archive.org/details/255-s-4655) of the US National Archives ("Apollo (11) Spacecraft #107, Saturn V Rocket, AS-506, Launch and Tracking") was viewed, above all its fixed shot from the east, level with the pad, from before the first flash to a minute after. Its running speed is not stated. The climb in it agrees with the simulated one if a second of film is about 1.25 s, so times read from it are good to about a second.

### What is measured, and what is fitted

| Item | From a source | Fitted or estimated |
|---|---|---|
| Trench and hardstand | 58 ft by 450 ft by 42 ft trench, 390 ft by 325 ft hardstand, 5% ramp ([press kit pp. 169–171](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=169)) | Where the south trench mouth meets the crawlerway. The median is drawn as an apron rising from the trench floor to the ramp. The mound slopes. |
| When the cloud starts and stops being fed | Engine thrust rise from −3.5 s and release at 0.3 s (AS-506 fig. 5-2). Tower clear near 9.5 s. Launcher opening 45 ft square | Heavy smoke from −6.4 s, at 0.8 of the full flow: the film shows a bright bank along the ground within a second of the first flash. The plume falls through the launcher's opening into the trench until it is wider than that: part of it strikes the deck from 4.5 s, and the trench stops being fed between 6 and 13 s |
| Cloud reach, rise and growth | Nothing measured | A flow solved once, offline: see below. Trench flow 40,000 m³/s a side and the lift of the gas are fitted to the film near the pad and to S69-39526, where the cloud stands about twice the tower at T+14 s (the vehicle's height in it gives that time) |
| Drift | AS-506 appendix A wind profile, the same one the flight uses | The lowest levels of that profile carry only about 1 m/s. The surface observation at launch was about 3.3 m/s from the south. The cloud therefore drifts more slowly than it probably did. After the last frame kept, at 48 s, it is carried whole, goes on rising at first at 3 m/s, spreads at 1.1 m/s and thins |
| Cloud colour and light | Photographs balanced on the rocket's white paint. KSC-69PC-387: plain grey. KSC-69PC-442: from the fire outward white, hue 50° at saturation 0.30 to 0.37, then grey below 0.08, and dark grey on the far side. S69-40640: hue 45° at 0.44, 36° at 0.29, 25° at 0.15 to 0.20 | Grey smoke, a little browner where the exhaust is fresh, white where it is steam from the deck water. All other colour is light: the Sun, the sky, the engine column, and the fires at the two ends of the trench |
| Flame near the pad | White from edge to edge, hardly wider than the stage, about 1.3 vehicle lengths long, dark collar below each nozzle (photographs above) | Envelope slope, opacity, colours |
| Plume aloft | Bright to 25–28 km and grey by 40 km (section 6) | A cone whose slope grows to about 0.3 in thin air, capped at a width growing with (p₀/p)^0.78, up to 2.6 times longer, orange lengthwise streaks that each run their own length, glow at the base |
| Ice and frost | A white curtain from the forward skirt to the fins and a second one on the tower side (KSC-69PC-442) | 640 pieces released between −3.2 s and 11.5 s, their fall speeds and sizes, the share of frost left afterwards |
| Deck water | 50,000 US gal/min from liftoff (press kit p. 171) | Drawn as mist only. No sheets of water, no trench water before liftoff |
| Mach 1 collar | Mach 1 at 66.3 s (AS-506 table 2-2) | Mach 0.9 to 1.3, below 13 km, at two shoulders of the stack |
| Retrorockets | Eight on the first stage for 0.54 s, four on the aft interstage for 1.52 s ([SA-507 manual §IV](https://apollojournals.org/afj/ap12fj/pdf/a12_sa507-flightmanual.pdf)) | Mounting positions, plume size, the cloud left behind |
| J-2 plume | Nearly clear exhaust | A pale core with shock cells, a faint widening sheath and a glow at each exit, set by eye so that running engines can be seen against sunlit cloud |
| Ground | USDA photograph CYS-1KK-113 of 27 December 1969, registered to present-day USGS orthoimagery | All colour. See [the input notes](../../scripts/inputs/README.md) |

### How it is drawn

The cloud was a sum of moving parcels until 16 December. It read as separate orange blobs, so it was replaced by a flow.

[The solver](../../scripts/launch-smoke.py) runs once, offline, on a Mac GPU (PyTorch). It solves an incompressible flow with buoyancy on 320 × 128 × 160 cells of 4 m, from −6.4 to 60 s in steps of 0.04 s: MacCormack advection, conjugate gradients with a multigrid preconditioner for the pressure, and vorticity confinement. The mound, its trench, the crawlerway ramp and the launcher base are solid, the umbilical tower is a drag. Exhaust enters at the deflector and leaves by both ends of the trench. Once the vehicle is clear, gas and steam also leave the foot of the plume sideways over the deck. Thrust rise, climb and wind come from the game ([feeds](../../scripts/launch-smoke-feeds.mts)). Smoke, heat, a short-lived fire and the share of steam are carried by the flow.

Hot smoke does not sink. The gas stays lighter than air however much it is diluted, so its lift is g·(1 − 1/(1 + k·heat)) and nothing weighs on it. An earlier version drove a column of gas down on to the deck and used a lift proportional to heat, and up to half of the smoke near the launcher sank. Two things here are not physics. Eddies at this cell size still carried the rims of billows down, so smoke outside the trench and the foot of the plume resists downward motion, and the return flow goes through clear air. That adds lift, so k is set to 0.6 where the true figure is several times higher. The packer measures the result for each frame, where there has been smoke for a second: mean vertical speed, the same near the launcher, and the largest region sinking faster than 1 m/s as a mean over 16 m. The tests hold that region under one billow at all times.

[The packer](../../scripts/launch-smoke-pack.py) keeps 84 frames up to 48 s (0.2 s apart at first, 0.4 s to 14 s, then up to 2 s) of 128 × 48 × 64 cells: smoke, fire, and at half size velocity and the share of steam, each frame in its own box, as grey WebP images in one file. It also traces each frame from the default camera and records how much smoke stands before the engines and the open flame, and whether any piece of smoke hangs alone in the picture. The tests hold the flame and the engines in view from release to 10 s.

Since 17 December the cloud is the cloud lab's. The lab is a testbed in which the owner tuned the light by eye on 17 December ("Owner v1", [src/data/owner-lighting-v1.json](../../src/data/owner-lighting-v1.json), also kept in docs/research/). The owner's values only mean something on the code they were tuned with, so the game does not re-implement that code: it runs it. The lab's shader as approved was cut, with no other change, into the pieces the game also needs, in [src/gpu/cloudLook/](../../src/gpu/cloudLook/). The lab ([lab/shader.ts](../../lab/shader.ts)) puts its own stand-in scene, path tracer and image passes back between them, and the rebuilt text is the approved file byte for byte. [tests/cloud-shared.test.ts](../../tests/cloud-shared.test.ts) holds every shared piece to its SHA-256, so a change to one needs the owner's approval again. The lab's parameter list and defaults ([src/world/cloudParams.ts](../../src/world/cloudParams.ts)) and its light tables ([src/world/cloudLight.ts](../../src/world/cloudLight.ts)) moved to src unchanged. The lab's opening preset and the game both read the owner's values from that one file.

What is shared, from the lab's cloud.wgsl and detail.wgsl:

- the input block (`struct U`) and its bindings;
- `blend`: the two frames carried along their flow into steam and soot density, temperature and heat;
- `bakeDetail`: the cubic B-spline, with the optional erosion and fine noise, baked into a volume twice the grid;
- `illuminate`: the optical depth from every cell to the Sun, up, down and up to eight fires;
- `fastPass`, the march with its sources: albedo per medium, two Henyey-Greenstein lobes, Wrenninge octaves, Beer-powder on steam, the fires at Planck radiance falling off as I/(d² + r²), and the glow of the hot gas, in kcd/m².

The lab's Supercell options and its empty-space grid come along too, switched off as the owner left them.

What is the game's own ([src/world/cloudHost.ts](../../src/world/cloudHost.ts), [src/gpu/launchCloud.ts](../../src/gpu/launchCloud.ts), [launchCloudHost.wgsl](../../src/gpu/launchCloudHost.wgsl), [launchCloud.wgsl](../../src/gpu/launchCloud.wgsl)), and how it fills the input block the way the lab's page does:

| Input | Lab | Game |
|---|---|---|
| Camera | its presets | the game's camera, in site axes |
| Sun | the game's direction and beam at T0; measured 318 W/m² direct at 100 lm/W, times 1.09 | the same quantities at this mission time: the game's Sun direction and beam colour, AS-506 table A-2 through src/flight/daylight.ts |
| Sky and ground | CIE type-13 sky from 227 W/m² diffuse at 125 lm/W, blueness 1, ground albedo 0.25 | the same, from the game's diffuse light at this time |
| Engine column | from the vehicle's base to 20 m below the deck, at the thrust | from the game's engine exits along the jet to where the game ends its flame (about 8 m below the deck), at the engines' level, the plume's visibility and the game's flicker |
| Trench fires | at the two mouths, fed by the trench feed | the same, with the game's flicker |
| Scene | its stand-in pad, tower, vehicle and flame capsule stop each ray | the game's depth buffer and the lab's flame capsule stop each ray |
| Late cloud | the stored frames to 48 s | the same; after 48 s the game's thinning and fade scale the extinction |
| Image | a jittered frame at a time, averaged over 64 when still; AgX at 0 EV | one unjittered frame in the game's unit, so that a white surface under the same Sun and sky has the game's own white value; then the game's depth cut, bloom, ACES and exposure |
| Quality | its governor while the view moves | `CloudGovernor`: first the lab's still image at the owner's settings (a quarter-size cloud, 512 steps, both volumes full), then the lab's moving levels (48, 32 and 24 steps; a sixth, an eighth) and its Low volumes, chosen by frame time. It never changes a look value |

Parity ([scripts/check-cloud-parity.mjs](../../scripts/check-cloud-parity.mjs), quintus, 17 December): with the lab's own inputs (its Sun and sky, fires, camera and scene distance) and an unjittered ray start, the game's input block equals the lab's field for field. Its cloud image equals the lab's pixel for pixel, at the film and KSC-69PC-442 cameras, at T+2, 5 and 10 s: the 95th percentile of the absolute difference over the cloud's pixels is 0 in every channel and in transmission. The lab on the shared files draws its own page exactly as the approved copy does. Unjittered, no channel differs. At the owner's settings, with jitter, at most 1/255 differs in fewer than 0.05% of channels, from the frame count the jitter follows.

With the game's own inputs, at the same camera and time, the cloud (in kcd/m², over the lab's white) is dimmer where fire lights it. Red is 0.81 to 0.90 of the lab's at the film camera and 0.73 to 0.87 at KSC-69PC-442; blue is 0.92 to 0.96. The changed inputs account for it. The column ends at −8 m, not −20 m, so its three lights are 0.25 (T+2 s) and 0.61 (T+5 s) of the lab's, and both fires flicker (0.84 to 0.95 at these instants). The Sun changes by less than 1.5% by T+10 s. Transmission is 2 to 6% higher, because the game's scene stops rays where the lab's stand-in scene does not.

In the game's picture the cloud is lighter and yellower than on the lab's page. The game's tone map is ACES where the lab's is AgX, and the game stops down 0.3 while the flame is near. Rendered through ACES at that exposure, the lab's own cloud measures 11 to 13% brighter where the cloud is than the lab as the owner saw it, and its fire-lit parts turn from cream to yellow. scripts/check-launch-look.mjs measures the game 12 to 17% above the lab there.

Sources for the method: the cloud lab and the report it follows (docs/research/, "Real-Time Fire-Lit Smoke for a Saturn V Launch on WebGPU"): Wrenninge's octaves of multiple scattering, Hillaire's two-lobe phase, Schneider's Beer-powder, and Sigg and Hadwiger's cubic filtering (GPU Gems 2, chapter 20). Also Grant, Anderson, Ortiz and Tessendorf, "A Simple Improvement of Gas Simulation Quality", for advecting the stored fields by their own velocity at render time. Not used since 17 December: Schneider, "Nubis Cubed" (SIGGRAPH 2023), for eroding a soft profile by value (the lab has it as an option, off).

The cloud, the ice, the spray, the collar, the retrorockets, the frost and the exposure all take mission time. The grid is brought up to date every frame for 70 s, then every 0.1 s, then every 0.25 s. The flame and the weather clouds still flicker on the render clock, which also stops in a pause but does not speed up in fast-forward.

Near the camera the 1969 photograph is too coarse, so [the ground shader](../../src/gpu/sky.wgsl) adds invented cover on land: five scales from 4.8 m clumps down to 1 cm litter, each faded out where a pixel cannot hold it.

### GPU time

Measured on quintus (M5 Max) in headless Chrome at 2560 × 1664, High, with `scripts/profile-flight.mjs` adapted to the development server. Passes overlap on this GPU, so the figure is the span of the whole command buffer. The GPU was kept busy with four renders per frame, each with the weather and the cloud grid forced to update, because an idle Apple GPU slows its clock and the readings then vary twofold. Median of three alternating runs, in milliseconds. "Cloud" is the same session with the cloud switched off on alternate renders.

| View | Before | After | Ratio |
|---|---:|---:|---:|
| Tracking, 6 s into the final count chapter | 3.34 | 4.06 | 1.22 |
| Tracking, 0.5 s into the first-stage chapter | 3.60 | 4.65 | 1.29 |
| Tracking, 3 s | 3.74 | 4.72 | 1.26 |
| Tracking, 5 s | 3.54 | 4.52 | 1.28 |
| Tracking, 5 s, zoomed out to 2.6 | 3.28 | 4.19 | 1.28 |
| Tracking, 9 s | 3.41 | 4.19 | 1.23 |
| Tracking, 12 s | 3.41 | 4.19 | 1.23 |
| Tracking, 12 s, zoomed out to 2.6 | 3.67 | 4.52 | 1.23 |
| Chase, 12 s | 1.90 | 2.82 | 1.48 |
| Tracking, 27.3 s | 3.02 | 3.74 | 1.24 |
| Tracking, 66 s | 4.33 | 4.59 | 1.06 |
| Tracking, 95 s | 3.93 | 4.33 | 1.10 |
| Tracking, 110 s | 3.02 | 4.00 | 1.32 |
| Tracking, second stage, 60 s in | 2.03 | 2.42 | 1.19 |

"Before" is commit `0f72f0b`. "After" is commit `94c7992` with the launch changes alone. The dearest view is the tracking view at 66 s in both builds. The chase view at 12 s gained most in proportion, because the cloud fills a frame that was cheap before: it stays the cheapest first-stage view. The machine was indexing its disk during some runs, and single readings of the new build went as high as 6.9 ms then. Switching the cloud off on alternate renders in one session put its own cost at 0.45 ms in the tracking view at 12 s, 0.9 ms at 5 s and about 1 ms in the chase view.

The phone profile (824 × 1796, one sample per pixel, the small grid, the coarse pass at a third of the output size) is harder to read because the GPU is lightly loaded: single readings scatter between 1.0 and 2.5 ms in both builds. Medians of three alternating runs, before and after: 1.83 and 1.97 at 5 s, 1.70 and 1.83 at 12 s, 2.10 and 2.10 in the chase view, 1.70 and 1.57 at 95 s. The difference is within the scatter.

Third pass, High, same method, medians of three alternating runs against the second pass as committed: 3.87 and 3.60 ms in the count, 4.65 and 4.65 at 3 s, 4.46 and 4.52 at 5 s, 4.06 and 4.13 at 9 s, 4.06 and 4.00 at 12 s, 2.88 and 2.88 in the chase view at 12 s, 3.54 and 3.67 at 27.3 s, 4.59 and 4.59 at 66 s, 4.00 and 4.00 at 110 s. On the phone profile: 2.03 and 2.03 at 5 s, 1.97 and 1.70 at 12 s, 1.83 and 1.64 in the chase view. One step of the timer is 0.065 ms. The chase view at 12 s stays near 1.5 times commit `0f72f0b`, whose own readings ran from 1.70 to 2.36 ms. Switching the cloud off there saves 0.75 ms, and emptying the march saves 0.5 ms of that. Halving the step budget, dropping the fine octaves, finding one surface instead of three and quadrupling the clear-air stride each changed it by 0.1 ms or less. Only fewer rays helped: a quarter of the output size instead of a third gave 2.62 ms.

Fourth pass, the solved cloud, High at 2560 × 1664, tracking view with time held, same method without the weather forced, medians of three alternating runs against the parcel cloud: 2.16 and 2.16 ms at 3 s, 2.23 and 2.23 at 5 s, 2.29 and 2.16 at 9 s, 1.90 and 1.64 at 12 s. The machine was busy with other work, so these compare with each other and not with the tables above. Two rounds on the phone profile: 2.10 and 2.16 before, 1.77 and 2.29 after at 5 s, 1.70 and 2.10 before, 2.10 and 1.90 after at 12 s, which is scatter. The count, the chase view and the later climb were not measured again.

Fifth pass, grey smoke lit by two fires, same method, medians of three alternating runs against the parcel cloud, machine busy: 1.77 and 1.97 ms at 9 s into the final count, 2.23 and 2.36 at 5 s, 2.36 and 2.23 at 9 s, 1.90 and 1.90 at 12 s. A version with eight more march steps gave 1.90 and 1.90 at 5 s into the count and 2.16 and 2.16 at 3 s. Late in the count the parcel cloud covered much less of the picture. The phone profile was not measured again.

Sixth pass, the cloud lab's code (17 December), quintus at 2560 × 1664, High, the default launch camera with time held, GPU otherwise idle. The cloud alone was measured by encoding its passes 40 times in one command buffer and timing that by wall clock, less an empty one, minimum of 11 rounds, in milliseconds:

| T | Before: grid + march | Lab's full quality (level 0) | Lab's moving level (48 steps) | A sixth, 32 steps (level 3) |
|---|---:|---:|---:|---:|
| +2 s | 0.16 + 0.45 = 0.61 | 0.43 + 1.29 = 1.72 | 0.45 + 0.50 = 0.94 | 0.44 + 0.18 = 0.62 |
| +5 s | 0.16 + 0.59 = 0.75 | 0.44 + 1.78 = 2.22 | 0.46 + 0.52 = 0.98 | 0.44 + 0.18 = 0.62 |
| +10 s | 0.16 + 0.39 = 0.55 | 0.43 + 1.19 = 1.62 | 0.43 + 0.33 = 0.76 | 0.43 + 0.13 = 0.56 |
| +30 s | 0.14 + 0.05 = 0.19 | 0.37 + 0.05 = 0.41 | 0.37 + 0.05 = 0.42 | 0.37 + 0.02 = 0.39 |

The whole frame's GPU span (10th percentile, scripts/profile-flight.mjs instrumentation), before and at the lab's full quality: 1.97 and 2.95 ms at T+2 s, 2.23 and 3.60 at T+5 s, 1.97 and 2.95 at T+10 s, 1.84 and 2.10 at T+30 s; at the lab's moving level 2.16, 2.36, 2.10 and 2.10. At full quality the cloud costs about three times what it did, and more than the budget of the renderer it replaces. Its grid passes alone (2× bake, full light volume) cost more than the old cloud at T+30 s. The governor gives the lab's lower levels only when frames run over 13.3 ms, which the M5 Max never reaches here, so on this machine the game stays at full quality. Making full quality cheaper would change its pixels, which needs the owner's approval: see the report of 17 December.

An M2 was not available. The budget of 60 fps on an M2 is therefore not verified.

### What still differs from the photographs

- The sky. The photographs show clear deep blue or a pale haze. The game keeps its own scattered cloud.
- The photographs are exposed for the flame: their sky is deep blue and the shaded smoke is darker than the game's.
- From the film's own camera the banks at 6 and 10 s stand half to two thirds as high as the tower. In the film they are a third to a half.
- The glow around the flame is a soft disc fitted to the film. It is not scattered light that was calculated.
- The first front beside the launcher is still a smooth dome at −5 s. The film shows a ragged one.
- The solver's cells are 4 m and the stored frames coarser, about 7 × 4 × 4 m. Nothing smaller is drawn, so the cloud is smooth where the film shows broken edges.
- Smoke near a camera is not thinned any more (the lab does not), and the jet no longer keeps a clear column: the flame capsule stops the rays, as in the lab. A camera inside the cloud sees a wall of smoke.
- At phone and Low settings, and when the governor lowers it, the cloud is drawn with fewer pixels, steps and baked cells, and is softer.
- The cloud casts a shadow on the ground and the pad, but not on the vehicle, and the vehicle casts none on it. Ice and spray are not lit by the scene's Sun.
- The service arms are parked by 20 m of climb, but each hinge is on the centre line of the tower face, so a parked arm still stands about 3 m out towards the vehicle. The real arms hinged at a corner and folded along the side.
- The launcher still stands on solid blocks. The real one stood on open pedestals with flame visible beneath.
- The high plume is an open, streaked, orange cone from about 95 s. The photographed one flares to about twice the width for its length, is a deeper orange and has broader dark lanes. The game's streaks are fine and its sides only mildly ragged.
- The invented ground cover reads as grass from a standing camera, but it is grain on a flat plane: no blades, no palmetto, no relief.
- Second separation and the J-2 plumes were set without a photograph of Apollo 11.

```sh
node --import tsx --test tests/launch-effects.test.ts tests/booster.test.ts
uv run --with opencv-contrib-python-headless --with numpy python scripts/cape1969.py
```
