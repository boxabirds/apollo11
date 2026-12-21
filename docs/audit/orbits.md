# Apollo 11 orbital flight, docking and sky audit

**16 December 2026 · From parking orbit to the return crossing**

The assisted flight reaches both rendezvous and displays the observed order of events. Both Earth–Moon crossings now integrate three-dimensional trajectories with the moving Moon and Sun. Local orbits and major powered turns still use fitted planes. Important differences remain in the shapes of the orbits, the targeting of selected flight states, and the simplified control of attitude. The player can reproduce the evening over the Pacific, sunrise during translunar injection and Earthrise after lunar capture.

## Reproduce the checks

Run these from the project root. The numerical checks use the same Easy chapter states, terrain and flight integrators as play. The browser checks need a local server and a WebGPU-capable Chrome. Replace the example port with the port of that server.

~~~sh
node --import tsx scripts/audit-orbits.mjs
node --import tsx scripts/audit-lunar-orbits.mjs
node --import tsx scripts/audit-transfer.mjs
node --import tsx --test tests/transfer.test.ts tests/orbit-audit.test.ts tests/journey.test.ts tests/rendezvous.test.ts tests/spacecraft.test.ts tests/attitude-jets.test.ts tests/docking-sight.test.ts tests/rate-notice.test.ts
node scripts/check-orbit-sky.mjs http://127.0.0.1:5185/
node scripts/check-orbit-sky.mjs http://127.0.0.1:5185/ portrait
~~~

[The numerical audit](../../scripts/audit-orbits.mjs) reports mission seconds since liftoff, inertial speed in m/s, altitude above the model radius in km, angles in degrees, apsides in nautical miles and periods in minutes. It samples the lighting, orbital corrections, docking contact, latch time and transfer playback. Times below use ground elapsed time (GET). One nautical mile is 1,852 m and one foot is 0.3048 m.

**Input** denotes a time, observation or dimension supplied to the model. **Fit** denotes a solver target or calibration result. **Check** denotes a computed comparison with a separate observation or an independent method. Agreement with the target of a fit does not establish the accuracy of other states.

[Mission report table 7-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=116) uses an oblate Earth and refers lunar heights to Landing Site 2. [The flight model](../../src/flight/dynamics.ts) normally uses spherical radii of 6,371.0 km and 1,737.4 km. The approach renderer and instruments shift the altitude datum toward the landing site below 85 km. The audit gives both the mean-radius height and the displayed height. [The lunar orbit audit](lunar-orbits.md) reports the different altitude conventions in the postflight records. Both transfer legs use the WGS 84 ellipsoid for Earth height. The [entry audit](entry.md) covers the switch to rotating geodetic coordinates on return. Some apparent height errors therefore include a reference-surface difference.

## 1. Gravity, coast and parking orbit

