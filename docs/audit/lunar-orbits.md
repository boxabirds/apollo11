# Why Apollo 11’s lunar orbit changes between burns

**16 December 2026 · From the first capture burn to ignition over the Sea of Tranquility**

The earlier simulation kept one ellipse fixed for more than ten revolutions. Apollo’s tracking data show a different story. The two ends of the orbit drew closer together while the engine was off. Two other effects matter when comparing the flight with the game. The reference height changes between records, and the time assigned to an orbit matters.

The revised model uses the four terms of the Apollo-era R2 gravitational field, projected into a fixed flight plane. It propagates the vehicle from its actual arrival and targets the location and height at which braking should begin. Neither high point is a guidance target.

| Event | Published pair in nmi | Former game above mean radius | Current game above mean radius | Current game above the planned site radius |
|---|---:|---:|---:|---:|
| Circularisation cutoff | 66.1 × 54.5 | 62.542 × 54.800 | 64.767 × 53.568 | **65.838 × 54.639** |
| Descent orbit cutoff | See timing below | 56.632 × 8.121 | 57.066 × 7.559 | **58.137 × 8.630** |
| Powered descent ignition | 58.5 × 7.8 | 56.632 × 8.121 | 57.637 × 6.762 | **58.707 × 7.832** |

Each pair is the high and low altitude of the instantaneous two-body ellipse obtained from the current radius and velocity. The Moon’s uneven field changes that ellipse as the spacecraft moves. These values need not equal the next two turning radii. One nautical mile is 1,852 m. Times use ground elapsed time (GET) from 13:32 UTC on 16 July 1969.

## 1. Which orbit and which height?

