# Water contact and recovery

[Start five seconds above the Pacific](http://127.0.0.1:4197/?chapter=splash). On Easy, wait to see the mains roll the capsule. Repeat and cut the lines on contact to see the difference. The Mission select menu also includes the whole [parachute descent](http://127.0.0.1:4197/?chapter=mains).

## Evidence and limits

* The [Apollo 11 Mission Report, §4.20 and Table A-I](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) describes the wind filling the mains, inversion before release and the 10,873 lb landing mass. The [air-to-ground journal](https://apollojournals.org/afj/ap11fj/27day9-entry.html) includes recovery aircraft observations. The sea was running at 4 to 6 feet, with wind from 060° at 18 knots. The game uses 1.54 m significant wave height and 9.26 m/s wind. The JONSWAP spectrum, swell partition, phases and local turbulence are estimates. No height record for the particular wave at Columbia is available here.
* [Langley’s dynamic model investigation](https://ntrs.nasa.gov/api/citations/19670027235/downloads/19670027235.pdf) used a quarter-scale vehicle, including a flexible aft shield. It found a strong dependence on attitude, direction and velocity. The game resolves a rigid body and averages panel loads. The computed load excludes structural vibration, trapped gas and local pressure spikes. It cannot predict the maximum accelerometer reading or individual crew injury loads.
* [NASA TN D-7081, figure 7](https://ntrs.nasa.gov/api/citations/19730010171/downloads/19730010171.pdf#page=13) supplies the shape of the righting curve. The implementation rescales a test model by the ratio of masses. The seal, flooding, added mass, damping, time of the crew commands and effective bag lever arms are approximations. The effective bag moment is calibrated against a righting trial. The predicted recovery time depends on this fit.
* The [water demo](https://jeantimex.github.io/threejs-water/) and [source](https://github.com/jeantimex/threejs-water/tree/main/src/shaders) by Evan Wallace and Yong Su informed the column displacement, neighbour wave update and ray paths. The [MIT notice](../../public/assets/licenses/threejs-water.txt) is included in each installation. The open ocean uses WebGPU compute and render passes, with no WebGL context.

## How the collision works

[The lathe stations](../../src/data/cmHull.ts) provide the actual aft dish and sidewall profiles for the Sculta command module. At the sea surface the nose cover is gone. A rotational approximation closes the forward deck and tunnel. Handles and straps are excluded from water displacement.

1. [Rigid-body forces](../../src/flight/hull.ts) use the orientation and velocity of the hull relative to the local swell. For an area element with outward unit normal $\mathbf n$ at position $\mathbf r$ from the centre of mass, the incoming speed is $u=\max(0,\mathbf n\cdot(\mathbf V+\boldsymbol\omega\times\mathbf r-\mathbf V_w))$. The swept mass flux is $\rho u\,dA$. Removing normal relative momentum gives the reaction $d\mathbf F=-\rho u^2\mathbf n\,dA$. The model sums force, pitching moment and power $\rho u^3 dA$ over the wetted patches. The approximation assumes free separation on the departing side. Hydrostatic support, heave damping, added mass and parachute forces are separate in [flotation](../../src/flight/flotation.ts). Motion includes heave, surge, sway and pitch, with reduced roll and yaw dynamics.
2. [The local grid](../../src/gpu/impact.wgsl) casts vertical rays through the hull to find the length $D$ below the undisturbed tangent plane. The displacement source per cell is $D_{new}-D_{old}$, because the water height excludes the immersed solid. A normalized 5 × 5 kernel spreads swept volume over adjacent cells. This avoids a nearly vertical wall dumping an entire chord into a single cell. There is no additional timed splash impulse.
3. The 320 × 320 grid covers 42.56 m. Its height perturbation $\eta$ follows a shallow-water pressure approximation with head $g(H+\eta)^2/2$. The effective depth $H=3.906/(2\pi)$ m matches deep-water phase speed at a wavelength of one shield diameter. The stencil includes diffusion, damping, a Courant limit and absorbing edges. The body is stepped at 120 Hz for the first three seconds and 60 Hz thereafter. The independent [ocean spectrum](../../src/flight/sea.ts) drives both swell forces and the four [Fourier bands](../../src/gpu/waves.wgsl) in the image. The short-wave GPU field receives the hull trajectory. Its local pressure fluctuations do not feed back into the rigid-body integrator. There is no three-dimensional Navier–Stokes solve.
4. When the advancing hull can lift a sheet clear of a grid cell, the solver withdraws water from the affected columns. It samples the kinetic energy across the layer and transports parcels under gravity and quadratic air drag. The speed budget in the moving water frame is $|\mathbf v|^2/2\le u^2$. Breakup uses an estimated Weber-number threshold of 12. Diameter distribution and optical density are approximate. A returning parcel deposits its volume at the landing point. A separate material-space field records the wet hull and gravity-driven drainage. The rendered droplets are small clusters per parcel.
5. [Water optics](../../src/gpu/water.wgsl) use a nominal seawater refractive index of 1.338, unpolarised Fresnel factors and separate rays to the hull above and below the interface. RGB attenuation uses the water absorption and scattering entries for 650, 550 and 450 nm in [Gregg, NASA GMAO, table 3](https://gs6101-gmao.gsfc.nasa.gov/pubs/docs/Gregg138.pdf#page=11). Bubbles, reflection roughness, local water clarity and lighting at dawn are approximated.
6. Fast playback submits the intervening physics steps to the collision solver. A saved flight retains seven seconds of body and wave history. A reload rebuilds the patch from those poses, including the first splash if still in that window. Small older ripples, wetting and far-field foam can differ after a late reload. Assisted recovery shortens checklist and compressor time. Choosing 1× keeps wall, wave and mission intervals together.

## Repeatable results

The [simulation tests](../../tests/recovery.test.ts) independently rotate each shield ring to find the first point of support, check zero impact at zero relative speed, quadratic force, cubic impact power, moment work, release, pumping, save and time-step batching. The [WebGPU check](../../scripts/check-recovery.mjs) separately integrates 512 circular segments in each axial interval, reads back the actual GPU field and particles, then replays a serialized state.

Run the following against the installed build.

```sh
node --import tsx --test tests/recovery.test.ts
node scripts/check-recovery.mjs http://127.0.0.1:4197/
node scripts/check-recovery.mjs http://127.0.0.1:4197/ mobile
```

Build a377c58491b9981 passed in isolated offline Chromium contexts at 1416 × 824 and 412 × 892 on the same GPU. The second viewport exercises phone layout. Physical phone performance remains a separate check.

| Time since contact | Sliced hull | Grid minus slices | Airborne water | Grid volume minus rise and spray |
| ---: | ---: | ---: | ---: | ---: |
| 0.00 s | 0 m³ | 0 L | 0 L | 0 L |
| 0.10 s | 2.81675 m³ | 2.89 L | 338.12 L | 0.18 L |
| 0.25 s | 9.54641 m³ | −5.32 L | 671.24 L | 0.09 L |
| 0.50 s | 13.78651 m³ | 0.12 L | 623.97 L | 0.17 L |
| 0.80 s | 12.26929 m³ | 17.02 L | 545.28 L | 0.17 L |
| 1.20 s | 7.60303 m³ | −17.08 L | 261.69 L | 0.13 L |
| 1.60 s | 5.93099 m³ | −1.01 L | 36.94 L | 0.80 L |
| 2.00 s | 6.50171 m³ | 19.99 L | 0 L | 3.58 L |

This is an internal conservation and geometry check. The 0.12 L difference at 0.50 s is unusually small. The largest observed absolute difference from the sliced volume in this table is about 20 L. After the first two seconds a growing fraction of the signal leaves the tracked area. A local height integral then ceases to represent the entire displaced ocean. The energy check bounds resolved spray kinetic energy and surface potential energy by work done on the water. Dissipated energy and outgoing momentum are not recovered from the grid.

The integrated approach reaches contact at 8.676 m/s. In the assisted run, the capsule reaches Stable II before line release. It returns to Stable I about 453 mission seconds after contact. Releasing within the first second instead leaves it upright in this sea realization. These are test scenarios, with no claim of reconstructing the exact splash in the Pacific.
