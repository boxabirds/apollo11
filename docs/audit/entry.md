# Apollo 11 return and atmospheric entry audit

**16 December 2026 · Scope runs from trans-Earth injection through first water contact.** The nominal game trajectory passes through the recovery corridor, produces both reported acceleration pulses and reaches the water 929.25 seconds at 60 Hz after entry interface. The endpoint, bank profile and some event timings are **calibrated**. The historical heat load depends strongly on which part of the shield is compared. See the [independent heating audit](heat.md). The service module ledger includes a fit for unresolved consumption.

The [Apollo 11 Mission Report, §7.5](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=113) explains a key limit on any reconstruction. The onboard recorder was unavailable. Communications blackout removed most of the early telemetry. Tracking, limited aircraft reception, onboard readouts, crew recollections and postflight analysis have different uncertainty. There is no complete roll or temperature record to replay.

## Reproduce the numbers

Run these commands in the project directory with dependencies installed. They do not require a network connection or a production build.

```sh
node --import tsx scripts/audit-entry.mjs
node --import tsx scripts/audit-heating.mjs
node --import tsx --test tests/entry.test.ts tests/thermal.test.ts
```

[The numerical audit](../../scripts/audit-entry.mjs) begins at the playable departure chapter, flies through separation and prints JSON. It samples a constant 60 Hz trajectory, then repeats at 30 and 120 Hz and exercises the display clocks separately. The [regression tests](../../tests/entry.test.ts) also cover hand-flying, missed events, mid-burn saves, old checkpoints, retry and oversampled deployment. Reported decimal places distinguish numerical runs. They do not imply equally precise historical observations.

- **Input** means supplied by mission timing, geometry, a published table or a fixed navigation point.
- **Fit** means a model parameter was chosen to reproduce the observation. Related quantities share the same constraints.
- **Check** means the quantity was calculated separately or withheld from the fit. A check of numerical consistency can still share physical assumptions with the simulator.
- **Estimate** means the simulator supplies a value for which the historical sources do not supply a comparable measurement.

Times are ground elapsed time from liftoff, shown as hours, minutes and seconds, or seconds after the 400,000 ft entry interface (EI). One nautical mile is 1,852 m. A pound in a mass table is 0.45359237 kg. Flight path angles use the local geocentric horizontal. Geodetic height uses the normal to the reference ellipsoid.

## 1. From lunar departure to entry

The [burn solver](../../src/flight/guidance.ts) integrates a finite service engine burn and varies duration and pitch to reach a target radius and velocity. During the burn an effective 5.619° yaw sets the in-plane share of thrust. At cutoff the model rotates the orbit into the fitted departure orientation and adds the moving Moon’s position and velocity. [The coast](../../src/flight/transfer.ts) then integrates three axes in an Earth-centred inertial frame. It includes Earth’s central gravity and J₂, and the differential accelerations from the Moon and Sun. Fourth-order Runge–Kutta steps shorten near either body. The correction applies thrust within each gravity step. A step ends exactly at cutoff.

Both crossings use 69 geometric state vectors for each body from [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/), DE441, targets 301 and 10 relative to 399, every three hours from 16 July 1969 12:00 UT through 25 July 00:00. [The import script](../../scripts/moon-motion.mjs) rotates positions and velocities to the mean equator of launch. [Cubic Hermite interpolation](../../src/flight/ephemeris.ts) preserves the sample positions and velocities between the local [Moon](../../src/data/moonMotion.json) and [Sun](../../src/data/sunMotion.json) records. See [the orbital audit](orbits.md) for the force model.

The comparison uses [mission report tables 7-I and 7-II](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=116), [table 7-VI](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=119), the [engine performance table](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=141) and [mass table A-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=335).

