# Real-Time Fire-Lit Smoke for a Saturn V Launch on WebGPU: State of the Art and a Recommended Architecture

The best approach for a browser Saturn V launch is a staged hybrid. Use small Eulerian grids where the flow matters: a fixed, nested pad grid for the flame trench and ground cloud, plus a rocket-following grid that scrolls with the vehicle. Hand off to drifting Lagrangian "puff" volumes for the kilometres of trailing plume. Render everything in one half-resolution compute ray march, lit by a low-resolution world-space lighting volume. That volume treats the engine plume as a handful of very bright virtual lights with marched transmittance, then adds Wrenninge-style multi-octave scattering and blackbody emission. No published system does exactly this on WebGPU, so treat the design below as an informed synthesis rather than a proven recipe.

## TL;DR

- **Recommended architecture:** nested Eulerian grids near the pad, a scrolling plume grid on the rocket, and particle "puffs" for the high-altitude trail. All of it feeds one half-resolution, temporally accumulated compute ray march. Lighting comes from a coarse world-space "fire light volume" (transmittance from a few virtual engine lights, plus octave multiple scattering), a sun shadow volume, and Planck blackbody emission. Every building block has a public precedent: froxel and light volumes (Wronski 2014, Hillaire 2015, Nubis³ 2023), sparse fire and smoke grids (NVIDIA Flow), and WebGPU smoke solvers (three.js `webgpu_volume_fire`, nitodeco/webgpu-smoke).
- **What matters most for the look:** Apollo footage shows two different media. The first is a high-albedo white cloud, mostly steam and condensed exhaust water: NASA measured Saturn V exhaust as 99.9% H2O, CO and CO2, and the Apollo 11 pad deluge used about a million gallons of water. It needs multiple scattering or it renders as "dark smoke". The second is a low-albedo, sooty, fuel-rich layer next to the nozzles that afterburns into a ~3,300 °C emissive core. Store these as separate channels with separate albedo.
- **WebGPU reality:** compute shaders, 3D textures, rgba16float, timestamp queries and (on Chrome 134+) subgroups are enough. There is no hardware ray tracing and no mesh shaders, and default limits are conservative (128 MiB storage binding, 256 MiB buffer). Path tracing, hardware-RT Gaussian primitives and neural upres are not realistic production choices in the browser today. Frame-time figures in this report are estimates unless a source is named.

## Key Findings

1. **Production engines converge on ray-marched voxel volumes with cached lighting.** Unreal's Heterogeneous Volumes render Sparse Volume Textures (imported from VDB) with an internal lighting cache that "is currently dense" and capped at 1024 x 1024 x 512 voxels, plus a volumetric shadow map and an optional indirect lighting mode.\[1\] Guerrilla's Nubis³ (SIGGRAPH 2023) uses voxel clouds with a separate light volume and SDF-accelerated marching.\[2\] Both precedents support caching lighting in a coarse grid rather than marching shadow rays per sample.
2. **Particle flipbooks with six-way lightmaps are still the cheapest credible look,** but they cannot be lit by a moving internal fire source correctly. Unity's six-way lighting bakes the lighting response from six directions into two RGBA textures, with emissive in an alpha channel.\[3\] It is good for distant, background smoke.
3. **Multiple scattering is mandatory for a white steam cloud.** Hillaire's SIGGRAPH 2020 course states that multiple scattering "is a requirement to render clouds that do not look like dark smoke" and uses Wrenninge's octave approximation (from *Oz: The Great and Volumetric*, 2013) for clouds.\[4\]
4. **Sparse simulation is the state of the art in tools,** but not yet in WebGPU. NVIDIA Flow allocates 32x16x16 voxel blocks around emitters and includes a combustion model; its full GPU source code was released under BSD-3 with Flow 2.2 in April 2025 (CG Channel, 22 April 2025), but it targets D3D12 and Vulkan. EmberGen 2.0 (alpha 25 November 2026) adds a sparse solver and uses light propagation volumes for cloud lighting.\[5\] I found no published WebGPU sparse-brick fluid solver with fire lighting.
5. **Neural methods are research-grade for this use case.** A 2026 prototype (JohnRiceML/neural-vfx) reports "79% lower spectrum error than bicubic at 60.7 fps, ~1.8 ms GPU per frame" for its learned detail stage on an RTX 5080, tested on one effect and one GPU, in CUDA and PyTorch. Neural six-way lightmaps (arXiv 2604.03748) note that inference "scales linearly with the number of light sources".\[6\] Neither is a WebGPU option yet.
6. **Some popular assumptions about the Saturn V are wrong.** The Apollo pad had no Shuttle-style sound suppression system: Apollo water was for cooling and fire prevention, and the "rainbird" sound suppression system came with the Shuttle. Vapor or condensation collars are transonic, low-altitude effects near Mach 1, not max-Q effects.\[7\]\[8\] See the Saturn V section.

## 1. Rendering Representations for Smoke and Exhaust

### 1.1 Dense and sparse voxel grids

- **Dense 3D textures** are the simplest path on WebGPU. The three.js `webgpu_volume_fire` example runs "semi-Lagrangian advection + curlNoise, buoyancy, Jacobi projection" on the GPU and ray-marches the result, with UI controls for render resolution, raymarch steps, denoise and bloom. The Rust/wgpu `firesim` project runs a 128³ Eulerian grid and ray-marches 64 steps with Beer-Lambert compositing.\[9\]\[10\]
- **Sparse bricks and page tables** (OpenVDB/NanoVDB style). NVIDIA Flow uses 32x16x16 blocks allocated from emitters and simulation feedback. Unreal's SVT is the rendering-side equivalent. Schlüter et al.'s survey (arXiv 2504.07485, April 2025) reports rendering sparse datasets up to 32k x 32k x 16k voxels in Unreal Engine 5 after fixing int32 overflows, provided compressed tile data does not exceed 4 gigavoxels, but notes the lighting cache stays dense. On WebGPU you would implement bricks yourself: an indirection 3D texture (brick coordinates) plus an atlas 3D texture, with `maxTextureDimension3D` (default 2048 per side) as the atlas ceiling.
- **Verdict:** dense grids for the active simulation regions (small, fast, simple), and a brick atlas or clipmap only if the trail needs more than a few hundred metres of fully simulated volume.

