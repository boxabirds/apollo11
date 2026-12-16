# Eagle hand controls and landing sight

The commander uses the thrust and translation controller (TTCA) with the left hand and the attitude controller (ACA) with the right. The second station has its own pair. The [Apollo 11 flight plan, p. 176 of the PDF](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/a11final-fltpln.pdf#page=176) schedules helmets and gloves before undocking. The [post-landing mission review](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.postland.html) confirms the crew wore them for landing. Holding both grips continuously in Eagle is a gameplay simplification.

## Mechanism and fit

- The [LM handbook, figs. 1-7 to 1-9](https://web.mit.edu/digitalapollo/Documents/Chapter8/lemhandbook.pdf#page=23) provides the cabin and window reference. The closeout photographs of [the TTCA](https://www.apollojournals.org/alsj/a16/LM11-co22.jpg) and [the centre panel](https://www.apollojournals.org/alsj/a16/LM11-co46.jpg) show the grips under the sill. Those photographs show LM-11, a later spacecraft. The [Sculta reconstruction](../../models/lmCabin.mjs) uses estimated mount positions, armrest widths and clearance for the pressure suit. Both centre lines lie 254 mm to either side of the wearer.
- [NASA TN D-7884, figs. 11–12](https://ntrs.nasa.gov/api/citations/19750010202/downloads/19750010202.pdf#page=17) gives the TTCA's 53° fine range and 10° of further travel. The [visual linkage](../../src/world/lmCabin.ts) maps the simulated throttleable range to the first 53° and the rest of the command to the final 10°. The 70 mm crank and 45 mm crosshead are reconstructed. The crosshead keeps the T in the palm, with its stem passing between the middle and ring fingers. The visual linkage does not change the [engine model](landing.md).
- The ACA pitches about the palm. Its roll pivot is 103 mm below that point, within the 101.6–127 mm interval in [TN D-7884, appendix A](https://ntrs.nasa.gov/api/citations/19750010202/downloads/19750010202.pdf#page=19). The simulation limits pitch and roll commands to ±9°, just inside the approximate 10° soft stop in [figure 8](https://ntrs.nasa.gov/api/citations/19750010202/downloads/19750010202.pdf#page=15). Yaw, override switches, internal friction and force feedback remain unmodeled.
- [TN D-8093, pp. 10–12](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf#page=20) describes the pressure glove, restraint and wrist disconnect. The [two closed fits](../../models/lmGloves.mjs) use tapered finger sections tangent to the handles. The disconnect follows the forearm. Wrist and elbow placement comes from the [suited rig](arms.md) with the [A7L mobility limits](https://ntrs.nasa.gov/api/citations/19700023285/downloads/19700023285.pdf#page=47) as a conservative check. The [continuous cover](../../src/cloth/cover.ts) feels main thrust divided by spacecraft mass toward the floor, zero in free fall and lunar gravity after landing. It omits the brief contact impulse and transverse thruster loads.

## Checks

```sh
node --import tsx --test tests/{lm-controls,lander,controlTopics,assemblies}.test.ts
for hz in 30 60 120
do
  HZ=$hz node --import tsx scripts/audit-lm-controls.mjs
done
```

The [tests](../../tests/lm-controls.test.ts) project both handles into the downward view on desktop and portrait screens. The reticle uses the design eye with vibration off. Nodding moves the eye forward by up to 63 mm. Shift-drag travel eases from a 56 mm limit to 23 mm during the nod and is further constrained by the helmet ellipsoid. The [ray sweep](../../scripts/audit-lm-controls.mjs) checks three eye positions in 0.5° increments. All 698,020 sampled rays outside the two triangular apertures hit a cabin surface. The 153 rays through the central 80% of the commander's aperture by linear scale stayed clear.

The sweep drives **both** stations over six seconds at each step rate. In play, the pilot's controls remain neutral. The [mesh check](../../tests/lm-fit.ts) intersects edges and triangles in both directions using the shipped cabin, controls, gloves, wrist disconnects, helmet, torso, bent pressure bladders and dynamic cover. No sampled moving part crossed the window, console or cabin shell. No hand crossed its handle. With the throttle at its lower stop and the ACA at full roll the nearest sampled vertex on each finger or thumb was 0.11–0.36 mm from its grip. The anchor residual was below 0.001 mm.

| Simulation rate | Station poses | Arm poses | Joint limit failures |
|---|---:|---:|---:|
| 30 Hz | 362 | 724 | 0 |
| 60 Hz | 722 | 1,444 | 0 |
| 120 Hz | 1,442 | 2,884 | 0 |

The tests sample motion in time. They do not rule out contact between steps, complete containment or coplanar overlap. The sustained grips describe the fit of a gloved hand. They do not estimate contact pressure, pilot strength or a particular crewman's precise hand shape.