| Quantity | Report | Nominal simulation | Interpretation |
|---|---:|---:|---|
| Ignition | 135:23:42.28 | 135:23:42.30 | Input rounded to 0.1 s |
| Ignition altitude above Moon | 52.4 nmi | 54.48 nmi | Check, 2.08 nmi high after lunar rendezvous |
| Ignition speed | 5,376 ft/s | 5,369.44 ft/s | Check, 6.56 ft/s low |
| Duration | 151.41 s | 151.40 s | Fit |
| Ignition → cutoff mass | 36,965.7 → 26,792.7 lb | 36,965.7 → 26,792.7 lb | Input and fitted effective mass flow |
| Engine velocity increment | 3,279 ft/s | 3,279.0 ft/s | Fit to mass ratio and reported increment |
| Cutoff altitude and angle | 58.1 nmi, +5.13° | 58.100 nmi, +5.130° | Fit |
| Cutoff speed | 8,589 ft/s | 8,589.28 ft/s | Fit within report rounding |
| Perigee with no correction | 69.4 nmi | 66.57 nmi | Check, geodetic height at closest approach without drag |
| Midcourse correction ignition | 150:29:57.4 | 150:29:57.4 | Input |
| Height and speed then | 169,087.2 nmi, 4,075 ft/s | 169,087.16 nmi, 4,074.71 ft/s | Within rounding, included in departure fit |
| One homeward correction | 4.8 ft/s | 4.8003 ft/s | Fit, 1.46314 m/s |
| Correction duration | 10.0 or 11.2 s | 10.001 s | 7-II ignition to cutoff gives 10.0 s. 7-VI lists 11.2 s |
| CM/SM separation | 194:49:12.7 | 194:49:12.7 | Input |
| Separation height, speed, angle | 1,778.3 nmi, 29,615.5 ft/s, −35.26° | 1,778.31 nmi, 29,615.43 ft/s, −35.261° | Check |
| Separation latitude, longitude | 35.09° S, 122.54° E | 35.019° S, 122.740° E | Check, about 20 km on Earth’s surface |
| EI inertial heading | 50.18° east of north | 50.1815° | Calculated from the fitted trajectory |

The effective specific impulse of 316.64115 s comes from $g_0 I_{sp}\ln(m_i/m_f)=999.4392$ m/s. This is the integrated thrust effect. The difference between the speed magnitudes at ignition and cutoff also includes gravity and steering.

The solver perturbs all three components of the midcourse velocity change. Each trial propagates from the reached state to the prescribed EI time and returns the Cartesian miss distance on each axis. The target at 400,000 ft is within the rounding interval of the latitude and longitude in [table 7-VII](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=120). Departure speed, direction and entry location were calibrated together to match the correction and angle of entry. The player can change the departure burn. A new correction is then solved from the changed state.

For the uncorrected check the audit deletes the pulse and brackets zero radial speed. Closest approach is 66.475 nmi above an equatorial sphere, 66.569 nmi above the ellipsoid at that instant. This is 2.83 nmi lower than the 69.4 nmi solution in [§7.4.8](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=113). The same report’s table 7-VI lists a −0.70° interface crossing after departure alone. Crossing at 65.83 nmi requires a lower perigee than either estimate. These figures cannot describe a single uncorrected trajectory. Both the simulation and §7.4.8 put perigee above the entry interface.

**Navigation and mass limits.** [Earth fixes](../../src/flight/transferFrame.ts) at midcourse and separation come from the position, velocity and Earth rotation. The powered lunar leg still uses a fitted orientation at cutoff. The model omits higher harmonics, a continuous three-axis solution of that powered turn and the impulse of the separation springs during final approach to Earth.

**Mass closure is a fit.** [The service ledger](../../src/flight/serviceLedger.ts) spreads unresolved losses over the intervals between events in table A-I. A common fraction of these losses is assigned to service attitude control to reproduce the 560 lb mission consumption. Explicit docking, separation and correction charges are additional. The homeward correction consumes 6.265 kg from that supply plus a separate background allowance of 0.0014 kg during the same ten seconds. At separation the game retains **5,075.64 lb of service propulsion propellant and 780.00 lb for attitude control**, compared with 5,064 and 780 lb in [§8.11](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=154). The main supply is 11.64 lb high, or 0.23%. Gross mass is 26,656.50 lb against 26,656.5 lb. Agreement in total mass cannot validate individual tank contents or valve duty.

## 2. Aerodynamics, steering and radio

The [Earth figure](../../src/flight/earthFigure.ts) uses WGS 84 geometry. At EI the simulation subtracts the local velocity of Earth rotation from the inertial east component and rotates geocentric north and radial velocities to local geodetic axes. From then on [the motion solver](../../src/flight/entryMotion.ts) integrates latitude, longitude, height and north, east and up velocity in a rotating frame. It includes the J₂ gravity term, centrifugal and Coriolis forces, and changes in local basis.

