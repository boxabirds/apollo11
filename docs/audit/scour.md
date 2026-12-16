# What remains after the dust clears

**16 December 2026 · Tranquility Base**

In **Final descent**, stay in Tracking until burnout. The moving sheet subsides, leaving streaks on the ground between Eagle’s legs. Rotate towards the Sun-lit side for the clearest look at grooves in the grazing light. Zoom in at one of the three feet away from the ladder to see the narrow track under the contact switch. Boot treads and tool cuts disturb this skin again. It stays on the surveyed ground as the upper stage leaves.

## Observations and inferences

- [NASA frame AS11-40-5921](https://apollojournals.org/alsj/a11/AS11-40-5921.jpg) shows broken radial ridges, smooth areas, surviving stones and a deeper streak from a probe. A [NASA engineering review, figure 14](https://ntrs.nasa.gov/api/citations/20220014634/downloads/Final%20IEEE%20paper%20formatted%20footnote%20added.pdf#page=7) found no measurable crater. [SP-214, figures 3-13 and 3-14](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/as11psr.pdf#page=45) describes longer grooves on the approach side. The task’s actual path determines the direction of the modelled disturbance.
- [AS11-40-5870](https://apollojournals.org/alsj/a11/AS11-40-5870.jpg) and its [annotated detail](https://apollojournals.org/alsj/a11/a11det5870.jpg) show a tip contact and small mound by the north pad. The [mission report, p. 11-13](https://sma.nasa.gov/SignificantIncidents/assets/apollo-11-mission-report.pdf#page=210) gives 2 to 5 cm penetration, some bulldozing with lateral motion, little throwout and no apparent new erosion during ascent.
- [AS11-40-5916](https://apollojournals.org/alsj/a11/AS11-40-5916.jpg) shows a pale patch near the solar wind collector with darker disturbed tracks. [Clegg et al., LPSC 2013, table 1 and figure 2](https://www.lpi.usra.edu/meetings/lpsc2013/eposter/2171.pdf) give an average bright-zone to background reflectance ratio of 1.085 and mean elliptical area 28,785 m² across Apollo sites. The equivalent circular radius is 95.7 m. [Their Icarus study](https://www.sciencedirect.com/science/article/abs/pii/S001910351300393X) also identifies dark areas particularly at walked sites. These orbital measurements combine different illumination, observation and activity histories. They constrain scale and sign. They do not specify the albedo just after touchdown.
- The loose material lifted over a descent is uncertain by large factors. See the [optical source and sensitivity](erosion.md). [Metzger et al., §4](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2010JE003745) inferred several centimetres of possible loss from exposed layers and analogues. [Later modelling](https://arxiv.org/pdf/2403.18584) explicitly discusses the lack of direct depth measurements. The numerical mass and equivalent depth below are estimates for this simulated trajectory.

## From the airborne sheet to the bed

[At each physics step](../../src/flight/pilot.ts) the tilted nozzle intersects the local terrain. [The history](../../src/flight/scour.ts) integrates the same rate $\dot m$ used by [the airborne solver](../../src/flight/erosion.ts), including its height and normal-thrust dependence. A release carries $\dot m\,\Delta t$ kilograms. Neighbouring releases are averaged by mass over at most half a second, with earlier splits on translation or changing height. A 384-record limit merges similar older neighbours during long hovers, preserving total throughput and its first moments. The terrain draw rate and camera direction have no role.

For one release, let $R=\sqrt{1.57^2+(0.376H)^2}$ m with nozzle stand-off $H$ in metres. The released mass fraction inside radius $r$ is

$$
F(r)=\frac{(1-\exp[-(\min(r/R,3))^2])^2}{(1-\exp[-9])^2}.
$$

The finite grid renormalises the 32 source annuli. For each of eight grain classes and each annulus, the optical model supplies mass fraction and speed $v$ in m/s. Its vertically uniform fan corresponds to a uniform initial trajectory slope $s$ from zero to $\tan(2.6^\circ)$. Under gravity $g_M$, height at horizontal range $x$ from release is $s x-g_M x^2/(2v^2)$. The landing distance is uniform on $[0,L]$, with $L=2v^2\tan(2.6^\circ)/g_M$.

At age $t$ only $u=\min(L,vt)$ of this interval can have landed. Assume uniform radial release between shell edges $a,b$. Define $J(q)=\max(0,q)^2$. For mass $m$, the returned kilograms inside radius $r$ are

$$
\frac{m}{2(b-a)L}[J(r-a)-J(r-b)-J(r-a-u)+J(r-b-u)].
$$

The code accumulates the quadratic coefficients at those four breakpoints, then differences cumulative mass over each annulus and divides by area. A 112 m domain with 640 radial cells resolves 175 mm per cell. All possible arrivals *inside that range* have landed after at most $\sqrt{2(112)\tan(2.6^\circ)/g_M}=2.503$ s. Faster grains can still be aloft farther away. Outer transport remains in the accounting. This is a tangent-plane, constant-gravity approximation. It omits distant topographic interception, escaping particles, electrostatic transport and further collisions. Re-entrainment can count the same grains more than once.

## Geometry and appearance

[The GPU pass](../../src/gpu/scour.ts) sums the local rows on a 320 × 320 [survey grid](../../src/gpu/scour.wgsl). A rational radial projection gives 75 mm near the nozzle and coarser coverage farther out. Rows within 5% of a source radius share an origin. At most 128 origins are retained, favouring recent source positions. Very long lateral hovers can therefore smear earlier work. Areas are updated at most eight times per second during flight, with a final update after local settling. Once settled, rotating the camera and performing surface activities require no more grain-transport dispatches.

The [terrain material](../../src/gpu/surface.wgsl) reads gross throughput $E$ and return $D$, both in kg/m², and perturbs normals by the gradient of $(E-D)/1500$. It limits the projected slope to 0.045. The measured terrain mesh and collision heights remain unchanged. The site already has a relatively smooth patch near its original survey centre. This base relief is independent of where a pilot lands. The engine changes surface normals, microtexture and reflectance at the actual jet intersections. A far-field brightness factor of up to 1.091 varies with phase and thin returns, and shallow grooves vary with direction and local roughness. Relief caps, optical response, sector lengths and groove scales are visual fits. Rocks remain in place.

[Three probe paths](../../src/flight/scuffs.ts) record the tip geometry also used by the [rendered feelers](../../src/world/lander.ts). The deployed boom hinges outwards after first contact. Each path retains up to five straight segments, dropping the smallest bend first. Lifting and touching again leaves separate segments. The 44 mm switch width follows the procedural model. The 11 mm scoring depth and small edge ridges are appearance estimates. The historic probes could deform plastically, and real lateral velocity could push a probe inwards.

Each dish impression uses its computed ground penetration and radial underside profile. The ridge is strongest on the leading side according to the final drift vector. Depth and lateral velocity come from the [landing calculation](landing.md#4-contact-and-soil). The rigid support solver has no prolonged side skid. No explosive ejecta or new pit is applied during ascent. Later tread and scoop marks take priority over the swept material.

A current checkpoint keeps the impulses, drift and paths. Earlier checkpoints without this information reconstruct only the missing descent vertically at the saved position, at 12 kN normal load and the guided speed schedule. Lost motion and old probe paths cannot be recovered. The [clock archive](../../src/flight/seek.ts) shares landed history until a playable state is cloned. The [offline rehearsal](../../scripts/rehearsal.mjs) stores identical records once.

## Reproducible checks

Run `node --import tsx scripts/audit-scour.mjs` on the bundled terrain. The reference is Easy P66 with 60 physics steps per second. The other two rates are sensitivity checks. In the translated run the pilot moves both sticks horizontally between 26 m and 18 m pad clearance. The vehicle stops 20.31 m west and 13.70 m south of the survey origin.

| Case | Moved kg | Returned within 112 m of release axes, kg | Beyond 112 m, kg |
|---|---:|---:|---:|
| 30 Hz | 2,239.80 | 2,073.91 | 165.89 |
| 60 Hz | 2,236.82 | 2,071.49 | 165.33 |
| 120 Hz | 2,236.13 | 2,070.93 | 165.20 |
| 60 Hz translated | 1,857.23 | 1,725.87 | 131.36 |

In the reference case, 2,023.65 kg has returned within the domain at cutoff and another 47.84 kg arrives afterwards. At the end of the local settling interval an estimated 25.74 kg is still in flight beyond the domain. The 112 source records and three probe paths occupy about 14.7 kB in JSON. Integrating the packed rows recovers moved and returned mass within 0.002 kg in all four cases.

| Radius at bin centre (m) | Moved (kg/m²) | Returned (kg/m²) | Equivalent net cut (mm) |
|---:|---:|---:|---:|
| 1.6625 | 37.502 | 0.555 | 24.63 |
| 3.9375 | 11.667 | 5.193 | 4.32 |
| 8.6625 | 1.625 | 2.765 | −0.76 |
| 20.0375 | 0.023 | 0.202 | −0.12 |

The table combines the radial profiles of the nearly stationary nominal sources. A negative cut denotes accumulation. The numbers describe mass per area expressed as loose thickness. They do not reconstruct a surveyed excavation.

[Eight numerical tests](../../tests/scour.test.ts) check annular integration against independent quadrature, the tilted nozzle against the draw matrix, all three tip positions against the deployed hinges, partial replay, restored history, interrupted grooves and hover limits. Run `node --import tsx --test tests/scour.test.ts`.

[Browser verification](../../scripts/check-scour.mjs) runs on a served build with `node scripts/check-scour.mjs <URL>`. It compares the settled terrain with the same view withholding only the scour layer. At 1,600 × 945 and in a 412 × 898 touch profile, GPU readback found maxima of 37.469 kg/m² moved and 5.262 kg/m² returned. These maxima and the two channel sums were unchanged after a camera turn, first step, closeout, ascent, rewind and replay. Steering changed both the origin and field. A touch profile on a desktop GPU cannot establish performance on a physical phone.

For a paired comparison the script samples the green channel in the central 42% of the image width, from 61% to 80% of the image height. With the same craft, gear, shadows and camera, **32.45%** of these pixels changed by more than five 8-bit values on desktop and **41.15%** in the touch profile. The region includes some vehicle pixels. This is a visibility check, not a calibration of photometry.

With `TIMING=1` the script also brackets two 100-frame measurements with two controls. In the local headless 1,600 × 945 Chrome run, visible terrain gave 60.03 and 60.00 frames/s, with 16.6 ms median intervals and 17.8 ms 95th percentiles. Withholding the bed sample gave 60.08 and 60.04 frames/s. These short, refresh-limited, settled samples do not benchmark descent, other scenes, full native resolution or physical phones.