The model uses $398600.4418$ and $4902.800118$ km³/s² for the gravitational parameters of Earth and the Moon. [JPL’s astrodynamic constants](https://ssd.jpl.nasa.gov/astro_par.html) give $398600.435507$ and $4902.800118$. The fractional difference for Earth is $1.58\times10^{-8}$. Model shape and missing perturbations matter much more.

For radial speed $u$, transverse speed $v$ and centre distance $r$, the specific energy and angular momentum in a two-body coast are

$$\epsilon=\frac{u^2+v^2}{2}-\frac{\mu}{r},\qquad j=rv.$$

For a bound orbit $a=-\mu/(2\epsilon)$ and $T=2\pi\sqrt{a^3/\mu}$. [The coast regression](../../tests/orbit-audit.test.ts) computes this period separately, advances 1,000 steps of $T/100$ on each of the two initial orbits and checks both invariants to $10^{-10}$ relative and the revolution count to $10^{-9}$. This tests the central-gravity calculation used in parking orbit and rendezvous. From lunar capture to powered descent ignition the simulation also integrates four rotating gravity terms of the Apollo R2 field. The [independent Cartesian comparison](lunar-orbits.md#3-force-calculation-and-independent-propagation) checks those terms against tracking solutions and a separate GRAIL field through degree 60.

The reference observations come from [AS-506 flight evaluation, section 4](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf) and [NASA SP-4029, Apollo 11 summary](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm). Insertion is evaluated ten seconds after S-IVB first cutoff.

| Quantity | Flight record | Assisted model | Interpretation |
|---|---:|---:|---|
| Insertion time | 709.33 s | 709.33 s | Input for sampling |
| Altitude | 191.1 km | 191.206 km | Ascent calibration |
| Space-fixed speed | 7,793.1 m/s | 7,793.36 m/s | Ascent calibration |
| Flight-path angle | +0.012° | +0.0133° | Ascent calibration |
| Period | 88.18 min | 88.1610 min | Check, 1.14 s shorter |
| Apogee × perigee | 100.4 × 98.9 nmi | 103.81 × 102.05 nmi | Different reference surfaces and force models |

### What actually moves below the camera

At latitude $\phi$ and inertial heading $A$ clockwise from north, the instantaneous ground-speed estimate over a sphere is

$$v_g=R\sqrt{(v\cos A/r)^2+(v\sin A/r-\Omega\cos\phi)^2}.$$

The audit compares this projection with the central-angle change between two [ground fixes](../../src/flight/geography.ts) 1/60 s apart. Across eight times from insertion to restart, the largest difference was 0.178%. The projection assumes a fixed plane. The display slowly adjusts the plane between calibrated observations.

[The browser check](../../scripts/check-orbit-sky.mjs) reads the actual WebGPU basis or longitude and latitude on 120 successive moving frames per planet. At 1× the mean sub-spacecraft speeds were as follows.

| Browser viewport | Parking orbit | First lunar orbit |
|---|---:|---:|
| Desktop, 1280 × 800 | 7,175.04 m/s | 1,573.78 m/s |
| Phone-sized portrait, 390 × 844 | 7,174.89 m/s | 1,573.86 m/s |

These are surface speeds, so they differ from the inertial vehicle speed on the HUD. At 16× the Earth view advances about 115 km per real second. Camera tracking, perspective and the proximity of the horizon further affect apparent motion. These observations in headless Chrome measure motion per simulated second. They provide neither a physical phone benchmark nor a guarantee of 60 frames/s at full screen.

## 2. Clouds, relief and daylight

On the outward coast [one map made from six Apollo 11 photographs](blue-marble.md#one-receding-earth-on-21-december) turns with Earth. Near Earth the July [Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography/) map supplies the modern Earth surface. [The globe shader](../../src/gpu/globe.wgsl) draws cloud in two spherical layers 1.70–3.10 km and 9.45–11.55 km above the surface. At the S-IVB restart the vehicle is 189.03 km up. Even a cloud at the top of the high bank directly below would be 177.48 km away. The two banks use illustrative zonal winds, 5 m/s west and 22 m/s east at the equator, consistent in scale with the [trade winds](https://oceanservice.noaa.gov/facts/tradewinds.html) and [upper-level flow](https://www.noaa.gov/jetstream/global/jet-stream). These global layers represent the view from space. Local weather at the two ends of the journey uses site observations.

The shader traces the shadows in the same moving field using mission time. A WebGPU compute pass invokes the production shell-intersection and advection functions at six incidence angles per layer. Reconstructing each radius by the cosine law recovered both centres to 1 cm, all four boundaries to 5 cm, path lengths to 6 cm and programmed drift to 0.0001 m/s. These are numerical checks of geometry and motion. The [orbital clouds](lighting.md#6-orbital-clouds) combine a 5 km global cloud map with repeating 250 m satellite patches, relief within the lower layer and an approximate scattering model. The distribution is illustrative.

For the Moon, global [LRO WAC colour and LOLA topography](https://svs.gsfc.nasa.gov/4720/) and [SLDEM2015](https://pgda.gsfc.nasa.gov/products/54) inform the [orbital relief](../../src/gpu/lunar.wgsl). The local terrain has finer procedural detail. The mapped landing-area relief sits 1,927.5 m below the mean sphere. Both that terrain offset and the separate 2,508.88 m shift to the descent altitude reference blend between 20 and 85 km. These are different origins for the modern map and the 1969 guidance reconstruction. The [camera and origin handoff](../../src/world/world.ts) moves onto the tangent patch from 3,740 m to 2,320 m, with an additional horizontal-distance condition. This removes a coordinate jump on descent and ascent. Individual small boulders and craters remain estimates.

### Launch winds

The [AS-506 launch report, appendix A](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=255) combines three soundings in table A-3. An FPS-16 tracked a Jimsphere balloon from the ground to 16.25 km. A rawinsonde provided 16.5 to 24.75 km and a Loki Dart sounding supplied 25 to 56 km. The releases were 15, 13 and 100 minutes after liftoff respectively. These are local observations around the time of launch. No observation here followed the vehicle through the atmosphere.

The [launch wind profile](../../src/flight/launchWind.ts) interpolates 76 stations. Figures A-3 and A-4 supply approximate pitch and yaw components, with extrema constrained by tables A-4 and A-5. Positive pitch $u$ means forward and positive yaw $v$ means wind from the left. For the $72.058^\circ$ launch azimuth $A$ measured clockwise from true north, the horizontal wind in the rotating Earth frame is

$$ E = u\sin A + v\cos A, \qquad N = u\cos A - v\sin A. $$

The ground station reported 1 m/s from the south. A separate anemometer 18.3 m up a light pole at Pad 39A gave 3.3 m/s from 175°. The model uses the station at the surface to preserve the report’s 0.3 m/s initial tailwind. The last wind at 56 km tapers to zero at 80 km, with atmospheric rotation treated separately. There are no gusts, vertical wind or distant soundings along the ground track.

[Regression tests](../../tests/launch-wind.test.ts) scan the 8–16 km band at 10 m increments. The values below verify interpolation through measured constraints. The last two rows use the absolute difference across the preceding 1,000 m, divided by 1,000 m.

| Quantity | AS-506 | Reconstructed | Altitude |
| --- | ---: | ---: | ---: |
| Wind speed and direction of origin | 9.6 m/s from 297° | 9.6 m/s from 297° | 11.40 km |
| Peak tailwind | 7.6 m/s | 7.6 m/s | 11.18 km |
| Peak wind from left | 7.1 m/s | 7.1 m/s | 12.05 km |
| Strongest pitch shear | 0.0077/s | 0.0077/s | 14.78 km |
| Strongest yaw shear | 0.0056/s | 0.0056/s | 10.30 km |

The [local cloud fields](../../src/flight/localWeather.ts) take winds at five heights per bank. Table A-1 gives the lower launch bases of 2,400 and 15,000 ft. The cirrostratus base of 8.84 km is an estimate. Individual puffs, depths and droplet sizes are procedural. Over the Pacific, the [Flight Journal’s recovery account](https://www.apollojournals.org/afj/ap11fj/recovery-weather.html) reports six tenths cover above 1,500 ft. In the absence of a recovery sounding the marine layer follows the surface wind. The local volumes and their optical extinction are separate from the global approximation.

### Sunrise, sunset and Earthrise

[The sky model](../../src/world/celestial.ts) uses [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html) observer quantities sampled every three hours in July 1969, including the sub-Earth and subsolar points, apparent range, lunar libration and pole orientation. Near Earth the Moon direction includes observer parallax. The [lighting audit](lighting.md) compares DE441 directions in the transfer frame against terrestrial subpoints in a separate Horizons table. Converting the table’s geodetic latitudes to geocentric directions matters for this check. The 5,845 samples at 120 s intervals through service-module separation give a maximum angular difference of 0.003076° and an RMS difference of 0.003046°. A separate observer calculation checks actual azimuth and elevation at the pad and the recovery site.

At altitude $h$ the geometric horizon dips by $\arccos(R/(R+h))$. [The illumination calculation](../../src/flight/solar.ts) uses the overlap area of the apparent body and a solar disk with radius $\arcsin(695700\,\mathrm{km}/d)$ in a small angular plane. Here $d$ is distance to the Sun in kilometres. Against numerical integration with 65,536 strips at 49 geometries, the visible fraction agreed within $1.5\times10^{-6}$. The model applies wavelength-dependent atmospheric extinction to the beam. Refraction, mountain occultation and solar limb darkening can still shift the observed transition. Camera gain and a lower bound on reflected light preserve visibility in shadow.

| GET | Observed in the model | Physical interpretation |
|---|---|---|
| 002:44:16.2 | Sun at −34.23°, horizon at −13.79° | Restart over the Pacific in Earth’s shadow, near 5.03° S, 172.55° E |
| 002:48:26.88 to 002:48:32.02 | Solar disk clears the limb. Half disk at 002:48:29.45 | About 5.1 flight seconds of geometric sunrise. Direct green light reaches half intensity at 002:48:34.98 |
| 002:48:50 | 248.70 km altitude, 6.22° N, 170.96° W | The Sun is at −13.60°, above the spacecraft horizon at −15.76°. The ocean immediately below is still dark |
| 075:49:50.4 | Sun at +16.04°, Earth hidden | The Moon blocks radio line of sight during the first capture burn |
| 076:15:33 | Earth’s centre clears the lunar limb | First simulated Earthrise, about 19 min 45 s after cutoff |
| 076:56:58 | Sun sets | Earth remains visible |
| 077:40:37 | Earth sets | Radio coverage ends in this approximation |
| 077:43:32 | Sun rises | Earth remains hidden |
| 101:36:14 | Sun at −26.44°, horizon at −19.49° | Descent orbit insertion occurs in shadow |
| 101:38:33.5 | Mean-radius crossing | The Sun’s centre passes the smooth lunar limb. The ridge remains in the way |
| 101:38:47.5 | Estimated half-light above terrain | The [sampled skyline](lighting.md#7-sunrise-from-eagle) delays the light by about 14 s on this track |

Earthrise and radio contact use Earth’s centre over a smooth limb. The upper edge appears earlier. Real stations have their own horizons and antenna constraints. [The tests](../../tests/orbit-audit.test.ts) also cross Earth sunrise at 1×, 16× and assisted rates, checking monotonically increasing light at the same flight time.

## 3. Translunar injection and the outward leg


[Mission report tables 7-II to 7-IV](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) distinguish cutoff, the injection state ten seconds later, ejection, clearance and midcourse correction. [The transfer audit](../../scripts/audit-transfer.mjs) records each state during one flight. It starts with the actual parking orbit and keeps the integrated trajectory through extraction and corrections.

| Quantity | Flight record | Assisted model | Interpretation |
|---|---:|---:|---|
| Second ignition speed | 7,791.30 m/s | 7,786.19 m/s | Check, 5.11 m/s low |
| Second ignition height | 105.8 nmi | 105.45 nmi above the ellipsoid | The [vent push](../../src/flight/venting.ts) from [AS-506 figure 7-3](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf#page=101) raises the parking orbit by about 10 km |
| Cutoff at 002:50:03.2 | 173.3 nmi, 35,567 ft/s, +6.91° | 173.49 nmi, 35,575.48 ft/s, +6.918° | During thrust decay |
| Injection at 002:50:13.2 | 180.6 nmi, 35,546 ft/s, +7.37° | 180.80 nmi, 35,546.46 ft/s, +7.372° | Fit, speed high by 0.14 m/s |
| Engine velocity increment | 3,182.42 m/s | 3,172.05 m/s | Effective mass and thrust model, 0.33% low |
| CSM separation | 4,110.9 nmi, 24,456.8 ft/s | 4,110.89 nmi, 24,457.20 ft/s | Check |
| Adapter ejection | 13,506.5 nmi, 16,060.8 ft/s | 13,506.72 nmi, 16,061.43 ft/s | Check |
| Clearance ignition | 16,620.8 nmi, 14,680 ft/s | 16,620.97 nmi, 14,680.27 ft/s | Check |
| First midcourse correction | 109,475.3 nmi, 5,025 ft/s | 109,475.04 nmi, 5,024.71 ft/s | Part of departure fit |

[AS-506 §7.8](https://www.ibiblio.org/apollo/Documents/lvfea-AS506-Apollo11.pdf) gives a shutdown command at 10,203.07 seconds and a remaining impulse of 239,061 N·s. The [J-2 model](../../src/flight/saturn.ts) represents the decay as a linear ramp ending at 10,203.624 s with that integral. The actual decay profile can differ. Speed rises until near the end of the ramp and then falls as gravity slows the climb. Sampling at the report’s injection time gives 10,834.56 m/s against 10,834.3 in the AS-506 postflight solution. The effective exhaust speed of 4,211.18 m/s and departure orientation are fitted. The handoff carries through the player’s downrange angle error, height, radial speed and tangential speed.

### Moving origins, solar perturbations and steering

[The imported ephemerides](../../scripts/moon-motion.mjs) use the geometric vector service of [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/manual.html), DE441, relative to Earth’s mass centre. The import rotates both state vectors by the same fixed J2000 ecliptic to launch mean equator matrix with IAU 1976 precession. The [Greenwich angle](../../src/flight/transferFrame.ts) at launch uses [USNO sidereal time](https://aa.usno.navy.mil/faq/GAST) with UT1 approximated by UTC, then advances at $7.292115\times10^{-5}$ rad/s. Cubic Hermite segments between three-hour samples preserve position and velocity at every knot. A second set of observer quantities supplies the libration and orientation of the Moon. At the end of the J-2 tail the geometric Earth–Moon range is 403,686 km and the observer model gives 403,700 km. At lunar arrival they give 394,474 and 394,505 km. Geometric vectors and interpolated observer quantities have different light-time conventions.

In [the transfer solver](../../src/flight/transfer.ts), let $\mathbf r$ be the spacecraft position measured from Earth, $r=|\mathbf r|$, and let $\mathbf b$ denote the position of each external body. With $a$ the equatorial radius, $k=5z^2/r^2$, and $\hat{\mathbf z}$ along Earth’s pole, the equations are

$$\mathbf a_{J_2}=-\frac{3\mu_E J_2a^2}{2r^5}\left[(1-k)\mathbf r+2z\hat{\mathbf z}\right],$$

$$\ddot{\mathbf r}=-\mu_E\frac{\mathbf r}{r^3}+\mathbf a_{J_2}+\sum_{b\in\{\mathrm{Moon,Sun}\}}\mu_b\left(\frac{\mathbf b-\mathbf r}{|\mathbf b-\mathbf r|^3}-\frac{\mathbf b}{|\mathbf b|^3}\right)+\mathbf a_\mathrm{engine}.$$

The subtraction accounts for the motion of the origin. The solver uses $J_2=0.00108262668$, $a=6,378,137$ m and $\mu_\mathrm{Sun}=1.32712440018\times10^{20}$ m³/s². It omits other planets, higher harmonics, solar radiation pressure and non-gravitational accelerations such as venting. Fourth-order Runge–Kutta steps are limited to 240 s and to $0.008\sqrt{d^3/\mu}$ for distance $d$ from either Earth or Moon. Every step ends at a commanded ignition or cutoff if one is crossed. Reducing the maximum step to 6 s between the end of the outbound correction and lunar orbit insertion changes arrival position by 3.0 mm and velocity by 0.0032 mm/s. The [transfer tests](../../tests/transfer.test.ts) separately compare acceleration on all three axes with the numerical gradient of a scalar potential. Numerical convergence measures the integration error within this model.

The [steering model](../../src/flight/guidance.ts) uses an effective 0.7 ft/s separation impulse when the docked stack is ejected. Table 7-III assigns 0.7 ft/s to the earlier CSM separation. AS-506 §12.5 confirms spring ejection. The model lumps the net transfer effect into the later event. It does not measure spring velocity or integrate the stack’s recoil through every docking pulse. The next service-engine firing lasts 2.9 s and delivers 19.7 ft/s. Both directions are fitted in inertial coordinates. The first flown midcourse correction, often called MCC-2 because the first opportunity was omitted, is solved in three components from the reached state to a target over the Moon at GET 075:49:50.4. The nominal correction is 20.90 ft/s over 3.10 s. Resolving the 60 Hz integration step at the extra report sampling times changes that result to 20.896 ft/s. Table 7-III gives 20.9 ft/s. The two short burns use constant acceleration during the firing and an effective specific impulse of 292.35 s fitted to the short-burn mass ratio. Their direction and duration affect the propagated path.

### Withholding the next burn

Each line starts with a saved state after the specified event. The audit omits every later manoeuvre and finds where radial velocity relative to the Moon changes sign. In [table 7-III](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=118) the predicted minimum height changes by hundreds of miles after each small correction. This is a sensitive check on the aim of the reconstructed trajectory.

| Last manoeuvre | Reference minimum, nmi | Model minimum, nmi | Time error, s | Speed error, ft/s |
|---|---:|---:|---:|---:|
| Injection | 896.3 | 881.07 | +77.1 | +18.85 |
| Separation | 827.2 | 839.79 | +7.8 | −16.05 |
| Clearance | 180.8 | 173.16 | −26.7 | +22.83 |
| Midcourse correction | 61.5 | 60.52 | −5.8 | +4.57 |

Continuing the last case **without lunar capture** returns the spacecraft to 400,000 ft at GET 145:04:34, about 54 s earlier than the free-return estimate in table 7-IV. Speed is 36,147.05 ft/s against 36,147. The entry angle is −9.84° against −10.25°, about 0.41° shallower. The crossing is at 17.88° S, 168.98° E against 18.46° S, 168.10° E. This is a diagnostic branch. The normal mission fires the engine at the Moon.

At lunar capture the vehicle is at 1.570° S, 169.580° W. The Moon-relative direction projects to −62.793° using Earth’s celestial pole and −84.422° using lunar north. The first compares with −62.80° in the space-fixed heading column. The second is useful for the track on the lunar map. The short-burn offsets and major-burn fits are documented separately from the [return mass and navigation checks](entry.md).

## 4. Lunar capture, descent orbit and ascent

The historical comparisons use [SP-4029’s lunar orbit events](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11g_Lunar_Orbit_Phase.htm), its [mission narrative](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) and [report table 7-V](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=119). Orbit pairs give high then low altitude in nautical miles. The first uses the R2 reference sphere, the next three use the targeted site radius and ascent uses the mean sphere. [All three conventions and their limitations](lunar-orbits.md) are given together with the same-state comparisons.

| Quantity | Flight record | Assisted model | Interpretation |
|---|---:|---:|---|
| Capture ignition altitude | 86.7 nmi | 86.701 nmi | Fitted encounter |
| Capture ignition speed | 2,514.60 m/s | 2,514.81 m/s | Fit, 0.21 m/s high |
| First burn | 357.53 s | 357.53 s | Finite burn, fit |
| Cutoff speed and angle | 5,479 ft/s, −0.20° | 5,479 ft/s, −0.20° | Direct targets |
| First orbit | 169.7 × 60.0 | 169.79 × 59.98 | Derived from target state over the R2 sphere |
| Circularisation | 16.88 s | 16.88 s | Fit to duration and later ground track |
| Second orbit | 66.1 × 54.5 | 65.84 × 54.64 | High point 0.26 nmi low |
| Descent orbit firing | 30.0 s, 23.29 m/s | 30.0 s, 23.29 m/s | Duration and two-level thrust programme from the report. Fitted trajectory |
| Descent orbit at engine cutoff | See timing below | 58.14 × 8.63 | Evolving instantaneous ellipse |
| Descent orbit at powered descent ignition | 58.5 × 7.8 | 58.71 × 7.83 | High point 0.21 nmi high |
| Powered descent initiation | 5,564.9 ft/s | 5,563.04 ft/s | Integrated result, 0.033% low |
| Ascent firing | 434.88 s | 434.88 s | Fit |
| Ascent cutoff speed | 5,537.9 ft/s | 5,534.78 ft/s | 3.12 ft/s low |
| Ascent insertion orbit | 48.0 × 9.4 | 47.87 × 9.41 | Derived from target state |

SP-4029’s narrative assigns 58.5 × 7.8 nmi to the result of descent orbit insertion. Its event table prints that pair at powered descent ignition 3,381 s later. Both comparisons are shown above. The [reported 49,376 ft at powered descent ignition](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=63) and the event table’s 6.4 nmi can agree to within 2 m if they refer to different spheres. The [evidence and interpretation](lunar-orbits.md#1-which-orbit-and-which-height) distinguish planned, reconstructed and actual map references.

[Guidance](../../src/flight/guidance.ts) varies the first capture steering to reach a fitted cutoff state. The next two burns share a shooting solution for pitch, with their times and mass losses fixed. That solution targets accumulated longitude and the centre radius at powered descent. In an end-to-end comparison with ten separate pre-undocking Doppler solutions, high and low RMS differences are 0.423 and 0.257 nmi. The [landing audit](landing.md) separates fuel use, integrated velocity change and terminal guidance error.

## 5. Rendezvous, docking and attitude control

[The rendezvous model](../../src/flight/rendezvous.ts) propagates Columbia independently and targets the first two Eagle burns so position and velocity agree at station keeping. Their nominal agreement reflects fitting. After insertion, the first three simulated translation burns gave 51.49, 19.89 and 25.30 ft/s in 46.93, 17.99 and 22.76 seconds. [Table 7-V](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=119) gives 47.0, 17.8 and 22.7 seconds. The last four braking pulses sum to 31.4 ft/s and about 28.07 seconds of firing. The report gives 31.4 ft/s and 28.4 seconds. The model divides that total into four estimated pulses.

Eagle’s [fixed ascent engine and sixteen reaction-control thrusters](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=110) serve different functions. The engine supplies the main thrust while pairs of jets change attitude. A couple of opposite forces separated by distance $d$ produces torque $Fd$ without a net translation. After a pulse the cabin can keep turning with the jets off. Braking the rotation requires an opposing angular impulse.

[The attitude reconstruction](../../src/world/rcs.ts) evaluates body angular velocity from adjacent attitude matrices, forms angular momentum with the diagonal moments in [report table A-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=335) and assigns the change in momentum to opposed quads. A slug ft² is 1.355818 kg m². The steering estimate omits products of inertia, slosh and detailed valve logic. The flight integrator uses the commanded attitude. Individual rendered jet flashes are a reconstruction of that motion. Fuel accounting uses translation impulses and aggregate allowances for attitude and consumables. It does not sum every rendered pulse into a separate tank model. A short optical decay keeps small firings visible under time compression. The released stage can tumble in free flight without firing.

[The probe and docking rings](../../models/docking.mjs) share their dimensions with [the approach controller](../../src/flight/docking.ts). [Collins flew Columbia in](https://apollojournals.org/afj/ap11fj/19day6-rendezvs-dock.html) while Armstrong held attitude, so the service module jets move the ships and pay for it: 14.23 lb on the guided path, inside the mission total of 560 lb. Eagle drifts within the half-degree deadband that the crew named in the [debrief, §12.36](https://apollojournals.org/alsj/a11/a11tcdb.html). Its drift periods are estimates. The guided lunar approach reaches contact at GET 128:03:00.00, the reported time. Net contact speed is near 0.031 m/s. The probe retracts through 0.254 m over 6.5 s, within the [reported 6 to 8 seconds](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=131). Collins judged that he fired the retract bottle about 3 s after contact and that the latches closed 6 to 8 s later. The game uses 3 s and 6.85 s, for a completed joint at GET 128:03:09.85.

Before that, Eagle rolls, pitches its roof toward Columbia and trims at the times in the Flight Journal (127:51 to 127:55:27), with gimbal lock noted at 127:53:21. The order and times are recorded. The 150° roll and 30° trim are fitted to the game’s attitudes, since the crew reported about 60° plus “a little farther”.

The [crew account](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=47) and [postflight analysis](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=61) describe continuing thrust after capture, a temporary yaw of about 15° and corrective action by both crews. The game prescribes the excursion and recovery around the probe, starting when the probe retracts. It does not integrate the joint elasticity or twelve individual latch loads.

- [Jet tests](../../tests/attitude-jets.test.ts) check nozzle locations against the generated mesh rims, opposite torque at the start and end of turns, zero net thrust in a pure couple, all nine translation directions, the correct closing and braking sense of both docking vehicles, and service-module steering at 388×.
- [Visibility tests](../../tests/docking-sight.test.ts) check rays from the two exterior cameras to both collars against the actual ascent-stage and command-module meshes. They exercise three aspect ratios, a previous camera offset, a one-minute crew hold, strafe and the pullback. The cockpit view looks through Columbia’s left rendezvous window. [The Operations Handbook, 2.12.4.1.3](https://www.ibiblio.org/apollo/ApolloProjectOnline/Documents/SMA2A-03-BLOCK%20II%20Volume%201%2019691015/aoh-v1-2-12-crew.pdf) gives the sight a 10-degree circle with 1-degree marks, parallel to the long axis. [Docking tests](../../tests/columbia-docking.test.ts) check that this line meets Eagle’s target.
- [The return audit](entry.md) continues through the 151.4 s trans-Earth injection burn, the inbound course correction and atmospheric entry. The return uses the same three-axis Horizons state vectors as the outbound crossing.

## 6. Time, graphics and verification limits

The [transfer](../../src/flight/journey.ts) samples all three coordinates of the simulated trajectory in the rotating Earth–Moon frame. Each sample is divided by the Earth–Moon distance at its epoch. The [camera](../../src/world/navigation.ts) restores the current scale in metres and projects both bodies, the ship and the [flight line](../../src/ui/chart.ts) from the same observer. Their relative sizes change continuously during camera travel. Marker rings, labels, line widths and the spacecraft symbol use screen units so they remain legible at a distance. The marker position follows the integrated spacecraft. The lunar path is an osculating ellipse with a separate prediction at the next event.

For an ordinary early approval with Auto speed the transfer clock includes 8.5 seconds for the move into the cabin and the departure view. Outbound it also allows 5.6 seconds looking back and 2.4 seconds at the estimated [African photograph](blue-marble.md) epoch. The pullback, overview and approach take 3.30, 5.85 and 4.25 seconds. Outbound the following [Earthset](earthrise.md) takes another 7.55 seconds. From the start of automatic travel totals are **37.45 s outbound** and **21.90 s homeward**. Fast uses a shorter 5.85 second move before any outbound Earthset. These are presentation times. The spacecraft still reaches the events at their flight times.

The [journey tests](../../tests/journey.test.ts) check the automatic clock at 15, 24, 30, 50, 60, 90, 120 and 144 Hz. The 60 Hz camera sweeps cover automatic and Fast transfer in landscape and portrait, checking the ship, sky directions, horizon and camera rotation in inertial axes. The lunar overview turns use a separate clock limit at each end. Checks cover clearance along the entire ray from the moving observer to the vehicle. [Time cue tests](../../tests/rate-notice.test.ts) cover direction changes, steady assistance, holds and the return to 1×.

Historical imagery, calibrated observations, a physically motivated approximation and the timings of the guided game have different evidentiary value. The flight does not reproduce a full six-degree-of-freedom state throughout flight, an original guidance computer, or the meteorology and individual actuator history of July 1969.