Dynamic pressure is $q=\rho V^2/2$ with **air-relative** speed. Lift and drag use an area of 12.017 m² and the trim coefficients in [NASA TN D-6725, table I](https://ntrs.nasa.gov/api/citations/19720013191/downloads/19720013191.pdf#page=12). The Mach 29.5 lift-to-drag ratio is 0.301. Pitch is trimmed by lookup. Roll is dynamic. The [roll controller](../../src/flight/cmControl.ts) predicts valve openings, coasting and braking over two-second intervals with a 20°/s target limit. It integrates the torque from each individual jet about the reported centre of gravity. The player can change bank manually. The baseline commands are fitted to the trajectory. Pitch, yaw and the onboard range predictor remain simplified. See [jets, guidance and visible heating](cm-control.md) for geometry, pulse scheduling and limits.

The crew described their two pulses and the target change in [§4.19](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=49). Compare [table 7-VII](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=120), [§8.6.7](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=137) and the [Apollo Flight Journal, day 9](https://apollojournals.org/afj/ap11fj/27day9-entry.html).

| Quantity | Report or journal | Nominal simulation | Interpretation |
|---|---:|---:|---|
| EI time, position | 195:03:05.7, 3.19° S 171.96° E | Same to report precision | Input |
| EI altitude and flight path | 121,920 m, −6.483° tracking, −6.488° onboard | 121,920.00 m, −6.483° | Height follows the target position, departure conditions fitted to angle |
| EI inertial speed | 36,194.4 ft/s | 36,194.24 ft/s | Check |
| EI airspeed | 35,024 ft/s | about 35,024 ft/s | Check after rotation |
| Maximum inertial speed | 36,277 ft/s | 36,275.69 ft/s | Check |
| Signal loss → return | estimated EI +17 → +231 s | +17.32 → +231.23 s | Fit |
| 0.05 g threshold | about +28 s | +27.67 s | Check |
| First maximum | 6.56 g reconstructed | 6.562 g at +81.80 s | Fit |
| Local circular speed crossing | about +133 s | +124.25 s | Check, about 9 s early |
| Low point → top of skip | Small skip, P66 unused | 55.92 km at +87.18 s → 68.66 km at +250.37 s | Estimate |
| Second maximum | crew estimate 6 g | 6.004 g at +382.30 s | Fit |

The simulation labels P63, P64, P65 and P67 using the 0.05 g threshold, local circular speed and the top of the fitted skip. These approximate the program sequence. For example, P67 starts at +250.37 s here, while the journal’s commentary already places the computer in P67 around signal reacquisition. The signal flag uses a fitted density and velocity threshold. The visible envelope instead follows heat flux and speed. Neither the electron population nor radio transport is solved.

**Independent work check.** Before upper switch closure there is no horizontal wind in the model. Lift and Coriolis are perpendicular to velocity. The audit integrates drag power per unit mass, $D V/m$, separately from the state update, then compares it with the decrease in rotating-frame specific energy. The potential includes Earth’s monopole, J₂ and the centrifugal term. Integrated drag work is 58.064381 MJ/kg versus an energy drop of 58.064409 MJ/kg. The residual is −27.41 J/kg, about 0.47 parts per million. This checks force directions and the rotating coordinate equations. The drag coefficient and atmosphere are shared inputs.

## 3. Heat transfer and materials

[The thermal solver](../../src/flight/entryThermal.ts) resolves five locations with 49 nodes each. The windward column at the Apollo 4 radiometer location starts 68.58 mm thick. It uses a moving surface, finite-volume conduction, temperature-dependent heat capacity and conductivity, irreversible char history, Arrhenius decomposition and a tabulated recession law capped by oxygen diffusion. Virgin density falls from about 513 to 256 kg/m³ as material chars. Pyrolysis consumes 800 Btu/lb of gas. Carbon oxidation supplies 5,000 Btu/lb of consumed char. See [the oxygen limit and flight comparison](heat.md#energy-and-oxygen). Material curves and losses draw on [NASA RP-1289, §4](https://ntrs.nasa.gov/api/citations/19930009576/downloads/19930009576.pdf#page=41), [NASA TPSX](https://tpsx.arc.nasa.gov/Material?id=37) and [NASA TN D-7564, figure 4](https://ntrs.nasa.gov/api/citations/19740007423/downloads/19740007423.pdf).

Three different heat quantities matter.

1. The independent **gross diagnostic** adds the [Sutton–Graves](https://ntrs.nasa.gov/citations/19720003329) cold-wall continuum estimate $1.7415\times10^{-4}\sqrt{\rho/4.694}\,V^3$ in W/m² to [Tauber–Sutton](https://ntrs.nasa.gov/citations/19910048758) shock radiation. The model caps the radiation correlation at its 3 m radius limit and tapers it between 8 and 9 km/s. The physical curvature radius exceeds that limit.
2. **Incident heating** in telemetry starts with the local Apollo convection factor times the Detra–Kemp–Riddell estimate. It bridges toward the free-molecular limit in thin air and adjusts convection for wall enthalpy and the gases leaving the resin. It includes positive convective heating and incident radiation. Cooling at low Mach uses forced convection with a flat-plate estimate.
3. **Net energy** includes combustion at the surface. Heat reaching deeper layers is lower after radiative emission, decomposition and cooling. Conduction and the moving boundary distribute what remains.

| Diagnostic | Reference | Simulation |
|---|---:|---:|
| Gross stagnation peak | 286 Btu/ft²/s reference | 298.67 Btu/ft²/s, 4.4% high |
| Gross stagnation load | 26,482 Btu/ft² reference | 19,366.80 Btu/ft², 26.9% low |
| Windward reconstruction, peak | 286 Btu/ft²/s reference | 298.45 Btu/ft²/s, 4.4% high |
| Windward reconstruction, load | 26,482 Btu/ft² reference | 27,212 Btu/ft², 2.8% high |
| Hot-wall incident peak and integral | No matched face record | 2.854 MW/m² and 156.24 MJ/m² |
| Energy leaving by emission and low-speed convection | Model outputs | 141.80 and 2.46 MJ/m² |
| Energy consumed by decomposition and released by oxidation | Model outputs | 9.52 and 6.45 MJ/m² |
| Peak face temperature | Model output | 2,830 K |
| At contact, surface and backing | Model outputs | 364 K and 301 K |
| Recession and equivalent remaining char | Model outputs | 2.16 mm and 17.78 mm |

[NASA TN D-7564, table III](https://ntrs.nasa.gov/api/citations/19740007423/downloads/19740007423.pdf#page=16) presents **reference** rate and load. The table alone does not establish a matching wall condition, characteristic radius or radiation convention. Its 3.248 MW/m² and 300.74 MJ/m² equivalents are scale checks. The [heating audit](heat.md) compares two locations using the same trajectory through drogue deployment. At the windward reference point documented for Apollo 4, a larger fraction of the peak comes from the longer convective pulse. This largely explains the numerical difference without rescaling the simulator’s surface heating. The Apollo 11 reference location remains uncertain. The fixed-incidence historical chart reconstruction runs only in the audit. The live material model uses moving incidence, the modern radiation estimate and a separate thermal history at each station.

The windward column releases 5.12 kg/m² of gas and consumes 0.55 kg/m² of char. Integrating the [five columns](heat.md#the-moving-shield) over the spherical face gives 60.92 kg lost by drogue deployment and 61.03 kg by contact. The total from EI to the drogue event in table A-I is 491.8 lb or 223.08 kg, including jet fuel and cover release. After the model’s control expenditure and material loss, a 149.01 kg effective forward assembly closes the balance to 0.15 lb. This residual also absorbs any omitted material and equipment. The revised mass history moved splashdown by about 1.5 km with the former roll commands. The fit changed selected commanded roll angles by at most 1.0° and the estimated main switch by four pressure feet. Mid-entry saves from the previous revision retain their original single-column area and cover calibration because the other thermal histories cannot be reconstructed from that checkpoint.

## 4. Earth landing sequence

Pressure comes from a [1976 standard atmosphere](https://ntrs.nasa.gov/citations/19770009539) profile with a fitted warm lower layer. Below 10 km the pressure altitude is 0.948 times true height. Above 25 km the two coincide. The derivative of the mapping adjusts density and virtual temperature for hydrostatic consistency. There is no local radiosonde profile in the simulation. The 18-knot surface wind from 060° is chosen from [the crew’s report](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=49) and [the recovery aircraft’s radio estimate](https://apollojournals.org/afj/ap11fj/27day9-entry.html), with a smooth reduction to zero between 1.6 and 5.5 km.

| Physical event | Time from EI | True height | Pressure altitude | Airspeed |
|---|---:|---:|---:|---:|
| Upper baroswitch latched | 539.20 s | 7,714 m | about 24,000 ft | 142.8 m/s |
| Forward cover release | 539.60 s | 7,658 m | 23,819 ft | 142.4 m/s |
| Drogue deployment | 541.20 s | 7,435 m | 23,126 ft | 140.3 m/s |
| Drogues released, pilots deploy | 591.12 s | 3,554 m | 11,054 ft | 63.2 m/s |
| Contact | 929.25 s | 0 m | 0 ft | 8.676 m/s |

The measured drogue event in table 7-VII is 195:12:06.9, or EI +541.2 s. The upper switch triggers cover release after 0.4 s and drogues after another 1.6 s, following [NASA’s Coming Home](https://www.nasa.gov/wp-content/uploads/2015/04/695726main_cominghome-ebook.pdf#page=130) and [the parachute development history](https://www.nasa.gov/history/throwback-to-apollo-parachute-testing/). The [contractor news reference, pp. 94–98](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf) gives a rounded two-second interval after jettison. Its lower switch is labelled 10,000 ft. The simulation fits **11,057 pressure feet** to the total descent duration, within the 9,700–11,900 ft range from the [Apollo 8 reconstruction, table 3.4-2](https://www.ibiblio.org/apollo/Documents/19740072902.pdf#page=27). There is no claim that Columbia’s particular switch was calibrated to this value. Pressure readings just after a threshold can be a few feet low because the solver samples in discrete steps.

The two drogues grow from 65 to 114 ft² of drag area each. Each of three mains grows from 280 through 1,080 to 4,240 ft², with a 0.926 cluster factor. The timers begin after the estimated line-stretch delays and disreef at 10 s for the drogues and 6 and 10 s for the mains. The [Northrop load study, figures 3 and 13](https://ntrs.nasa.gov/api/citations/19740011560/downloads/19740011560.pdf#page=30) provides the area scales. Short fill ramps and the 83 ms stagger between neighbouring mains are estimates. The free-fall solver applies aggregate drag and fades lift as the chutes take over. It does not solve line-by-line fabric loads, canopy tears, or the drop test failure envelope.

Table A-I places the bare command module at 12,107.4 lb just after separation, then 12,095.5 lb at EI. At drogue, pilot/main deployment and water contact, the model gives 11,603.84, 11,318.83 and 10,872.84 lb against 11,603.7, 11,318.9 and 10,873.0 lb. Cover and equipment losses are inferred from this ledger after accounting for material lost across the aft shield. The pre-entry allocation, integrated roll duty and estimated damper duty account for 40.74 lb of control propellant. The residual dump after inflation accounts for 205.16 lb. These are fits to [§8.11.2](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=155).

**Terminal-speed check.** Three full mains plus body drag give about 1,105 m² effective area. With 4,932 kg, 1.1613 kg/m³ near the water and standard gravity, $\sqrt{2mg/(\rho C_D A)}=8.684$ m/s. The integrated airspeed of 8.676 m/s differs by 0.10%. Local vertical velocity is −8.676 m/s. Ground drift is 9.259 m/s toward 240.0°, almost the full wind speed. These are separate components. Recovery begins with the sink and drift, then handles local waves and impact loads in the water solver.

**Position check.** The model lands near 13.301° N, 169.150° W. This is fitted to the onboard result and §7.5. Table 7-VII also gives a ship estimate of 13.25° and a target of 13.32°. A 0.05° latitude difference is roughly 5.5 km. The audit independently computes the WGS 84 inverse geodesic from EI to splash as 1,496.54 nmi, consistent with the rounded 1,497 nmi in D-7564. The curved ground track measures 1,510.26 nmi. The geodesic uses fitted endpoints. Its agreement checks the geometry.

## 5. Numerical resolution and gameplay

The following rows deliberately change the physical integration step while keeping the entry state fixed. This is a sensitivity study, separate from display rate.

| Physics rate | Drogue time | Contact | Direct range | Peak load | Incident load | Recession | Work residual |
|---|---:|---:|---:|---:|---:|---:|---:|
| 30 Hz | 541.20 s | 929.233 s | 1,496.537 nmi | 6.56212 g | 156.237 MJ/m² | 2.16246 mm | −58.34 J/kg |
| 60 Hz | 541.20 s | 929.250 s | 1,496.536 nmi | 6.56212 g | 156.239 MJ/m² | 2.16254 mm | −27.41 J/kg |
| 120 Hz | 541.19 s | 929.333 s | 1,496.536 nmi | 6.56213 g | 156.238 MJ/m² | 2.16261 mm | −13.24 J/kg |

Moving from 60 to 120 Hz shifts the range by about 0.64 m. Contact comes 0.083 s later at 120 Hz. At 30 Hz, contact is 0.017 s early relative to 60 Hz. The thermal solver always subdivides steps beyond 1/60 s. The moving wall, controller and event latches are still step-sensitive. Agreement of a fitted 60 Hz result to fractions of a second should be interpreted in that light.

In normal play [the mission clock](../../src/flight/mission.ts) uses 60 Hz and briefly 120 Hz for deployment. [Adaptive pacing](../../src/flight/entryPace.ts) changes how many physical steps are shown per frame. The following are display seconds at a 60 Hz input cadence. The audit approves both separation actions immediately and arms the assisted/manual gates below 9,400 m and 4,100 m.

| Clock | Separation and turn | Entry | Drogues | Mains | Total to water |
|---|---:|---:|---:|---:|---:|
| Easy tracking | 22.83 | 33.08 | 12.38 | 28.38 | 96.68 |
| Medium tracking | 25.70 | 41.20 | 17.28 | 30.00 | 114.18 |
| Easy accelerated | 10.43 | 18.18 | 7.62 | 17.70 | 53.93 |
| Hard, selected 1× | 833.00 | 541.20 | 49.90 | 338.20 | 1,762.30 |

Easy tracking leaves the first eight seconds at natural speed. The first 0.6 s of cover, drogue and pilot deployment each take about 1.11 display seconds, giving a visible gap before the next event. Selecting 1× retains real time. The same neutral trajectory at 24, 60 and 120 display updates per second reaches 703,115.02 s GET with the same recorded peak load and heat integral. This tests timing invariance. It does not benchmark rendering throughput on a real phone or computer.

The gameplay failures at 12 g, 30 mm recession, 12 m/s impact airspeed, missed deployment gates or an escaped corridor are scenario boundaries. They are not certified structural or crew-injury thresholds. The physical test scope stops at the first water contact.

## Browser checks through contact

`node scripts/check-air-return.mjs <baseURL>` exercises a locally served offline bundle in Chrome with WebGPU. The 16 December 2026 staged run on bundle `84ce47904072836` observed 5,836 desktop frames and 5,776 frames in a touch-enabled phone viewport. Both completed. The check pauses during blackout around EI +55 s with the outer heat-shield node above 900 K. It disables the network, verifies a service-worker reload, resumes from saved temperatures, recession and energy, and checks that the signal is still lost. The remainder runs offline. The desktop check also attempts an early deployment on Hard and restores the checkpoint after the failure.

Both runs captured cover release at +539.67 s, drogues at +543.61 s, pilots at +591.51 s, reefed mains at +594.32 s, open mains between +604.42 s and +604.50 s and water contact at +929.32 s. Those numbers are screenshot sample times. The trigger times are reported above. The largest observed change across a phase boundary in the body axis or camera direction was 1.80° in both runs. Screenshots are written to `artifacts/checks/air-{desktop,mobile}-*.png`. A projected capsule centre inside the viewport does not ensure that every suspended load is continuously visible. The drogue canopies can overlap in projection and the cover can leave the frame before its small chute fills. The phone check runs on the desktop GPU and cannot establish handset performance.

`node scripts/check-shield.mjs <baseURL>` checks both desktop and touch layouts offline. It uses the mission clock to visit the hot pass and cooling flight, opens Learn, checks the thermal buffer and reads GPU picks on the luminous gas and underlying surface. It verifies the technical readings for both the heat shield and Avcoat, switches to the cabin and picks the flight instruments through the separate view. These tests exercise the packaged shaders. They cannot validate spectral colour against flight photography.
