# Earth from the Moon

During the station-keeping roll Eagle passes below the Earth against the curved lunar horizon. The [NASA photograph](https://science.nasa.gov/resource/eagles-return/) is frame AS11-44-6642. The [Apollo 11 Flight Journal](https://apollojournals.org/afj/ap11fj/19day6-rendezvs-dock.html) places the sequence AS11-44-6632 to 6643 over Mare Smythii, with Collins reporting Earth in view at 127:51:36. The [Lunar Surface Journal image library](https://www.apollojournals.org/alsj/a11/images11.html#6642) identifies the individual frames. The game's local copy is [AS11-44-6642](../../public/assets/learn/orbits-AS11-44-6642.jpg).

## Geometry and comparison

For an observer with unit directions **e** to Earth and **m** to the Moon, the angular clearance of Earth's centre over a smooth lunar limb is

$$
h = \arccos(\mathbf e\cdot\mathbf m) - \arcsin(R_M/d_M).
$$

Here $d_M$ is the distance to the Moon's centre. Earth's angular radius is $a=\arcsin(R_E/d_E)$ from the observer. The full disc clears a smooth horizon at $h>a$. The rendered limb also contains terrain. The analytical calculation cannot predict the exact instant the first pixel of Earth clears a local ridge.

The final rendezvous centre crossing in the current flight is GET 127:51:33.57, 2.43 s before the crew's call. This compares two nearby events. A spoken call cannot serve as the exact instant of centre crossing. At 127:52:35, $h$ is about 3.1° and the simulated Earth is 1.897° in diameter. In a centred rectilinear image its diameter relative to the frame height is $\tan(a)/\tan(\mathrm{FOV}_y/2)$. In the nearly square NASA frame the Earth spans roughly 5% of the height. The 80 mm lens on a roughly 53 mm gate gives a vertical field near 36°. The wide game view uses 35.6° for this pass, or about 5.16% of image height for the disc. Portrait widens vertically to preserve the spacecraft's width and handoff.

The [director](../../src/world/earthrise.ts) moves an **external** camera to a 28.4 m standoff from the framing point for this view. It looks past Eagle from the side of Columbia. The game models the relative position during docking with a reduced approach solution. At station keeping, the direction from Columbia to Eagle is roughly 57° below horizontal while Earth is about 16° below horizontal. A camera fixed to Columbia could not reproduce the photograph's spacing with those positions. The spacecraft, their separation, the sky vectors and the occultation remain those of the simulation. The real photograph informed the composition. This view does not claim a historical camera position, lens calibration or exact orientation of Eagle in that exposure.

## Sequence

* The outbound chart occupies 5.85 s. On assisted playback the external shot then follows Earth down towards the lunar limb for 3.45 s, followed by 4.10 s to the insertion burn. Quintic clock segments share speed and zero rate derivative at their joins. The manual speed override and advance command continue to work. The camera never moves Earth to the near side. Insertion, circularisation, descent orbit insertion and the departure burn are on the far side.
* The first Earthrise after capture, the near-side orbit, undocking pass, coast to powered descent, departure from Tranquility Base and rendezvous have dedicated framing. A camera offset keeps the view off the singular zenith bearing. The wide surface lens includes Earth high above the parked lander as the crew prepares for launch. Ladder work and close-up interactions keep their dedicated director.
* Quintic steering weights give zero added velocity and acceleration at the ends of a move. Azimuth, elevation and log range keep the camera away from the vehicle even during a large change of bearing. A separate tracking point follows the roll. The final approach leaves the Earth view on the side that keeps the docking connection clear. The tracking view preserves manual drag and zoom, with the existing port visibility limits at hard dock. Actual angular speed also depends on flight rate, including any manual changes.

## Reproduction

```sh
node --import tsx scripts/audit-earthrise.mjs
node --import tsx --test tests/journey.test.ts tests/docking-sight.test.ts
```

The [sweep](../../scripts/audit-earthrise.mjs) runs actual assisted flight and the camera code on both aspects at 60 Hz. It excludes the chart and compares the disc centre to an inner frame of ±0.84 horizontally and ±0.73 vertically in normalized device coordinates. It casts a centre ray at 6 Hz against the eight principal published spacecraft meshes. The [tests](../../tests/journey.test.ts) also intersect centre and edge rays in the roll and verify unassisted yaw, manual playback, frame-rate independence, save restoration and chapter handovers. The full docking test independently checks the two collars against actual geometry.

| Phase | Fully risen in tracking, s | Framed at 16:9, s | Framed at 390 × 844, s |
| --- | ---: | ---: | ---: |
| Moon approach | 3.15 | 3.15 | 3.15 |
| Orbit outside chart | 8.17 | 8.17 | 8.17 |
| Undocking | 17.33 | 17.33 | 17.33 |
| Low orbit before powered descent | 9.85 | 3.97 | 2.95 |
| Liftoff and ascent | 30.90 | 12.67 | 14.12 |
| Rendezvous | 42.60 | 42.60 | 42.60 |
| Docking | 30.67 | 1.73 | 1.33 |
| Release and departure coast | 19.45 | 19.45 | 19.45 |

All 256 sampled centre rays in rendezvous on each aspect cleared the checked spacecraft meshes. Peak forward-direction motion across these two automatic traces was 57.73°/s. This is a CPU camera trace at a chosen update rate, independent of actual graphics frame rate. Browser checks used Chrome WebGPU at 1366 × 768 and a 390 × 844 touch viewport on the same host. The ray tests exclude secondary details, local terrain relief and interface overlays. The plate stills in `artifacts/checks/earthrise/` include a same-time comparison at 127:52:35.