### 1.2 Particle-based smoke

- **Billboards and flipbooks:** cheap, artist-friendly, and lit by six-way lightmaps (Unity VFX Graph since 2022.2, now also URP).\[3\]\[11\] They work for distant smoke and fail under close fly-throughs and strong internal fire lighting.
- **Volumetric particles and Gaussian primitives:** "Don't Splat your Gaussians" (Condor et al., ACM TOG 2025) models scattering and emissive media as kernel primitives with closed-form transmittance.\[12\]\[13\] However, it leverages "hardware-accelerated ray tracing for finding the primitives' bounds", which WebGPU does not expose.\[14\] GSCache (arXiv 2507.19718) uses 3D Gaussian splatting as a radiance cache for volume path tracing.\[15\] Both are research, not browser-ready. I did not find a WebGPU 3DGS renderer that handles dynamic, relit, emissive smoke.
- **Practical particle use here:** a few thousand large, soft "puff" particles that carry density, temperature and age, voxelized each frame into a camera-centred volume (particle-to-grid). This is the cheapest way to represent kilometres of trailing plume.

### 1.3 Hybrid and froxel approaches

- **Froxel volumes** (frustum-aligned voxel grids) come from Wronski (Assassin's Creed 4, SIGGRAPH 2014) and Hillaire (Frostbite, SIGGRAPH 2015).\[16\]\[17\] They are the standard way to inject many lights into participating media, with temporal reprojection and per-frame jitter.\[17\]\[18\] Naughty Dog's *The Last of Us Part II* (SIGGRAPH 2020 talk) extended this with aggressive culling and temporal compositing.\[19\] A three.js forum showcase demonstrates WebGPU volumetric lighting that resamples user-defined volumes into a froxel grid.\[20\]
- Froxels work well for thin fog. For a dense, high-detail exhaust cloud their depth resolution is too coarse, so use froxels for atmosphere and haze and use world-space grids for the smoke itself.

### 1.4 Neural and learned approaches

- Neural super-resolution of fluid sims and neural radiance caching are active research. The examples found (neural-vfx, neural six-way lightmaps, GSCache, Photon Field Networks) all run on CUDA or PyTorch on high-end NVIDIA GPUs.
- WebGPU has `shader-f16` and subgroups but no tensor-core access in core. A hand-written WGSL MLP evaluated per voxel is possible but unproven at this scale. **Conclusion:** not a first-release dependency. A small learned detail stage is a possible later experiment, not a core architecture.

### 1.5 What shipped engines and tools do

| System | Representation | Lighting approach | Relevance |
|---|---|---|---|
| Unreal Heterogeneous Volumes + SVT | Sparse volume textures from VDB, ray-marched | Dense lighting cache (max 1024x1024x512), volumetric shadow map, optional indirect | Validates "coarse lighting cache plus fine density" |
| Unreal Niagara Fluids | Grid3D gas (density, temperature), templates for fire, smoke, explosions | Lighting injection interfaces, Heterogeneous Volume rendering | Same grid recipe you would write in WGSL |
| Unity VFX Graph | Flipbook particles with six-way lightmaps | Baked directional response, emissive channel | Far-field fallback |
| Guerrilla Nubis³ (Horizon Forbidden West: Burning Shores) | Voxel clouds (NVDF) with SDF | Light volume 256x256x32 updated in slices, reported at 0.1 to 0.2 ms every 8 frames | Light volume and SDF skipping patterns |
| NVIDIA Flow | Sparse 32x16x16 blocks, combustion | Sparse-grid self-shadowing | Simulation reference to port ideas from |
| JangaFX EmberGen 2.0 | Sparse GPU solver (alpha, Nov 2026) | Light propagation volumes for cloud lighting | Authoring tool; also an offline reference for look development |

The Nubis³ figures above are reported secondhand from a GitHub survey of the slides, not read from the deck directly.\[21\]

## 2. Lighting Smoke With Fire

### 2.1 Emission

- **Blackbody emission from temperature:** precompute a 1D LUT from Planck's law, integrated against CIE colour matching functions into linear RGB, and index it by temperature. The Dracarys WebGPU fire project uses exactly this ("black-body LUT (Planck)").\[22\]
- **Absolute scale:** the F-1 thrust chamber gas temperature is 5,970 °F (about 3,300 °C) per the Rocketdyne R-3896-1 engine data manual. The turbine exhaust used for nozzle-extension film cooling is 1,138 °F.\[23\]\[24\] Emission rises roughly with T⁴, so the exit core and the cooler film-cooled sheath differ by orders of magnitude in radiance. You need fp16 HDR plus physically based exposure, not hand-tuned colour ramps.
- **Exhaust cooling curve (estimate):** advect temperature, then apply mixing-driven decay, for example `T += (T_ambient - T) * (1 - exp(-k * dt))`, with k tied to local turbulence or vorticity magnitude. Add a combustion source term where fuel (the soot-rich film layer) meets entrained air, to reproduce afterburning. This is a modelling choice, not a published Saturn V model.
- **Tone mapping:** a filmic operator (ACES or AgX) with eye adaptation and a physically scaled bloom pass. Expect the plume to be 4 to 6 stops brighter than sunlit smoke (estimate), so bloom carries much of the perceived brightness.

### 2.2 Making the plume light the smoke

The core problem is that a compact, extremely bright, moving emitter must light a large, dense, high-albedo cloud. The options, roughly in order of practicality on WebGPU:

1. **Virtual point or line lights plus a transmittance volume (recommended).** Approximate each F-1 plume, and later the trench exit jets, as K virtual lights sampled along the plume axis, with intensity derived from the emissive grid's integrated radiance. At low resolution (e.g. 64³ to 96³ world-space), march from each voxel toward each of the K lights through a coarse density mip to get transmittance. Store the result as an in-scatter irradiance volume. This generalizes the per-light shadow volume used for the sun. It is deterministic and noise-free, and its cost scales with K times voxels times steps.
2. **Multiple scattering by octaves (Wrenninge 2013).** Sum N octaves of single scattering, where octave n has energy a^n, sees b^n of the optical depth, and has phase anisotropy c^n·g. Frostbite (Hillaire 2016) and Hillaire's 2020 course adopted it.\[25\]\[26\]\[27\] It costs O(N) extra evaluations of the same lighting lookup. Apply it to both sun and fire light.
3. **Light propagation volumes and diffusion.** Inject emissive radiance into a coarse grid (SH or isotropic), then iterate propagation steps with extinction. Billeter et al. (I3D 2012, "Real-time multiple scattering using light propagation volumes") demonstrated this,\[28\] and EmberGen 2.0 uses LPVs for cloud lighting.\[5\] This is a good add-on for the soft "glow inside the ground cloud" that point lights miss.
4. **Froxel in-scattering:** use it for the thin atmosphere around the pad (haze lit by the plume and sun), not for the dense cloud.
5. **Radiance cascades:** 3D world-space radiance cascades exist for surface GI. Split Radiance Cascades (Freeman, Sannikov and Pitt-Francis, arXiv July 2026) uses a sparse hashmap of probes, and RCPG uses cascades for path guiding. I found no published radiance-cascades method for participating media in 3D. A "radiance-cascades-wgsl" repository claims a fixed 0.38 ms budget, but its claims are unverified and promotional in tone.\[29\]\[30\]\[31\]
6. **Path tracing and ReSTIR for volumes:** delta, ratio and spectral tracking are the offline reference, and reservoir resampling for volumes exists in research. Without hardware RT and with a ~16 ms budget, they serve as an offline ground-truth tool, not a runtime path.

### 2.3 Phase functions and "silver lining"

- Use a dual-lobe Henyey-Greenstein phase (strong forward lobe g ≈ 0.8, weak back lobe) blended per octave. Several open implementations follow Hillaire 2016 with g0 0.8, g1 -0.5 and blend 0.5.\[32\]
- Apply the Beer-powder term (Schneider, Horizon Zero Dawn 2015) only to the sun term and only for the steam cloud. For soot it darkens edges incorrectly (inference).
- Treat albedo per medium: steam and condensate near 0.95 to 0.99, soot near 0.2 to 0.4 (estimates). Mix by channel.

### 2.4 Shadowing

- **Sun:** a light-space transmittance volume. Nubis³ uses a 256x256x32 light volume refreshed in slices. Alternatives are opacity shadow maps, deep shadow maps and Fourier opacity maps, which suit a dominant directional light and composite well with opaque geometry. The nitodeco/webgpu-smoke WebGPU demo precomputes a half-resolution light volume for the key light and sky.\[21\]\[33\]
- **Fire:** the virtual-light transmittance volume from 2.2. A dedicated cube-map deep shadow per engine is overkill: the five engines are clustered and can be merged into 1 to 3 lights beyond about 50 m (estimate).

## 3. The Saturn V Phenomenon and the Simulation It Needs

### 3.1 What the real launch looks like (sourced)

- **Engines:** five Rocketdyne F-1s, each 1,522,000 lbf sea-level thrust, chamber pressure 1,125 psia, chamber gas 5,970 °F (Rocketdyne R-3896-1). The gas generator ran fuel-rich at a 0.416:1 mixture ratio. Its exhaust was ducted into the double-walled nozzle extension as film coolant (heroicrelics.org, citing Rocketdyne data). This produces the dark band between nozzle exit and flame front that you see in footage: fuel-rich gas that ignites only after mixing with atmospheric oxygen.\[23\]\[24\]\[34\]
- **Pad hardware:** the Apollo 11 press kit describes "a million gallons of industrial water for cooling and fire prevention". It lists 29 nozzles on the mobile launcher deck starting at 50,000 gallons per minute and dropping to 20,000 after 30 seconds, plus trench nozzles pouring 8,000 gallons per minute over the flame deflector 10 seconds before liftoff. The flame trench is 58 feet wide, the deflector weighs about 1.3 million pounds, and exhaust passes through a 45-foot-square opening in the mobile launcher. An MSFC caption for Apollo 4 instead cites 28,000 gallons per minute for deflector and trench cooling.\[7\]\[35\]\[36\]\[37\] These figures conflict, probably because they describe different subsystems or phases.
- **No Shuttle-style sound suppression on Saturn V:** the "rainbird" Sound Suppression Water System (300,000 gallons, 900,000 gallons per minute peak nine seconds after liftoff) is a Shuttle-era addition per the KSC LC-39 fact sheet.\[38\] For a historically accurate Apollo scene, model deluge steam from deck and trench cooling water, not a Shuttle-scale curtain.
- **Ground cloud:** NASA TM X-2935 (Apollo 16 measurements) states the clouds "regularly rise and stabilize at an altitude of about 2 km". For a 2 km stabilization height, the cloud "contains the exhaust effluents produced during approximately the first 43 seconds of engine ignition". The cloud stabilized about 150 seconds after launch and later took on an oblate spheroidal shape. The exhaust is "primarily (99.9 percent…) of water vapor (H2O), carbon monoxide (CO) and carbon dioxide (CO2)". The cloud forms "principally by the forced ascent of hot turbulent exhaust products that have been deflected laterally and vertically by the launch pad hardware and the ground surface". For Shuttle launches from LC-39A, a NASA JSC report found the trench outflow cloud about 280 m wide, with migration "directly correlated to direction of prevailing winds at the height of cloud".\[39\]\[40\]
- **Plume with altitude:** NASA TN D-3612 notes that "as altitude increases, the jet expansion and interaction with the free stream produces a stronger recirculation of flow into the base". The Apollo 6 flight evaluation (as transcribed) describes plume expansion causing flow separation that "moves forward along the vehicle", first observed between 105 and 110 seconds, with the stage blackened by a probable "carbon deposit". S-IC radiation to the base rose sharply above 35,000 ft (NTRS 19740021099). S-IC outboard engine cutoff on Apollo 9 occurred at 64.47 km.\[41\]\[42\]\[43\]\[44\]
- **Condensation:** Per NASA SP-4029's Apollo 11 ascent phase table, Apollo 11 reached Mach 1 at 66.3 s (4.236 n mi, about 25,740 ft) and maximum dynamic pressure at 83.0 s (7.326 n mi, about 44,510 ft). Condensation collars appear near Mach 1 at lower altitude. I found no primary source tying a vapor cone to max-Q. Ice shedding from the cryogenic stages is visible in footage, but I did not source it; treat it as a particle effect, not a volume.

### 3.2 Translating phenomenology into simulation regions

| Region | Time and space | Medium | Recommended representation |
|---|---|---|---|
| Nozzle exit to flame front | 0 to ~20 m below each engine | Soot-rich film layer, emissive core | Analytic or procedural emissive plume (cone SDF plus noise), not simulated |
| Flame trench and deflector outflow | 0 to ~60 s, ±200 m around the pad | Hot exhaust plus flash-boiled deluge steam | Fixed pad grid, fine resolution |
| Ground cloud rise | 0 to ~150 s, up to ~2 km | Mostly steam and condensate, high albedo | Nested coarse grid around the pad (cascade level 2) |
| Climbing plume near vehicle | follows rocket | Expanding, afterburning exhaust | Rocket-following scrolling grid |
| Trailing column above ~500 m | minutes, many km | Drifting, diluting exhaust | Lagrangian puffs voxelized into a camera clipmap |
| Upper-altitude plume (> ~35 km) | late S-IC burn | Wide, faint, expanding plume | Procedural expanding emissive shell; widen with ambient pressure drop |

### 3.3 Solver choices on WebGPU

- **Advection:** MacCormack or BFECC with a min/max limiter. nitodeco/webgpu-smoke uses "second-order MacCormack advection with a min/max limiter and midpoint (RK2) characteristic tracing", and the three.js Easy Fire module offers MacCormack as an option.\[33\]\[45\] Semi-Lagrangian alone is too diffusive for billowing at 128³.
- **Pressure:** geometric multigrid with red-black Gauss-Seidel, warm-started each frame (nitodeco/webgpu-smoke does exactly this).\[33\] Plain Jacobi (as in three.js `webgpu_volume_fire`) is acceptable at 64³ but needs many iterations at 128³. Conjugate gradient needs global reductions; subgroups help, but multigrid is the better fit.
- **Forces:** buoyancy from temperature and soot weight, vorticity confinement, wind as a far-field boundary velocity, and an absorbing sponge layer on open boundaries.\[33\]
- **Combustion:** a single-step fuel plus oxidizer model (NVIDIA Flow style: temperature, fuel, burn, smoke channels).\[46\] Burn rate is gated by temperature and releases heat and soot.
- **FLIP, MPM, lattice Boltzmann:** FLIP adds particle bookkeeping for little gain in gas. LBM is memory-heavy and gets stiff at high-temperature contrast. Skip both.
- **Moving domains:** for the rocket grid, scroll in integer-voxel steps and re-inject boundary inflow from the world. Carry detail by advecting a 3D noise texture coordinate (or a "detail age" field) with the coarse velocity, then reset regionally. Grid-to-puff handoff: when cells leave the rocket grid's trailing face, spawn puffs with the cell's density, temperature and velocity.
- **Detail upres:** curl noise (divergence-free) and wavelet-turbulence-style band-limited noise modulated by local energy. The neural-vfx prototype reports advected noise plus a 128³ smoke field driven by a 64³ velocity grid as a strong non-neural baseline, adding 0.38 ms in its stage table ("+ 128³ smoke field | +0.38"), on top of a 64³ sim step of 0.88 to 1.01 ms.

### 3.4 WebGPU constraints that shape the design

| Constraint | Value or status | Design consequence |
|---|---|---|
| maxStorageBufferBindingSize | 128 MiB default; web3dsurvey shows 100% of Windows reports at ≥ 1 GiB when requested | Request higher limits explicitly, and keep a fallback tier |
| maxBufferSize | 256 MiB default | Prefer 3D textures for fields |
| maxTextureDimension3D | 2048 default | Brick atlas ceiling |
| float32-filterable | Optional feature | Keep sampled fields in rgba16float/r16float; r32float only for pressure |
| Read-write storage textures | Limited formats in core; "texture-formats-tier1/tier2" features extend them | Ping-pong rgba16float fields |
| shader-f16 | Optional | Halve register and bandwidth cost in the march |
| subgroups | Optional; shipped in Chrome 134 per Chrome for Developers ("now available", requires `enable subgroups;`), with the subgroup_id built-in arriving in Chrome 144 | Faster reductions; keep a workgroup-memory fallback |
| timestamp-query | Optional | Use for adaptive quality |
| Hardware ray tracing, mesh shaders | Not available | Rules out RT-based Gaussian primitives and RT volume path tracing |
| texture-compression-bc-sliced-3d | Optional | BC-compressed static noise volumes only |

## 4. WebGPU Ecosystem and Techniques

### 4.1 Existing demos and projects (verified to exist; performance mostly unpublished)

- **three.js `webgpu_volume_fire`:** semi-Lagrangian plus curl noise, buoyancy, Jacobi, ray march with denoise and bloom (threejs.org/examples/webgpu_volume_fire.html).\[10\]
- **three.js `webgpu_volume_lighting`:** volumetric lighting compatible with native lights and shadows via a post pass with denoise.\[47\]
- **nitodeco/webgpu-smoke:** MAC grid, MacCormack, multigrid, vorticity confinement, Henyey-Greenstein single scattering, half-res light volume, temperature incandescence, timestamp-query timings, runs in a worker on OffscreenCanvas.\[33\] This is the closest public starting point.
- **AleksandrRogachev94/flowlab:** WGSL solver validated kernel by kernel against a CPU float64 reference.\[48\] A good testing pattern.
- **olliep24/firesim (Rust/wgpu, also WASM):** 128³ grid, 64-step ray march.\[9\]
- **bandinopla/threejs-easyfire:** TSL module, MacCormack option, separate physics (80³) and render (100³) resolutions.\[45\]
- **Dracarys (alan-araya):** three.js WebGPU compute fire with Planck LUT and temporal filter.\[22\]
- **jeantimex/fluid:** SPH and PIC/FLIP in WebGPU with ray-march and screen-space renderers.\[49\] Liquids, not gas.
- **WSCG 2025, Rašeta et al.:** a WebGPU volumetric explosion using ray marching, a transfer function, noise and bloom on Blender-generated data.\[50\]\[51\]
- I did not verify Babylon.js, PlayCanvas or Orillusion volumetric smoke features, or Unreal or Unity WebGPU export behaviour for volumes. Unity documents a WebGPU device-filter system;\[52\] Unreal has no official WebGPU target that I found.

### 4.2 Ray marching patterns in WGSL

- **Dispatch:** one compute invocation per half-resolution pixel, 8x8 workgroups. Write premultiplied in-scatter and transmittance to rgba16float.
- **Empty-space skipping:** a 1/8-resolution max-density mip, or an SDF as in Nubis³ (step = max(sdf, ...), reported to cut scene cost from 6.1 to 2.2 ms and from 8.2 to 4.0 ms on console).\[21\] Clip rays to the union of active grid AABBs and puff bounds first.
- **Steps:** adaptive step size growing with distance and shrinking in emissive regions. Blue-noise (spatiotemporal) start-offset jitter. Early exit at transmittance below 0.01.
- **Temporal:** reproject the previous result with camera-only motion. The neural-vfx authors note that "fluid velocity is not image motion (use camera-only reprojection)".\[53\] Clamp history in YCoCg neighbourhood space, blend about 5 to 10% new per frame, and reset on disocclusion. Store the depth of 50% transmittance for reprojection.
- **Upsampling:** depth-aware (bilateral) upsample to full resolution against scene depth, then TAA. Treat the emissive core separately at full resolution if aliasing appears, since it is small and very bright.

### 4.3 Memory and bandwidth

- fp16 everywhere except pressure (r32float).
- Pack density channels (steam, soot) and temperature and fuel into one rgba16float texture, and velocity into another (rgba16float with w spare, or MAC faces in three r16float textures).
- Lighting volumes at 1/2 to 1/4 the simulation resolution.
- Brick atlas and page table only if the trail clipmap exceeds about 256 MB (estimate).

## 5. Recommendation

### 5.1 Candidate architectures

| Architecture | Fire-lit fidelity | WebGPU performance | Complexity | Scales over climb | Controllability | Robustness |
|---|---|---|---|---|---|---|
| A. Flipbook particles with six-way lightmaps and emissive (baked in EmberGen or Houdini) | Low to medium: no true internal fire lighting | Excellent | Low | Good (just more particles) | High (artist-baked) | Excellent |
| B. Single large dense grid, ray-marched | Medium to high near pad | Poor at useful resolution: a 2 km domain at 2 m voxels is impossible | Low to medium | Poor | Medium | Good |
| C. **Nested pad grids + rocket-following grid + puff trail, shared lighting volumes (recommended)** | High | Good (est. 8 to 12 ms on a mid-high desktop GPU) | High | Good | Medium to high (emitters, curves, LUTs) | Good with quality tiers |
| D. Full sparse-brick solver (Flow-style) on WebGPU | High | Unknown; atomics and allocation are heavy without published WGSL precedent | Very high | Excellent | Medium | Risky |
| E. Precomputed VDB sequence streamed as bricks, lit at runtime (Unreal HV style) | High for one fixed launch | Good, but bandwidth-bound | Medium | Good (authored offline) | High offline, low at runtime | Download size is the risk |

**Pick: C, with A as the far-field and low-end fallback, and E as an optional offline-authored "hero shot" mode.** C is the only option that lets the moving engine plume relight a simulated, wind-responsive cloud across the whole climb within a browser budget. Its parts are individually proven in public WebGPU or game work. D is the long-term ideal but has no WebGPU precedent. B cannot span 2 km. A cannot do the defining effect, the cloud glowing orange from inside.

### 5.2 Pipeline outline

1. **Emitters (per frame):** five engine plumes as analytic emissive SDF cones with noise (not simulated). They inject fuel, soot, temperature and velocity into the trench grid when the rocket is low, and into the rocket grid always. Deluge water becomes a steam source where hot exhaust meets wet surfaces (trench walls, deck).
2. **Simulation (compute):**
   - Pad grid L0: 128 x 64 x 128 at about 2 m spacing (256 x 128 x 256 m).
   - Pad grid L1: 96 x 96 x 96 at about 16 m spacing (about 1.5 km), coupled one-way from L0 via boundary injection and density downsampling.
   - Rocket grid: 64 x 128 x 64 at about 1 to 4 m spacing, scaled with altitude and scrolled.
   - Each step: advect (MacCormack), combustion, buoyancy, vorticity confinement, multigrid pressure (2 V-cycles, warm start).
   - L1 can step at half rate.
3. **Trail puffs:** spawn from the rocket grid's trailing face. Advect by wind profile plus curl noise, grow radius with age, decay density, and cool temperature. Voxelize into a camera-centred clipmap (2 levels of 128³) each frame.
4. **Lighting volumes (world space, low res):**
   - Sun transmittance volume (64³ per region, updated round-robin).
   - Fire light volume: K = 3 to 6 virtual lights, transmittance marched through density mips, storing irradiance.
   - Optional LPV-style diffusion pass (4 to 8 iterations) for the inner glow.
   - Sky ambient as a height-based term with an octave boost.
5. **Ray march:** half resolution, one pass over all volumes. Per sample: extinction from steam and soot; in-scatter from sun, fire and ambient with dual-lobe HG and 3 Wrenninge octaves; emission from the blackbody LUT times soot and temperature.
6. **Reconstruction:** temporal accumulation, bilateral upsample against scene depth, TAA.
7. **Post:** physically scaled exposure, bloom (several mips), filmic tone map, optional lens glare on the engine core.

### 5.3 Memory and time budgets (estimates)

| Component | Memory (est.) | GPU time at 1080p, RTX 3070-class (est.) |
|---|---|---|
| Pad L0 (128x64x128): 2 rgba16f fields ping-pong, pressure r32f, multigrid | ~40 MB | 1.5 to 2.5 ms |
| Pad L1 (96³) at half rate | ~30 MB | 0.5 to 1 ms |
| Rocket grid (64x128x64) | ~20 MB | 0.8 to 1.5 ms |
| Puffs (≤ 10k) + clipmap voxelization | ~35 MB | 0.5 to 1 ms |
| Lighting volumes | ~15 MB | 0.5 to 1.5 ms |
| Half-res ray march | ~10 MB | 2 to 4 ms |
| Temporal, upsample, post | ~30 MB | 0.8 to 1.2 ms |
| **Total** | **~180 MB** | **~7 to 13 ms** |

These are engineering estimates, not measurements. As an external anchor, the StraySpark Studio blog ("Niagara Fluids for Gameplay: Beyond VFX in 2026") lists Unreal Niagara Fluids 3D smoke at 1.8 ms for 64³ and 5.5 ms for 128³, in a PS5 budget context rather than desktop; that is secondary and unverified. Intel and Apple integrated GPUs will likely need half the grid resolution and quarter-resolution marching.

### 5.4 Build order

1. **M0: lighting testbed.** Load a static VDB (exported from EmberGen or Houdini, converted to a raw 3D texture) and build the ray marcher, blackbody LUT, sun shadow volume, fire virtual lights, Wrenninge octaves, tone mapping and bloom. This validates the look before any simulation work.
2. **M1: pad grid L0.** Start from nitodeco/webgpu-smoke's structure: MacCormack, multigrid, buoyancy, vorticity. Add steam and soot channels and combustion. Validate against a CPU reference, following flowlab's pattern.
3. **M2: temporal half-res pipeline** with timestamp-query-driven quality scaling.
4. **M3: rocket-following grid and scrolling,** with the handoff to puffs.
5. **M4: L1 ground cloud cascade,** wind profile, and the ~2 km stabilization behaviour, tuned against Apollo footage and TM X-2935.
6. **M5: far-field fallback** with six-way flipbooks for very distant views and low-end GPUs.
7. **M6: polish.** Transonic condensation collar (a short-lived procedural shell near Mach 1), high-altitude plume expansion, LPV inner glow, ice-shedding particles.

### 5.5 Failure modes and risks

- **Grid seams** between L0, L1 and the rocket grid. Mitigate by overlapping and blending density in the march, never hard-switching.
- **Scrolling artifacts** (popping detail) in the rocket grid. Mitigate with integer-voxel scrolling and advected noise.
- **Light leaking and banding** from low-res fire volumes. Mitigate with trilinear sampling plus jitter, and keep one per-sample shadow tap toward the nearest light when quality allows.
- **Temporal ghosting** on fast plume motion. Use camera-only reprojection with tight clamping and reduced history weight in emissive regions.
- **fp16 overflow** of emission radiance. Pre-expose the emissive term into a relative exposure space.
- **Device limits:** request limits explicitly and test on the 128 MiB default path.
- **Unsolved problem:** there is no published, validated method for real-time multiple scattering from a moving emissive volume through a moving, multi-domain sparse medium on WebGPU. The virtual-light-plus-octaves design is a plausible approximation, not a known-correct one. Validate it against offline path-traced frames (Mitsuba or Blender Cycles) of the same density data.

### 5.6 What to read first

- Hillaire, "Physically Based and Unified Volumetric Rendering in Frostbite", SIGGRAPH 2015 Advances, and "Physically Based Sky, Atmosphere and Cloud Rendering in Frostbite", SIGGRAPH 2016 course.
- Hillaire, SIGGRAPH 2020 Physically Based Shading course slides (blog.selfshadow.com).
- Wrenninge, Kulla and Lundqvist, "Oz: The Great and Volumetric", SIGGRAPH 2013 Talks.\[27\]
- Wronski, "Volumetric Fog", SIGGRAPH 2014 Advances (advances.realtimerendering.com/s2014).
- Schneider, "Nubis³", SIGGRAPH 2023 Advances (advances.realtimerendering.com/s2023), plus the Nubis Voxel Cloud Pack.\[2\]\[54\]
- Kovalovs, "Volumetric Effects of The Last of Us Part Two", SIGGRAPH 2020 Talks.
- Billeter, Sintorn and Assarsson, "Real-time multiple scattering using light propagation volumes", I3D 2012.
- NVIDIA Flow documentation (nvidia-omniverse.github.io/PhysX/flow) for sparse block and combustion design.\[55\]
- Unreal Heterogeneous Volumes and SVT documentation (dev.epicgames.com).\[56\]
- Condor et al., "Don't Splat your Gaussians", ACM TOG 2025 (arXiv 2405.15425), for the primitive-based alternative.
- Code: github.com/nitodeco/webgpu-smoke, threejs.org/examples/webgpu_volume_fire.html, github.com/AleksandrRogachev94/flowlab.
- Phenomenology: NASA TM X-2935 (NTRS 19730024594), the Apollo 11 press kit, the KSC LC-39 fact sheet, and NASA TN D-3612.

## Caveats

- Performance numbers without a named source are estimates. Public WebGPU smoke demos rarely publish timings, so no browser benchmark directly validates the budget table.
- Some Saturn V figures come from transcriptions or snippets (the Apollo 6 flow-separation quote via a blog, some press-kit wording via OCR) and should be checked against the original PDFs. Deluge flow rates conflict across NASA sources.
- Nubis³ timings are reported secondhand. The Niagara timings come from the StraySpark Studio blog and refer to a PS5 budget.
- Neural and radiance-cascade claims from recent arXiv papers and GitHub repositories (2025 to 2026) are not independently replicated.
- Babylon.js, PlayCanvas, Orillusion and 3DGS WebGPU renderers were not evaluated in depth.

## Sources

1. [Heterogeneous Volumes in Unreal Engine](https://dev.epicgames.com/documentation/unreal-engine/heterogeneous-volumes-in-unreal-engine?lang=en-US)
2. [SIGGRAPH 2023 Advances in Real-Time Rendering in Games course](https://advances.realtimerendering.com/s2023/index.html)
3. [Realistic smoke lighting with six-way lighting](https://docs.unity3d.com/Packages/com.unity.visualeffectgraph@17.2/manual/six-way-lighting.html)
4. [Sebastien Hillaire Epic Games SIGGRAPH 2020 - Physically Based Shading in](https://blog.selfshadow.com/publications/s2020-shading-course/hillaire/s2020_pbs_hillaire_slides.pdf)
5. [EmberGen 2 gives smoke room to wander](https://digitalproduction.com/2026/12/01/embergen-2-alpha-sparse-smoke-simulation/)
6. [Real-time Neural Six-way Lightmaps](https://arxiv.org/pdf/2604.03748)
7. [Apollo 11 Press Kit - 06/26/69 - For the Apollo Lunar Surface Journal](https://apollojournals.org/alsj/a11/Apollo11_Press-Kit_restored.pdf)
8. [Talk:Saturn V/Archive 1](https://en.wikipedia.org/wiki/Talk:Saturn_V/Archive_1)
9. [GitHub - olliep24/firesim: 3D fire simulation built entirely on the GPU using rust and wgpu. · GitHub](https://github.com/olliep24/firesim)
10. [three.js webgpu - volumetric fire simulation](https://threejs.org/examples/webgpu_volume_fire.html)
11. [\[VFX Graph\] Introducing six-way lighting for smoke, dust, and clouds VFX - Graphics / Visual Effects - Unity Discussions](https://discussions.unity.com/t/vfx-graph-introducing-six-way-lighting-for-smoke-dust-and-clouds-vfx/906564)
12. [Generalized non-exponential Gaussian splatting](https://arxiv.org/pdf/2603.02887)
13. [Don’t Splat your Gaussians: Volumetric Ray-Traced Primitives for Modeling and](https://arcanous98.github.io/assets/data/papers/Gaussian_tracing_meta_TOG.pdf)
14. [Don’t Splat your Gaussians: Volumetric Ray-Traced Primitives for Modeling and](https://arxiv.org/pdf/2405.15425)
15. [GSCache: Real-Time Radiance Caching for Volume Path Tracing using 3D Gaussian Splatting](https://arxiv.org/pdf/2507.19718)
16. [Volumetric clouds and weather effects in modern games](https://app.cinevva.com/blog/2026-05-04-volumetric-clouds-and-weather)
17. [Volumetric ground fog without the sprite wall · Cyrus Sarkosh](https://csarko.sh/research/ground-fog-without-the-wall)
18. [Shadowing newly revealed froxels without a… · Traverse](https://traverse.nl/blog/shadowing-newly-revealed-froxels)
19. [Volumetric Effects of The Last of Us: Part Two Artem Kovalovs Naughty Dog, LLC](https://dl.acm.org/doi/pdf/10.1145/3388767.3407393)
20. [Volumetric lighting in WebGPU - Showcase - three.js forum](https://discourse.threejs.org/t/volumetric-lighting-in-webgpu/87959)
21. [Cloud rendering: survey of recent techniques and what to apply · Issue #50 · sf624/sky · GitHub](https://github.com/sf624/sky/issues/50)
22. [GitHub - alan-araya/ai.fable5\_2.fire-simulation: Real-time 3D fire simulation in the browser: three.js + WebGPU compute, volumetric raymarching and blackbody color. Built with Claude Fable 5.2. · GitHub](https://github.com/alan-araya/ai.fable5_2.fire-simulation)
23. [F-1 Rocket Engine Gas Generator](http://heroicrelics.org/info/f-1/f-1-gas-generator.html)
24. [GB R-3896-1 TECHNICAL MANUAL ENGINE DATA F·l ROCKET ENGINE](<https://ia801401.us.archive.org/18/items/r-3896-1-technical-manual-engine-data-f-1-rocket-engine-31-mar-1967/R3896-1_(Technical_Manual-Engine_Data)_F-1_Rocket_Engine_31_Mar_1967.pdf>)
25. [\[R13.4 / R13.3\] Volumetric clouds v2 (Nubis), aerial perspective and froxel fog by tomerab1 · Pull Request #145 · quat3d/quat-3d · GitHub](https://github.com/quat3d/quat-3d/pull/145)
26. [Rendering Planetwide Volumetric Clouds in Skybolt](https://prograda.com/2021/07/28/rendering-planetwide-volumetric-clouds-in-skybolt/)
27. [Oz: The Great and Volumetric Magnus Wrenninge Sony Pictures Imageworks](https://fpsunflower.github.io/ckulla/data/oz_volumes.pdf)
28. [(PDF) Real-time multiple scattering using light propagation volumes](https://www.researchgate.net/publication/254007693_Real-time_multiple_scattering_using_light_propagation_volumes)
29. [Split Radiance Cascades: Real-Time Global Illumination via Sparse Radiance Probes](https://arxiv.org/pdf/2607.20384)
30. [GitHub - n1khy/radiance-cascades-wgsl: ⚡ Real-Time Radiance Cascades Global Illumination & Infinite-Bounce Light Transport Engine in WebGPU / WGSL · GitHub](https://github.com/n1khy/radiance-cascades-wgsl)
31. [RCPG: Real-Time Product Path Guiding Using Radiance Cascades](https://dl.acm.org/doi/10.1145/3840291)
32. [ByroRedux/docs/engine/skyal.md at main · matiaszanolli/ByroRedux · GitHub](https://github.com/matiaszanolli/ByroRedux/blob/main/docs/engine/skyal.md)
33. [GitHub - nitodeco/webgpu-smoke: WebGPU smoke simulation. · GitHub](https://github.com/nitodeco/webgpu-smoke)
34. [Engine Cooling](https://everydayastronaut.com/engine-cooling-methodes/)
35. [DVIDS - Images - Saturn V Vehicle for Apollo 4 at the Launch Complex 39A at the Kennedy Space Center](https://www.dvidshub.net/image/845459/saturn-v-vehicle-apollo-4-launch-complex-39a-kennedy-space-center)
36. [Apollo 11 Press Kit - 06/26/69](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_PressKit.pdf)
37. [Apollo 11 press kit — release 69-83k — sunday july 6 1969 cover press kit apollo 11 - Документ](https://textarchive.ru/c-2435135-pall.html)
38. [Launch Complex 39, Pads A and B S ince the late 1960s, Pads A and B at Kennedy](https://www3.nasa.gov/centers/kennedy/pdf/168440main_LC39-06.pdf)
39. [N - A S A T E C H N I C A L M E M O R A N D U M A N ANALYTICAL ANALYSIS](https://ntrs.nasa.gov/api/citations/19730024594/downloads/19730024594.pdf)
40. [Natlona! keronautcs and Sy\>ace Adrnln\~srralion Lyndon B. Johnson Space Center](https://ntrs.nasa.gov/api/citations/19850002149/downloads/19850002149.pdf)
41. [URN MPR-SAT-FE-69-4](https://klabs.org/history/history_docs/jsc_t/apollo_09_saturn_v.pdf)
42. [N A S A TECHNICAL NOTE N ro - T n z c k NASA c , 1 L-- TN D-3612 J](https://ntrs.nasa.gov/api/citations/19660026835/downloads/19660026835.pdf)
43. [E£-,'.-'SF'C.'-177''v CASE FILE COPY SPACE VEHICLE ENGINE AND HEAT SHIELD](https://sti-public.s3.us-gov-west-1.amazonaws.com/19740021099/19740021099.pdf?AWSAccessKeyId=AKIASEVSKC455OUWOA4Z&Expires=1796405374&Signature=1XvQIIgIOhv91M0MfyjR4nkQdSc%3D)
44. [Growing Up With Spaceflight](https://gwsbooks.blogspot.com/2015/04/saturn-v-s-ic-flow-separation-questions.html)
45. [GitHub - bandinopla/threejs-easyfire: Create fire in threejs that support colliders the easy way · GitHub](https://github.com/bandinopla/threejs-easyfire)
46. [Omniverse™ Flow Settings — Omniverse Extensions](https://docs-prod.omniverse.nvidia.com/extensions/latest/ext_fluid-dynamics/settings.html)
47. [three.js webgpu - volumetric lighting](https://threejs.org/examples/webgpu_volume_lighting)
48. [GitHub - AleksandrRogachev94/flowlab: Real-time incompressible fluid & smoke simulation on WebGPU, with a CPU reference and interactive scenes — vortex streets, thermal plumes, turbulence grids, live in the browser · GitHub](https://github.com/AleksandrRogachev94/flowlab)
49. [GitHub - jeantimex/fluid: WebGPU fluid simulation using Smoothed Particle Hydrodynamics (SPH) and PIC/FLIP methods. · GitHub](https://github.com/jeantimex/fluid)
50. [(PDF) Real-time volumetric explosion special effects for games](https://www.researchgate.net/publication/394136738_Real-time_volumetric_explosion_special_effects_for_games)
51. [Real-time volumetric explosion special effects for games Marta Rašeta, Žiga](https://naos-be.zcu.cz/server/api/core/bitstreams/91e7b19f-f560-44ea-8f2b-35339109c271/content)
52. [WebGPU Device Filter features and limits • Unity Editor • Unity Docs](https://docs.unity.com/en-us/engine/6000.6/manual/platform-specific/webgl/develop/graphics/web-gpu/webgpu-device-filter-asset/limits-features)
53. [GitHub - JohnRiceML/neural-vfx: Real-time neural smoke and fire: low-res GPU solver plus learned detail (2D demo, 3D sandbox) · GitHub](https://github.com/JohnRiceML/neural-vfx)
54. [Andrew Schneider 📦🌩️ on X: "Here is the link to the Nubis Voxel Cloud Pack: https://t.co/AKrCzO5TcM This contains two Nubis Voxel Cloud NVDF's as well as the Voxel Cloud Noise Generator and the 3D Texture itself. Formats: TGA slices and VDB archives. #rtradvances #SIGGRAPH2023 @Guerrilla" / X](https://x.com/vonschneidz/status/1689051134596718593)
55. [omni.flowsdk: NVIDIA Flow Documentation — omni.flowsdk 105.1.1 documentation](https://nvidia-omniverse.github.io/PhysX/flow/index.html)
56. [Heterogeneous Volumes in Unreal Engine](https://dev.epicgames.com/documentation/en-us/unreal-engine/heterogeneous-volumes-in-unreal-engine)