The [Apollo 11 Mission Report, table 7-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=116) defines lunar altitude relative to Landing Site 2, speed in the body-centred inertial frame and positive flight-path angle outward. [Table 7-IX](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=121) gives **65.7 × 53.7** as the desired circularisation orbit and **66.1 × 54.5** as achieved. The [crew debrief, §7.17](https://www.apollojournals.org/alsj/a11/a11tcdb.html) reports 66.1 × 54.4 on the crew display. [The operational account in §7.4.4](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=111) describes a 65.7 × 53.8 estimate. The goal was an ellipse expected to become more nearly circular by rendezvous. The report gives a prediction of 59.9 × 59.3 at 126 hours and a reconstruction of 62.4 × 56.6. Its parenthetical revolution number conflicts with the mission clock, so the comparisons below use the dated Doppler solutions. Even the real tracking solutions and models had limitations.

The [manoeuvre table, 7-V](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=119) and the [SP-4029 event table](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11g_Lunar_Orbit_Phase.htm) print **64.3 × 55.6** on the descent orbit insertion (DOI) row and **58.5 × 7.8** on the powered descent initiation (PDI) row. The [mission summary](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm) assigns the latter pair to the orbit produced by DOI. The game now reports both epochs. They are 3,381.1 s apart. Comparing 58.5 × 7.8 at cutoff gives errors of −0.363 × +0.830 nmi, compared with +0.207 × +0.032 nmi at PDI. At DOI ignition, before the firing, the game gives 63.312 × 56.974 nmi.

### The reference surfaces

| Radius | Use and evidence |
|---|---|
| 1,737.400 km | Model mean radius in global views, displays and ascent |
| 1,738.090 km | Reference sphere of [Goddard’s Apollo gravity solutions, pages 2–3](https://ntrs.nasa.gov/api/citations/19700028128/downloads/19700028128.pdf#page=6) |
| 1,735.4166 km | The targeted 937.05 nmi for Landing Site 2. [Table 5-IV](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=64) also gives 937.14 nmi for the best postflight reconstruction. That alternative would reduce both site-relative numbers by 0.09 nmi |
| 1,734.89112 km | Working descent reference inferred from the planned abort guidance entry. [Duke at 100:22:05 and Aldrin at 100:25:39](https://www.apollojournals.org/afj/ap11fj/17day5-undock-doi.html) give +56919. The [flight-plan PDI card, DEDA 231](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/a11final-fltpln.pdf#page=81) gives the unit as 100 feet |

At PDI, [table 5-III](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=63) gives a best estimate of 49,376 ft. [Table 7-II](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=117) lists 6.4 nmi. The following independent sums agree to 1.88 m, well below the 92.6 m half-unit rounding of the nautical-mile figure.

$$
r_1=(56{,}919\times100+49{,}376)\times0.3048=1{,}749{,}940.925\ {\rm m}
$$

$$
r_2=1{,}738{,}090+6.4\times1{,}852=1{,}749{,}942.8\ {\rm m}
$$

**This is a working interpretation.** The card is a planned value for a backup computer. It does not prove the datum of the later trajectory reconstruction. There is a second clue in table 7-II. Reading the DOI heights 56.4 and 57.8 nmi literally against one datum requires a 2,593 m climb in 30 s. The reported radial components at the two ends are about +2.85 and −1.69 m/s. An almost circular flight with only 23.3 m/s of engine velocity change cannot climb at an average 86 m/s. Applying the R2 radius at ignition and the targeted site radius at cutoff gives −80.6 m instead, a discrepancy of 98 m from the +17 m estimated from the endpoint radial speeds. Rounding each of the two heights to 0.1 nmi permits up to 185 m combined error.

For consistency the [flight code](../../src/flight/lunar.ts) maintains a centre radius through powered descent. The orbital display transitions from the mean-radius reference to the local reference between 85 and 20 km on the low coast. The surface instruments then use terrain and pad clearance. At rest the terrain mesh, EVA and existing ascent solver take over on the mean-radius reference. That **coordinate rebase** changes the stored radius by about 2.509 km plus contact settling. Local height above the survey grid remains continuous through the change of origin, apart from contact motion. This is a limit on using raw centre radii across touchdown as a single geodetic history.

## 2. Separating gravity, elapsed time and fitting

[The Mission Report, chapter 7](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=109) names the R2 potential. Murphy, Felsentreger, Wagner and Ryan’s [Goddard study X-552-70-289](https://ntrs.nasa.gov/citations/19700028128) supplies the coefficients and a second line of evidence. Their [tables 1–3](https://ntrs.nasa.gov/api/citations/19700028128/downloads/19700028128.pdf#page=17) give eleven **one-orbit Doppler solutions for the CSM** in arc 4. These are reconstructed states at perilune, with mean anomaly zero. They were derived separately from the game’s steering fit. The audit compares reconstructed orbits, with uncertainty from the original tracking and orbit determination.

| Revolution | GET in s | Semimajor axis in km | Eccentricity | Implied nmi above the targeted site |
|---|---:|---:|---:|---:|
| 3 | 293,677.904 | 1,846.590 | 0.005977 | 65.989 × 54.069 |
| 8 | 329,455.392 | 1,846.598 | 0.004763 | 64.782 × 55.285 |
| 12 | 357,901.512 | 1,846.808 | 0.004004 | 64.139 × 56.154 |
| 13 | 365,143.940 | 1,846.514 | 0.003789 | 63.766 × 56.210 |

The last solution follows undocking and the CSM separation manoeuvre. It is useful as a scale check on the broad trend. A comparison with the still-joined spacecraft ends at revolution 12. [Mission Report §§7.4.5 and 7.8](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=111) identify perturbations at separation and uncertainty in the orbit plane. The game omits the small translational recoil and the full cross-track dynamics in that interval.

**The former 3.558 nmi circularisation discrepancy** breaks down as follows. Merely changing the display reference adds 1.071 nmi. The remaining 2.487 nmi compares a single fixed orbit with one that changed. The reconstructed high point falls 2.223 nmi from revolution 3 to 13. Propagating the first fix backwards with R2 adds 0.157 nmi from revolution 3 back to circularisation. The last fix still sits 0.153 nmi above the former site-relative model, and the back-propagation overshoots 66.1 by 0.046 nmi. These differences close the accounting to rounding. They do not uniquely assign the errors to individual causes. The previous fit constrained the far end of the coast, holding the same ellipse across all of it.

**The former 1.868 nmi descent discrepancy** is particularly sensitive to the PDI fit. Holding the old speed of 5,555.76 ft/s and flight-path angle of +0.03° gives the first three rows below. The next two rows show why relabelling the altitude or copying in one reported speed is insufficient.

| Change in sequence at PDI | High × low in nmi |
|---|---:|
| Former radius and displayed heights | 56.632 × 8.121 |
| Change only the displayed reference to 937.05 nmi | 57.703 × 9.192 |
| Also compute the centre radius from the descent card and 49,376 ft | 53.367 × 7.837 |
| Put the table’s full 5,564.9 ft/s into that same state | 60.068 × 7.838 |
| Integrate the actual game coast to 5,563.04 ft/s at +0.0422° | 58.707 × 7.832 |

In the new flight the high and low points change +0.571 and −0.797 nmi from DOI cutoff to PDI. There is no velocity replacement at either boundary. A separate integration starting from the **rounded report** at cutoff, using 57.8 nmi above 937.05 nmi, 5,284.9 ft/s, −0.06° and the published location, gives the following sensitivity. The track tilt is estimated from a 1.5° near-equatorial plane.

| Field | PDI centre radius in km | Speed in ft/s | Flight-path angle | High × low in nmi |
|---|---:|---:|---:|---:|
| Central | 1,752.983 | 5,554.66 | +0.0109° | 57.821 × 9.484 |
| R2 | 1,751.510 | 5,558.90 | +0.0230° | 58.390 × 8.687 |
| GRAIL through degree 60 | 1,751.096 | 5,559.64 | +0.0299° | 58.212 × 8.461 |

Even degree 60 misses the inferred PDI centre radius by 1.155 km in that test. The rounded table, an estimated track direction, omitted burns, the reference surfaces and the gravity approximation all matter. The in-game flight targets the PDI centre radius from a different starting state. Its improved PDI altitude is a guidance constraint.

## 3. Force calculation and independent propagation

[The playable solver](../../src/flight/lunarGravity.ts) adds a perturbation to the central field from capture through the PDI coast. Write $x,y,z$ for lunar body-fixed direction cosines, $r$ for centre distance and $b=R/r$ with $R=1{,}738.09$ km. Using unnormalised [R2 coefficients](https://ntrs.nasa.gov/api/citations/19700028128/downloads/19700028128.pdf#page=17),

$$
(C_{20},C_{22},C_{30},C_{31})=10^{-4}(-2.07108,\ 0.20716,\ 0.21,\ 0.34).
$$

$$
F_2=\tfrac12 C_{20}(3z^2-1)+3C_{22}(x^2-y^2)
$$
$$
F_3=\tfrac12 C_{30}z(5z^2-3)+\tfrac32 C_{31}x(5z^2-1).
$$

For positive potential $U=\mu(1+b^2F_2+b^3F_3)/r$ the acceleration is $\nabla U$. The correction to the outward component is $-\mu b^2(3F_2+4b F_3)/r^2$. The acceleration along the track is $\mu b^2(\partial_\theta F_2+b\partial_\theta F_3)/r^2$, differentiating at a fixed time as the westbound angle $\theta$ increases. The solver adds both to the [polar equations](landing.md#2-what-moves-the-lander). In powered flight it evaluates the perturbation near the midpoint of each step.

The gravitational field rotates once per 27.32166 days. The projection uses the first arc-4 inclination of 178.4394° and node of 167.5323°, with epoch GET 293,677.904 s. A fixed 22.389592° reference meridian ties the inertial integration angle to the model’s original capture longitude. This keeps the force field independent of steering. The displayed geographic track also uses flight fixes, including latitude. It does not exactly describe the fixed plane used in the force projection.

The [independent audit](../../scripts/audit-lunar-orbits.mjs) propagates six Cartesian components in km and s, including normal acceleration. It starts from the first Doppler solution and compares with the other ten at **their own epochs**. It uses Goddard’s $\mu=4{,}902.778\ {\rm km^3/s^2}$ throughout the comparison to isolate gravitational structure. The game uses [JPL’s modern value](https://ssd.jpl.nasa.gov/astro_par.html) of 4,902.800118. The comparison includes an independent [spherical-harmonic implementation](../../scripts/lunar-grail.mjs) of the JPL GRAIL model truncated at degree and order 60. Its coefficients are fully normalised, with a 1,738.0 km reference radius. It uses the historical axis approximation, omitting DE421 libration, permanent tides, third bodies and impulses.

| Field | High RMS error, nmi | Low RMS error, nmi | Eccentricity RMS error | Pair propagated backwards to circularisation, nmi |
|---|---:|---:|---:|---:|
| Central | 1.402 | 1.429 | 0.001418 | 65.989 × 54.069 |
| R2 degree 2 only | 1.408 | 1.428 | 0.001421 | 65.884 × 54.583 |
| All four R2 terms | 0.227 | 0.249 | 0.000231 | 66.146 × 54.507 |
| JPL GL0660B to degree 60 | 0.088 | 0.129 | 0.000079 | 66.068 × 54.323 |

Degree two alone fails to reproduce the trend. The third-degree terms matter here. The **end-to-end flight** starts at lunar arrival, several hours before the first Doppler solution. On the ten epochs before undocking, revolutions 3 through 12, RMS high and low errors fall from **1.470 and 0.984** to **0.423 and 0.257 nmi** on a common reference. This separately checks flight targeting, mass changes and propagation together. Those ten epochs differ from the ten in the table.

The audit checks each acceleration against finite differences of its potential. It also checks the rotating energy integral

$$
J=\tfrac12|\mathbf v|^2-U-\omega(\mathbf r\times\mathbf v)_z .
$$

Across the ten comparison epochs the largest drift is below $3.2\times10^{-10}\ {\rm km^2/s^2}$. Halving the Cartesian Runge–Kutta step limit from 12 to 6 s changes the final position by less than 0.051 m. [The game’s polar coast tests](../../tests/lunar-gravity.test.ts) use the 77,060.32 s leg from circularisation to DOI. Compared with a 1 s solution, the 24 s playback step limit gives 1.33 mm position difference. The 60 s targeting predictor gives 5.3 cm. Integrating forward and back at 24 s leaves 0.061 mm residual. These figures measure numerical convergence. Reconstructing an orbit from 1969 data adds a separate uncertainty.

## 4. What guidance controls

- The first lunar capture burn takes 357.53 s nominally. The fitted start and end pitches and effective out-of-plane angle match 60.1 nmi over the R2 reference sphere, 5,479 ft/s and −0.20°. The resulting first orbit is 169.786 × 59.977 nmi above that sphere. Converting to the planned site gives 171.229 × 61.421. This difference is why the datum is stated explicitly. The [capture worksheet](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html) gives a lateral component equivalent to −7.77° by vector projection. The effective angle of −9.58° is a fit for the reduced flight plane.
- The [LOI-2 instructions at 078:58:58 and readback at 079:01:55](https://www.apollojournals.org/afj/ap11fj/13day4-tv-orbit.html) specify −140.8, 0, −74.3 ft/s. The repeated spoken value takes precedence here over a different first component in the journal’s explanatory note. With positive local vertical down these give a pitch of $180^\circ-\arctan(74.3/140.8)=152.18^\circ$ and zero yaw. The former solver used 17.16° effective yaw. The new solution gives **152.29° and zero yaw**, a useful check since the solver targets the later flight.
- [The guidance code](../../src/flight/guidance.ts) varies the in-plane angles for circularisation and DOI, shooting through both coasts to the PDI radius and accumulated longitude. Both burn times and mass losses are fixed. At DOI it solves again from the reached state. The [planned vector](https://www.apollojournals.org/afj/ap11fj/17day5-undock-doi.html) of −75.8, 0, +9.8 ft/s implies 187.37° in the same convention. The game uses 194.24° for a finite burn. The 6.87° difference is a material limitation of the reduced targeting scheme.
- The [descent and ascent audit](landing.md) covers the two throttle levels, consumption, braking programme, terminal control and gear contact. From PDI through surface operations and departure the model uses central lunar gravity. Full R2 or GRAIL propagation through the crewed landing, ascent and rendezvous is outside this revision.

### Ground speed and return leg

At 32 evenly spaced points on each leg, the audit advances one sixtieth of a flight second. It measures angular travel on the displayed sphere from the two sub-spacecraft vectors. The reference westward speed at the surface is $R_M(v/r+\omega)$ for inertial along-track speed $v$ and mean radius $R_M$. Latitude interpolation, fixed geographic corrections and sampling contribute to the residual.

| Leg | Mean prediction, m/s | Mean map measurement, m/s | Measured range, m/s | Maximum relative difference |
|---|---:|---:|---:|---:|
| First ellipse | 1,416.50 | 1,416.63 | 1,281.17–1,573.82 | 0.034% |
| After circularisation | 1,538.39 | 1,538.47 | 1,522.58–1,554.75 | 0.031% |
| Low coast | 1,602.08 | 1,601.80 | 1,522.31–1,687.64 | 0.044% |

The new nominal landing changes the inertial phase origin by −0.147758°. The surface and departure frames shift together. In the [mission-clock comparison](../../src/flight/seek.ts), at GET 487,422.3 s the stack is at 164.020° E, 0.160° S with lunar centre distance 1,838.302 km and speed 1,636.606 m/s. Relative to the former flight the service propulsion ledger is 0.00247 lb lower and the LM jet ledger 0.00618 lb lower. The burn ends at GET 487,573.7 s with 5,075.63 lb in the service engine ledger. The [inbound Cartesian trajectory](entry.md) is unchanged at 487,573.8, 541,812.4 and 701,352.7 s. The entry handoff at 702,185.7 s retains speed 11,032.004 m/s. These comparisons use the same route and terminal steering law.

### Restoration and cost

- [Save migration](../../src/flight/lunarSave.ts) recognises the older fixed-ellipse records. It reconstructs superseded guided legs to the saved clock from nominal guidance. Steering history from those older burns cannot be recovered. It retains the crew, flag, selected landing point and active final controls. It shifts relative altitude and horizontal velocity together if already flying the final approach. Later states shift both rendezvous angles together. Reapplying the migration leaves the state unchanged.
- In a twelve-epoch Easy comparison from arrival through landing, a fresh chapter and a clock replay agreed within 2 mm in position, $2.7\times10^{-6}$ m/s in velocity and 0.00016 lb in displayed propellant. Eighteen archived states exercised the former migration path. The largest difference from a fresh nominal start was 0.056 m downrange, associated with a 33 μs change in the cutoff clock. [Saved-flight tests](../../tests/lunar-save.test.ts) and the [R2 regression](../../tests/lunar-gravity.test.ts) cover guided burns, manual final, active EVA, orbital rendezvous, rate selection and clock replay.
- In a [trim sensitivity check](../../tests/lunar-gravity.test.ts), opposite full Easy trim inputs held throughout capture gave PDI radial speeds of −5.69 and +6.10 m/s. The controller adjusts the steering programme from each reached state. In a separate full run both cases led to an assisted landing. Usable residuals ranged from 404 to 448 lb. The most extreme sustained Medium and Hard trim cases exceeded the orbital corridor. Hard final approach still needs the pilot.
- A local Node timing sample of fifteen warm runs under light load gave median one-time guidance costs of 1.92 ms for circularisation, 0.42 ms for DOI and 1.17 ms for P63. Under concurrent load, one P63 solve reached 43 ms. The orbital chart caches its long-coast marker per state and destination time. No degree-60 calculations run in play. The timings do not establish a rendering frame rate.

## 5. Reproduce the comparisons

Run from the repository root with local dependencies installed. The independent calculation reads only the local tables.

~~~sh
node --import tsx scripts/audit-lunar-orbits.mjs
node --import tsx scripts/audit-orbits.mjs
node --import tsx scripts/audit-landing.mjs
node --import tsx --test tests/lunar-gravity.test.ts tests/lunar-save.test.ts tests/lunar.test.ts tests/landing-engineering.test.ts tests/seek.test.ts tests/transfer.test.ts
~~~

The [coefficient subset](../../scripts/data/gl0660b-degree60.csv) contains the 1,890 rows through degree and order 60 in the [JPL GRAIL Level-2 team’s GL0660B product](https://pds-geosciences.wustl.edu/grail/grail-l-lgrs-5-rdr-v1/grail_1001/shadr/jggrx_0660b_sha.lbl), NASA Planetary Data System, 2013. Columns are degree, order, cosine coefficient and sine coefficient. The data live under scripts so the game does not load or cache them. To regenerate and compare the extract with the NASA archive, run the following separately with internet access.

~~~python
from hashlib import sha256
from pathlib import Path
from urllib.request import Request, urlopen

base = "https://pds-geosciences.wustl.edu/grail/grail-l-lgrs-5-rdr-v1/grail_1001/shadr/"
query = Request(base + "jggrx_0660b_sha.tab", headers={"Range": "bytes=0-230823"})
with urlopen(query) as stream:
    data = stream.read(230824)
assert sha256(data).hexdigest() == "cbce2b2f6f3f399409226721c542137c6c612dd09237b879a0ac0d8b94fff506"
rows = data.decode("ascii").splitlines()[1:]
csv = "".join(",".join(v.strip() for v in row.split(",")[:4]) + "\n" for row in rows)
assert len(rows) == 1890
assert csv == Path("scripts/data/gl0660b-degree60.csv").read_text()
~~~

