# Eagle’s last forty feet

**16 December 2026 · Flight, soil, lighting and camera audit**

In **Final descent**, select **Tracking** and leave the view centred. At a pad clearance of 12.2 m the camera looks down Eagle’s length, with two sides, the footpads and a widening fan of soil in view. In **Cabin**, rocks remain visible through streaks moving away from the spacecraft. The jet and soil solver receive the same flight data in both views.

After cutoff, compare the ground between the legs with the area beyond the footpads. [Persistent scouring and deposition](scour.md) covers what remains after the sheet clears, the probe grooves, and the supported limits on soil depth.

## 1. What the flight data show

| Observation | Implication for the simulation |
|---|---|
| [NASA TP-2006-213726, p. 4](https://apollojournals.org/alsj/TP-2006-213726.pdf#page=12) identifies the first signs on the Apollo 11 sequence photographs near 120 ft. [Mission report §§4.10, 11.1 and 11.2.1](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf) place crew recognition near 100 ft. | Start with very weak optical depth approaching 36.6 m. The crew notice the effect later, near 30 m. |
| The [surface journal at 102:45:17](https://apollojournals.org/alsj/a11/a11.landing.html#1024517) gives a forty-foot altitude call, a descent rate of 2½ ft/s and an explicit dust report. In debriefing the commander described difficulty judging sideways drift. | The guided case crosses **12.192 m at 102:45:18.317**, about 1.3 s later. The predicted sink speed of 0.625 m/s is 0.137 m/s lower. The radio altitude and the first shoe’s geometric clearance need not coincide exactly. |
| [Immer, Lane, Metzger and Clements, §§2.3–2.4 and table 1](https://arxiv.org/pdf/2104.07669#page=6) infer an Apollo 11 sheet angle of 2.6° from shadow elongation and estimate concentrations of roughly $10^8$ to $10^{13}$ particles/m³ across observations from Apollo 11 and 16. | Use 2.6° as an effective upper trajectory angle. A grain moving 5 m radially can rise at most 0.227 m under that assumption, before gravity. |
| [Metzger et al., 2011](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2010JE003745) describe shallow sheets and local streaks. The mission report, pp. 11-12 to 11-13, describes little change in topography and visible surface streaks extending about 1 m beyond the engine skirt. | Preserve the measured terrain and discrete rocks. The radial reach of airborne material can greatly exceed the visible etched area. Do not excavate a large crater or leave a hovering cloud. |

The heights above are evidence for the onset of **visibility**. First grain motion is unresolved. Published mass estimates differ substantially. [Lane and Metzger, table 2](https://arxiv.org/pdf/1503.00154#page=13) inferred 2,594 kg for **Apollo 12**. A more recent [energy-diffusion study, table 1](https://arxiv.org/pdf/2403.18584#page=14) fitted **Apollo 16** image data from 32 to 15 m and obtained about 11 to 26 tonnes for the depth-dependent soil models. The surface history, sizes, viewing geometry and optical assumptions all matter. Neither result measures the mass lost at Tranquility Base.

There is a small inconsistency in the [Apollo 12 paper, pp. 12–13](https://arxiv.org/pdf/1503.00154#page=12). The authors give 2,594 kg in the text and about 2,600 kg in table 3. The final column of table 2 sums to 2,682.03 kg. The [independent check](../../scripts/audit-erosion.mjs) uses the times, radii and fluxes from that table. Linear interpolation of both radius and flux gives a cubic function $\pi a^2\dot m$, so a three-point Simpson integral is exact on each interval. Reintegrating the ten intervals gives **2,592.36 kg**, close to the figure in the text. We use the published rounded scale and leave this discrepancy in the evidence record.

## 2. Source and particle motion

The [source calculation](../../src/flight/erosion.ts) starts at the rendered nozzle exit, 0.383 m above the uncompressed support plane. Five fixed-point steps intersect the tilted exhaust axis with the [landing terrain](landing.md#4-contact-and-soil). An analytic inclined-plane test recovers range and normal force. Let $H$ be the range in metres, $\hat d$ the downward unit vector, $\hat n$ the mean terrain normal, and $T$ the live thrust in newtons. The normal force is $N=T\max(0,-\hat d\cdot\hat n)$.

At $N=0$ there is no source. Otherwise define $p=N/(12000\,\mathrm N)$ and $h=\max(0,H-0.383)/\sqrt p$. This scaling estimates the loss of bed stress as the jet expands. The game uses

$$
\dot M = 100p\,e^{-h/17.8}\, S\left(\frac{36.576-h}{36.576-17}\right)\quad\mathrm{kg/s},
\qquad S(u)=3u^2-2u^3,\quad 0\le u\le1
$$

with the argument clamped to $[0,1]$. This envelope is an empirical choice. For example, the products $\pi a^2\dot m$ of inferred erosion area and local flux in the Apollo 12 table are 99 kg/s at 1.83 m, 49 kg/s at 12.8 m and 24 kg/s at 24.4 m. The Apollo 11 reconstruction below has comparable low-altitude throughput and a weaker high-altitude onset. Its integrated throughput cannot determine permanent soil loss or the number of times a grain was mobilised.

The source has a low-flux centre and its cumulative released fraction at radius $r$ is

$$
F(r)=\left(1-e^{-(r/R)^2}\right)^2,\qquad
R=\sqrt{1.57^2+(0.376H)^2}\ \mathrm m .
$$

The length scales are fitted. Thirty-two annuli up to $3R$ resolve 99.975% of the fraction. [Sample 10084](dust-evidence.md) supplies eight sieve fractions, represented by 3.85, 14.14, 30, 63.64, 116.19, 193.65, 353.55 and 707.11 µm. For each bin, lift availability fades across the moving size boundary $10^4(7\sqrt p/H)^{3.53}$ µm. The weights of the lifted population are normalised to one. The [boot solver](../../src/flight/regolith.ts) uses different release energies and an aggregate fraction.

A visual fit to the slope and speed scale in [Lane and Metzger, figures 5 and 6](https://arxiv.org/pdf/1503.00154#page=10) gives the mass-weighted radial speed for diameter $D$ in micrometres,

$$
\bar v(D) = \frac{2000}{8\sqrt D}\sqrt p\,\min\left(1,(3.3/H)^{0.944}\right)\quad\mathrm{m/s}.
$$

The figure and our reading of the printed equation with SI inputs did not reproduce each other directly. The code uses the graphical approximation, the paper’s factor of 1/8, and an assumed square-root thrust correction. Radial speed decreases with release distance. The model maps equal released mass to equal area on the paper’s 0.9 to 8 m calculation interval, $r'=\sqrt{0.9^2+(8^2-0.9^2)F}$. Its relative speed $0.08+0.92e^{(0.9-r')/1.06}$ is normalised back to a mass-weighted mean of one. Kinetic energy uses the **second** moment of this distribution.

For distance $x$ from a release annulus and speed $v$ the flight age is $t=x/v$. The upper trajectory is $z=x\tan(2.6^\circ)-g_M t^2/2$ with $g_M=1.624$ m/s². The surviving weight falls with $z/[x\tan(2.6^\circ)]$ and vanishes at touchdown of the grain. A released population continues moving after engine cutoff. A ring that was emitted too recently to reach a cell contributes only its remaining fraction there. At the field’s 64 m radius the slowest possible surviving transit with this angle is $\sqrt{2(64)\tan(2.6^\circ)/g_M}=1.89$ s.

The source is quasi-steady at the current thrust and position. Travel time retards the angular intensity fluctuations. The final source continues outward on the same clock as the settling landing gear. A cold load of an already parked ship intentionally starts clear. The method omits the detailed history of rapid translations, gas recirculation, cohesion changes, electrostatic forces, collisions and impacts outside the local field.

## 3. From mass to an image

A grain of diameter $d$ in metres and density $\rho_s=3100$ kg/m³ has projected area per mass $A/m=3/(2\rho_s d)$. For the 3.85 µm bin this gives 125.7 m²/kg. The corresponding factor for 707.11 µm is 0.684 m²/kg. The model uses the geometric area of opaque spheres. Angular shape, diffraction and aggregation make the real extinction uncertain.

For each lifted annulus and size bin the vertical optical depth at $r$ is

$$
\tau_i=\frac{\dot M_i}{2\pi r v_i}\frac{3}{2\rho_s d_i}\,f_{\rm airborne}\,f_{\rm cutoff}.
$$

The first factor is the column mass in kg/m² from continuity across a circle. The second gives dimensionless optical depth. The [GPU input](../../src/gpu/erosion.ts) stores 512 columns at 125 mm radial spacing and a height field of 129 × 129 samples at 1.25 m spacing. The moving patch snaps by whole cells, preserving the common samples. A smooth outer fade starts at 46.08 m. Each camera ray stops at the first solid surface or the cylinder’s outer wall.

A vertical kernel with centre $c$ is $K(z,c)=3[1-(z/c-1)^2]/(4c)$ for $0<z<2c$ and zero elsewhere. Integrating it gives one. The full population is a mixture of kernels centred at half the surviving trajectory ceiling. The solver tracks their weighted centre $m$ and centre variance $V$. It approximates the mixture with two kernels centred at $a=m/2$ and $b=m+2V/m$ and caps $2b$ at the 2.6° cone. The upper weight $(m-a)/(b-a)$ preserves the first moment. Before the cone cap, $(m-a)(b-m)=V$ preserves the spread as well. A single symmetric broad kernel would have placed about 17% of the forty-foot column below ground. The two nonnegative layers retain the full optical integral over a flat, unobstructed bed.

The [WebGPU fragment pass](../../src/gpu/erosion.wgsl) integrates both kernels analytically between the near and far intersections. At grazing incidence it uses up to 20 subintervals. A continuous blend joins the two integration orders. A camera inside the material sees a shorter path. Rock, landing gear and cabin occlusion use the actual scene depth, using sample zero at an antialiased edge. The terrain patch approximates local slopes, which can hide some material where rocks protrude or the surface changes abruptly within a cell.

The final transmission follows $e^{-\tau_{\rm ray}}$. In-scattering uses a solar shadow sample, mare bounce, an approximate path from the Sun and two Henyey–Greenstein lobes. [Measurements of lunar grains including sample 10084](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2018JE005567) inform the scattering form. They concern the far ultraviolet. The visible colour, lobe asymmetries of −0.28 and +0.556, relative weights, residual diffuse component, angular streak texture and local tilt enhancement remain visual estimates. The streaks change brightness without changing the source’s mass ledger. There is no calibrated radiance prediction or per-grain multiple-scattering solution.

## 4. Numerical checks

The [repeatable 60 Hz run](../../scripts/audit-erosion.mjs) uses the bundled 2 m landing-site terrain, guided P66, actual flight mass, attitude and throttle. Here $h_{\rm pad}$ is pad clearance, $H$ is nozzle range, $\dot M$ is released mass per second, $\tau_{\rm max}$ is the largest unmodulated optical depth perpendicular to the bed and $r_*$ gives its radius. The last two columns refer to that same ring.

| $h_{\rm pad}$ (m) | $H$ (m) | $\dot M$ (kg/s) | Mean launch speed (m/s) | $\tau_{\rm max}$ | $r_*$ (m) | Column mass (g/m²) | Equivalent peak count (m⁻³) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 36.00 | 36.73 | 0.053 | 8.93 | 0.00080 | 14.81 | 0.0090 | $1.66\times10^9$ |
| 30.48 | 31.23 | 4.23 | 9.04 | 0.061 | 13.94 | 0.788 | $1.19\times10^{11}$ |
| 24.40 | 25.16 | 17.15 | 8.93 | 0.231 | 11.19 | 4.36 | $4.29\times10^{11}$ |
| 12.192 | 13.06 | 49.65 | 12.94 | 0.904 | 7.06 | 32.93 | $1.37\times10^{12}$ |
| 5.49 | 6.36 | 71.12 | 25.36 | 1.638 | 4.44 | 104.74 | $2.25\times10^{12}$ |
| 1.00 | 1.87 | 90.55 | 46.86 | 2.047 | 2.81 | 182.46 | $3.52\times10^{12}$ |
| 0.05 | 0.92 | 95.34 | 46.81 | 2.308 | 2.69 | 205.80 | $4.01\times10^{12}$ |

The concentration check isolates one diameter at a time, divides its optical depth by $\pi d^2/4$, then applies the peak density of the combined two-layer profile. Summing the individual depths reproduces the integrated depth to within $10^{-9}$. These are equivalent sphere counts. The optical mixture uses the same vertical shape for all diameters within each cell. Submicrometre abundance, very coarse grains and clumping could change the count by orders of magnitude. Agreement with the broad photogrammetric range is only a plausibility check.

At forty feet, thrust is 12.13 kN. The two finest bins contribute 72.4% of the normal optical depth at $r_*$. The fitted sheet there has its centre at 33.3 mm, a top at 142 mm and a peak equivalent mass concentration of 1.08 kg/m³, a local solid volume fraction of 0.035%. Normal transmission through the unmodulated column is $e^{-0.904}=0.405$. The mean transit age there is 94.6 ms.

- The first nonzero source appears at **102:44:44.1**. Contact occurs at **102:45:39.8**, after 55.8 s. The integrated throughput is **2.24 tonnes**. This falls 14% below the older Apollo 12 estimate and far below the newer Apollo 16 values. The model adopts the lower family of estimates as a working envelope.
- The integrated sum of scalar grain momenta is **7.95%** of the thrust impulse in that interval, peaking at 37.41% of instantaneous thrust. Radial momenta in opposite directions cancel in a vector sum. Comparison with thrust is a scale check. Grain kinetic energy is **0.254%** of the effective exhaust energy $\int\dot m_{\rm prop}(g_0 I_{sp})^2/2\,dt$, peaking at 1.74%. This ratio has a different denominator from the energy-diffusion study’s erosion efficiency.
- The last active field has peak optical depth 2.319 at 2.56 m radius. After cutoff it falls to 0.488 at 10.69 m in 0.1 s, 0.096 at 19.19 m in 0.4 s and 0.025 at 36.94 m in 0.8 s. By 2 s the entire sampled field is clear. The [tests](../../tests/erosion.test.ts) check each cell’s nonincreasing optical depth after cutoff and numerically integrate the two vertical kernels over 8,192 slices, recovering the depth and mean height within three parts per million on the selected rays.
- A paired camera check used the same scene, exposure and viewing direction, switching only the volume pass. In the 1812 × 1046 cabin image at 2 m the grayscale mean of a terrain patch (533 × 366 at 289,395) changed from 0.361 to 0.433 and its standard deviation from 0.105 to 0.074. In the overhead image at 12.2 m (329 × 403 at 255,314) the mean changed from 0.255 to 0.315 and standard deviation from 0.087 to 0.067. Both patches brighten and lose contrast, as in the [film histogram comparison in figure 4](https://arxiv.org/pdf/2403.18584#page=8). Camera response, scene and flight differ. The comparison checks the direction of the effect.

## 5. Camera and continuity

The [tracking shot](../../src/world/approach.ts) follows actual pad clearance. It moves from 13.6° above horizontal at 41 m to 64.4° at 13.2 m. It holds the steeper angle through 9.73 m, returning to the parked angle by 0.21 m. The sight line aims 2.57 m up Eagle’s axis, 2.33 m on narrow screens. Distance increases from 15.58 to 16.64 m on the narrowest screens. Position, viewing angles and log distance blend with $u^3(10-15u+6u^2)$ for $u$ clamped to $[0,1]$. Both endpoint slopes and curvatures are zero. A pilot who holds altitude pauses the transition. Climbing reverses it.

At 12.2 m the [framing test](../../tests/erosion.test.ts) projects the procedural mesh vertices through the camera. At 0.017 radians pitch and zero bank, Eagle covers **31.72% of width and 65.63% of height** at 1812 × 1046. The corresponding dimensions in the 412 × 898 portrait viewport are **67.23% and 36.68%**. Banking by ±0.1 radians changes width to 31.64–31.84% on desktop and 67.09–67.44% in portrait. Rotating, panning, zooming and selecting another camera leave the thrust axis and ground intersection alone. An additional Hard test takes over the powered descent at 14 m, switches to direct control and applies opposing stick inputs for 180 physics steps.

The [equipment audit](mesa.md) covers the case on the descent stage, its stowed position through touchdown and its release during the first astronaut’s exit. The equipment stays with the ship as camera height changes.

## 6. WebGPU and timing checks

The terrain has its own fragment entry point. The local lunar hardware pass specialises the shared surface shader for the available materials, pruning Earth-only weather, ocean and thermal paths, the Saturn paint and canopy discard. The general path remains available for other scenes, reflections and identification. In a paired offscreen check, each pass drew the same geometry from the same pose with the same reflection faces. A 320 × 200 grid sampled all four HDR channels in eight scenes per profile, 2,048,000 channel comparisons. These included three exterior heights, a cabin view, the MESA release, the field station, flag liner and planted flag. The largest difference in the native check was one binary16 step, 0.0078125 at a bright cabin pixel. This bounds the sampled values only.

The [browser check](../../scripts/check-erosion.mjs) used headless Chrome 159 on Apple M2 with WebGPU Metal. The native run used a 1280 × 832 CSS viewport at pixel ratio 2, a **2560 × 1664 drawing buffer**, High quality with four samples per pixel and audio muted. It measured 180 advancing animation frames at 1× after 42 warm-up frames. Other test browsers were closed for this run.

| View and interval | Frames/s | Median (ms) | 95th percentile (ms) | Queue drain after last frame (ms) |
|---|---:|---:|---:|---:|
| Tracking, 13.532 to 11.643 m | 60.002 | 16.7 | 16.8 | 15.5 |
| Tracking, 4.595 to 2.953 m | 60.002 | 16.7 | 16.7 | 14.8 |
| Cabin, 13.532 to 11.643 m | 60.004 | 16.7 | 16.8 | 10.2 |
| Two suited crew before flag deployment, 217.3 to 220.3 s of EVA play | 60.002 | 16.7 | 16.8 | 15.2 |

Desktop at 1812 × 1046 and touch emulation at 618 × 1347 with one sample per pixel on the latter also held about 60 fps across those intervals. Both reloaded offline during the MESA pull and restored the same deployment pose. The frame intervals include browser scheduling and display pacing. Queue drain measures the outstanding GPU work after the last submission. A prior test of the shader with overlapping browser tests and heavy CPU load gave 31–55 fps. The new timings apply to the stated conditions. Sustained flight on a physical phone, other GPUs and a heavily loaded desktop remain unverified.

To repeat the flight checks, run the following commands from the repository root. Supply the URL of the locally served build with diagnostics available.

```sh
node --import tsx --test tests/{erosion,landing-guide,learn,mesa-release,landing-engineering,seek,spacecraft,gaitTransitions,armature,eva,lunar-save,lunar,flag-kit}.test.ts
node --import tsx scripts/audit-erosion.mjs
SIGHTLINES=1 node scripts/check-erosion.mjs http://127.0.0.1:4196/
node scripts/check-erosion.mjs http://127.0.0.1:4196/ native
node scripts/check-learn.mjs http://127.0.0.1:4196/
```

## 7. What the crew could see

The [crew observations in NASA SP-214, pp. 35–36](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=33) estimate about **75% loss of visibility at touchdown**. The commander needed fixed features to judge drift against fast-moving soil. At liftoff the crew saw separation debris but reported seeing no lunar dust. That last observation leaves open the possibility of ejecta outside their field of view. The simulation draws the ascent engine gas but applies this landing erosion law only during the final descent and its brief cutoff transient. It does not track separate fragments of the spacecraft.

The guide’s **Dust in the landing plume** page uses the [same ray integration](../../src/gpu/erosion.wgsl) as the flight view. The [off-axis inspection pass](../../src/gpu/picker.ts) draws 13 × 13 samples on demand, using scene depth, the uploaded terrain patch, both height kernels and the same angular streaks. The selected sightline reports $100e^{-\tau_{\rm ray}}$ percent direct light. If attenuation falls below 18%, the underlying surface stays selectable. This threshold aids selection. The flight image uses the full continuous integral. At a foreground panel or strut the integration ends at its visible surface. The [ring readings](../../src/learn/ejecta.ts) recompute the unmodulated vertical maximum and mass using each bin’s area per kilogram.

For a comparison through the commander’s window, we paused the guided trajectory in the desktop guide and sampled two overlapping 9 × 8 grids in normalised viewport coordinates. Both use $u=0.1+0.038i$ from the left. The upper grid uses $v=0.245+0.061j$ from the top and the lower grid starts at 0.400. Here $0\le i<9$, $0\le j<8$. The upper grid has 72 lines reaching the bed. Six of the lower grid’s lines meet a stick or glove and are omitted. For rays picking bare terrain or rocks we bound transmission between 82 and 100%.

| Pad clearance (m) | Mean direct transmission, upper grid | Mean direct transmission, lower grid |
|---:|---:|---:|
| 34 | 82–100% | 82–100% |
| 12.2 | 81.8–99.0% | 80.2–94.9% |
| 2 | 54.5–58.2% | 46.1–46.4% |
| 0.1 | 39.2–41.4% | 28.5% |

At 0.1 m, 0.18 s before contact, the lower grid loses 71.5% of direct light. The higher lines lose about 59–61%. They reach more distant soil where the ring thins. These samples put the crew’s estimate in context. Perceived ground visibility also depends on scattered light, contrast, exposure, visual adaptation, head position and choice of landmarks. There was no onboard measurement of the transmission through these particular rays.

The [landing guide tests](../../tests/landing-guide.test.ts) check the ring values at forty feet, zero new mass after cutoff, the absence of persistent haze and selection of the different engine families. The browser check selects both the main descent plume on approach and the ascent plume three seconds after ignition. It verifies that the flight state and checkpoint remain unchanged during inspection, including offline on a touch viewport. The photograph [AS11-40-5918](https://apollojournals.org/alsj/a11/images11.html#5918) is the [NASA archive scan](https://apollojournals.org/alsj/a11/AS11-40-5918.jpg), stored locally without editing.

The [broader offline inspection test](../../scripts/check-learn.mjs) also forces the terrain worker to deliver a replacement while the inspection view still displays its predecessor. The earlier code destroyed the displayed mesh immediately, which could produce a WebGPU validation error on a selection during that interval. [Frame.reset](../../src/gpu/geometry.ts) now releases the displaced buffers when it discards the old draw list. The forced swap checks the previous frame’s actual hit before reading the new surface.

## Looking through the window on 21 December

In `a1ecd54`, the clear layers of Eagle’s windows no longer intercept Learn selections. The etched scale remains a separate mesh. [The cockpit check](window-dust.jpg) found the moving dust beyond the glass at 12.2 and 5 m, then bare soil after the dust settled. At 5 m the selected ray had an optical depth of 0.422 on the desktop and 0.555 in portrait. Different views sample different parts of the ring. The console and both firing engines remained selectable. The run did not specifically target an etched line.

A comparison also found a lighting difference between the two lunar ground shaders. Both paths now call the same function for near soil, including the shadows and the relief on small stones. All eight scenes in three viewport configurations agreed to within one step of the half-precision colour buffer.

The [headless rehearsal](../../scripts/check-erosion.mjs) now allows 420 mission seconds for the flag after the changes to the pilot’s descent, the TV panorama and the collector. The flag frame arrived at about 344 s. The manual bank check now moves the roll axis and measured 1.143°. The 0.4° minimum is unchanged.

The 1,812 × 1,046 desktop, 412 × 898 touch viewport at 1.5× and 1,280 × 832 desktop at 2× all restored the same offline checkpoint, 17.6 seconds after hatch release. TypeScript and 40 focused tests passed.

## Engine cutoff during Present on 21 December

[Start just before contact](http://127.0.0.1:4197/?present&t=102:45:32). Watch the ground between and then beyond the four footpads. [NASA’s notes on the 16 mm landing film](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/video11.html) describe the visible dust clearing within seconds of touchdown. The loss of contrast close to Eagle ends quickly. Material already launched continues moving outwards. Scoured ground and deposited dust remain.

A headless Chrome run started in Final descent at 174 m and kept tracking through engine cutoff. The peak of the airborne dust profile moved from 2.56 m to 8.69 m at 0.15 s, 15.44 m at 0.32 s and 39.69 m at 0.87 s. A weak signal remained at 1.55 s. By the 2.28 s sample, all columns in the 64 m field were clear. These times use the effect’s own clock. Present accelerates mission time after landing. The calculated distances and times describe this run, and the film constrains the visible duration. No extra haze was added.

Three legs carry surface contact probes. The forward leg with the ladder has a bare pad. See the [Apollo 11 press kit, p. 97](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=101) and the [three simulated probe paths](scour.md).
