# How much lunar soil can a boot throw?

An Apollo 11 scuff produced a brief fan with a moving front. The astronauts saw much of it arrive together, the sides a little sooner. Some fine material stayed on their boots. The film and returned samples support those observations. **No Apollo 11 mass per step, measured velocity distribution or in-flight concentration was found.** The worked values below are estimates for evaluating a simulation. A slow placement, a scrape and a deliberate kick require different inputs.

Run `node --import tsx scripts/audit-dust-evidence.mjs` for the [independent calculations](../../scripts/audit-dust-evidence.mjs). These use the walking solver and lunar gravity but do not import particle generation, lighting or rendering code. The examples describe the possible scale of an event. The [surface audit](surface.md#2-surface-motion-boot-contact-and-dust) describes the game.

## 1. What the crew and cameras establish

- The [Apollo 11 preliminary science report, crew observations](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=35) and [soil mechanics team](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=93) describe a ballistic spray with a strong dependence on the angle of contact. Little remained floating between the boot and the front. The [surface journal at 110:20:06](https://apollojournals.org/alsj/a11/a11.mobility.html#1102006) adds that the sides fell short. A gap in the [geologic transcript](https://pubs.usgs.gov/of/1970/0287/report.pdf#page=69) leaves the distance ambiguous.
- In the [LM camera sequence of the scuff experiment](https://apollojournals.org/alsj/a11/a11f.1101839.mov), the pilot changes direction repeatedly. One kick need not resemble the next. The [video library](https://apollojournals.org/alsj/a11/video11.html) states that the camera ran at **one frame per second** during this part of the EVA. Extra frames in a transfer cannot recover the intervening motion.
- The [mission report, pp. 11-7 to 11-8](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=204) describes roughly 3–30 mm sinkage, sharp walls, cracks beyond the print and fine material adhering to the boots. [Page 11-10](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=207) reports darkening where fines were disturbed or redeposited. At small phase angles smooth compacted prints could look brighter. A permanent dark stain would miss part of that effect.

### A repeatable contrast check

The [contingency collection film](https://apollojournals.org/alsj/a11/a11contingency16mm.mp4) shows a useful sideways scuff about 75.5 s into the clip. In the 320 × 270 transfer, a bright boot at about (162, 160) has a dark curved feature extending roughly 25–32 pixels to the right. For a rough sense of scale, this spans about two or three apparent boot widths. A nearby part of the ground changes little.

| Clip time, s | Outer edge, 8 × 8 at (184,154) | Broader patch, 18 × 12 at (172,152) | Control, 18 × 12 at (208,148) |
|---:|---:|---:|---:|
| 73.50 | 91.64 | 84.65 | 85.42 |
| 74.50 | 93.59 | 86.23 | 87.09 |
| 75.50 | 69.13 | 77.17 | 84.72 |
| 76.50 | 83.38 | 82.96 | 85.56 |

These are encoded luma means from FFmpeg 7.1.1. Coordinates start at the upper left. To reproduce one column after downloading the linked clip, use this command and take the first reported value. The source SHA-256 begins `cacc2f887344a5a66a`.

~~~sh
ffmpeg -loglevel error -ss 75.50 -i a11contingency16mm.mp4 \
  -vf 'crop=8:8:184:154,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-' \
  -frames:v 1 -f null -
~~~

The edge changes by about 26% from the preceding frame, the broader patch by 11% and the control by 3%. This supports a short-lived high-contrast edge. The values include shadow, underlying roughness, exposure, compression and frame registration error. Neither this difference nor the apparent pixel span determines optical depth, launch angle, velocity or mass. A scuff lasting half a second can be missed entirely.

## 2. What is in the spray?

[Sample 10084](https://www.lpi.usra.edu/lunar/samples/atlas/compendium/10084.pdf#page=1) came from loose soil used to pack the rock box. Its definition already excludes the portion retained by a 1 mm sieve. The [Basu, Wentworth and McKay measurement](https://www.lpi.usra.edu/meetings/lpsc2000/pdf/1306.pdf#page=1) of a 0.99 g portion gives the following bins by recovered mass.

| Diameter, μm | Below 10 | 10–20 | 20–45 | 45–90 | 90–150 | 150–250 | 250–500 | 500–1,000 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Mass, % | 14.2 | 11.9 | 19.9 | 19.8 | 12.1 | 8.1 | 7.7 | 6.3 |
| Optical representative, μm | 3.85–4.33 | 14.1 | 30.0 | 63.6 | 116 | 194 | 354 | 707 |

The [compendium figure 6](https://www.lpi.usra.edu/lunar/samples/atlas/compendium/10084.pdf#page=2) gives a mean around 51 μm. The first measurement above has 46.0% by mass below 45 μm and 65.8% below 90 μm. Other splits and sieve methods in the same paper give only 6.7% and 9.2% below 10 μm. The sampled distribution need not survive adhesion, sorting, impact or the breakup of clods during flight. Millimetre fragments and larger aggregates require a separate population.

[SLS-SPEC-159 Rev I, table 3.4.2.2.3.1-1](https://ntrs.nasa.gov/api/citations/20210024522/downloads/SLS-SPEC-159%20Cross-Program%20Design%20Specification%20for%20Natural%20Environments%20%28DSNE%29%20REVISION%20I.pdf#page=237) reports a cumulative quantity distribution **within the fine pan**. Treating those percentages as a second mass distribution would greatly overstate the smallest particles. Difference consecutive percentages to get number fractions $n_i$. For diameter $d_i$ in metres and common solid density $\rho_s$,

$$
d_{32}=\frac{\sum_i n_i d_i^3}{\sum_i n_i d_i^2},
\qquad
\frac{A_{\rm projected}}{m}=\frac{3}{2\rho_s d_{32}} .
$$

For the larger sieve bins use the geometric midpoint of each interval. For the fine pan the audit compares geometric midpoints with upper bounds, retaining the two rounded 0.04 μm entries. For the mixture, reciprocal $d_{32}$ is the **mass-weighted** mean of reciprocal bin diameters. The [core particle measurement](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=106), 49.12 g in 15.75 cm³, supports $\rho_s\approx3{,}100$ kg/m³.

| Spherical, fully dispersed approximation | Fine upper bounds | Fine midpoints |
|---|---:|---:|
| Overall $d_{32}$ | 18.98 μm | 17.59 μm |
| Projected area per kilogram | 25.50 m²/kg | 27.51 m²/kg |
| Fraction of area below 10 μm | 62.2% | 65.0% |
| Implied total grains per milligram | 22 million | 32 million |

These are sensitivity calculations. The tiny count bins, irregular shapes and aggregate survival dominate uncertainty. Counts are particularly sensitive to the smallest grains. At a 3 m viewing distance a 51 μm grain subtends only 17 microradians. A 60° view across 1,920 pixels gives about 545 microradians per pixel on average. Most grains are unresolved even nearby. A visible fleck can stand for an aggregate or many grains. Preserve the projected area when reducing the number of visual parcels or increasing their draw radius.

## 3. Disturbed mass, airborne mass and impulse

[SP-214, printed p. 108](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=99) uses a 65 in² loaded sole, a lunar suited weight of 64 lbf and typical sinkage of roughly half an inch. Thus $A_b=0.04194$ m², $W=285$ N and the static pressure on one boot is $W/A_b\approx6.79$ kPa. This is a loaded area. The complete outline and metal fittings extend farther. [NASA’s lunar dust guide, appendix A](https://ntrs.nasa.gov/api/citations/20220018746/downloads/TP-20220018746.pdf#page=69) gives a representative 0–15 cm bulk density of $1{,}500\pm50$ kg/m³, with less certainty for the shallowest layer on this particular patch.

At a uniform 12.7 mm depression, the prism beneath the loaded area contains about **0.80 kg**. The 3–30 mm observations would span 0.19–1.89 kg. The boot compresses pores and moves soil sideways. Those figures indicate the amount of material in the geometric depression. Treating it all as flying dust would violate the observed print structure. A kick can also disturb soil beyond the outline.

For a scrape, take a triangular wedge of width $w$, mean peak cutting depth $d$ and horizontal scrape length $\ell$. Choose $d$ from the thin surface layer actually sheared and $\ell$ from the sliding part of motion. A useful bound for that wedge is

$$
m_w=\tfrac12\rho_b w d\ell .
$$

| Assumed motion | $w$ | $d$ | $\ell$ | Wedge | Example lofted mass at 5–15% |
|---|---:|---:|---:|---:|---:|
| Slight shuffle | 80 mm | 1 mm | 5 mm | 0.30 g | 0.015–0.045 g |
| Ordinary scuff | 100 mm | 3 mm | 20 mm | 4.5 g | 0.225–0.675 g |
| Deeper scrape | 120 mm | 6 mm | 45 mm | 24.3 g | 1.22–3.65 g |
| Deliberate kick | 120 mm | 10 mm | 100 mm | 90 g | 4.5–13.5 g |

The triangular section, widths, depths, sliding distances and released fraction are **assumptions**. The interval tests sensitivity. A planted sole has zero scrape length. On a direct landing, allow brief escape at the rim only while the sole descends. An alternative geometric cap there is perimeter times the width of the moving edge times its mean depth. Avoid counting the same material again at toe-off.

For an impulse-driven estimate use the smaller of the available material, momentum and work budgets. Here $J_c$ is an effective impulse in N s spent disturbing soil, $E_c$ the corresponding work in J, $v$ a parcel speed in m/s relative to the ground and angle brackets denote a mass-weighted average.

$$
m_{\rm air}\le\min\left(f m_w,\frac{\eta_J J_c}{\langle v\rangle},\frac{2\eta_E E_c}{\langle v^2\rangle}\right).
$$

This is a conservative scalar allocation. Opposite horizontal components may cancel in the true vector balance. Skip zero-speed events. With measured forces one could integrate tangential traction during slip, or the excess normal reaction during compression. Static support over the entire stance would add spurious impulse. For a two-foot touchdown, partition the total transient across both feet once.

As a scale check [NASA table A.6](https://ntrs.nasa.gov/api/citations/20220018746/downloads/TP-20220018746.pdf#page=70) gives shallow-soil cohesion $c=0.52$ kPa and internal friction angle $\phi=42^\circ$. Using the static pressure as a proxy for local normal stress $\sigma$, failure shear stress $\tau=c+\sigma\tan\phi$ is 6.63 kPa. Mobilising that strength on a 100 × 20 mm patch could supply roughly 13.3 N. Acting for 40 ms over 20 mm gives $J_c=0.531$ N s and $E_c=0.265$ J. Lofting 0.45 g at 0.90 m/s requires 0.000405 N s and 0.000182 J. Those amounts use 0.076% and 0.069% of these respective budgets.

Efficiencies of order $10^{-3}$ would allow that illustrative scuff. They are unmeasured. Neither the force distribution nor the simultaneous mobilisation of the full shear strength is known. A coupled model would spend work on failure, compaction, sliding, rotation and lifting clods as well.


## 4. What the moving boot can supply

The [walking solver](../../src/flight/steps.ts) settles to zero relative motion at support. Sampling a planted foot misses the approach. The audit traverses for 20 s, discards the first 4 s, then locates the last descending crossing of four heights for each sole. It subtracts the existing pitch allowance $0.127|\theta|$ m from sole-centre clearance, where $\theta$ is pitch in radians. It measures local approach speed from the bracketing positions and interpolates horizontal travel still to go. This is a kinematic estimate of exposure to a ridge of that height. Actual contact also depends on the shape of the tread and the local ground.

| Body speed | At 3 mm | At 6.35 mm | At 12.7 mm | At 25.4 mm | Horizontal travel left at 12.7 mm |
|---|---:|---:|---:|---:|---:|
| 0.42 m/s | 0.414 m/s | 0.614 m/s | 0.901 m/s | 1.293 m/s | 32.2 mm |
| 0.9144 m/s | 0.459 m/s | 0.717 m/s | 1.020 m/s | 1.500 m/s | 40.6 mm |
| 1.52 m/s | 0.502 m/s | 0.753 m/s | 1.123 m/s | 1.597 m/s | 38.7 mm |

The table uses 240 Hz for derivative estimation, with 18, 22 and 30 prints. At the normal 60 Hz the 12.7 mm speeds become 0.827, 0.995 and 1.153 m/s, with remaining travel 32.1, 40.7 and 38.8 mm. The first run then includes 17 prints. Treating all remaining travel as actual slip would overstate ejection. The original walking `impact` value is a dimensionless gait blend, while a jump landing can supply a vertical speed in m/s. Keep those conventions distinct.

Plausible central launch speeds for testing are 0.6, 0.8 and 0.9 m/s across these three gaits, with 1.2–1.6 m/s reserved for harder scrapes. A moving sole may dislodge soil on lift as well as impact. Use the local scrape direction in the tangent plane, allowing sideways or backward kicks. A tentative angular spread of ±50° in azimuth with an elevation near 30°, 5–9° standard deviation and a speed spread of 15–25% within one event can form a hollow fan. A reduction in speed of 20% toward the sides shortens the flight time by 20% and range by 36% at a given elevation. These parameters implement a qualitative observation. The film provides no angular histogram.

### Vacuum flight

At local lunar gravity $g=1.62422$ m/s², neglecting cohesion after release and interactions during flight, a grain with initial velocity $\mathbf v$ follows $\mathbf r=\mathbf r_0+\mathbf v t+\frac12\mathbf g t^2$. On level ground with elevation angle $\alpha$,

$$
T=\frac{2v\sin\alpha}{g},\qquad
H=\frac{v^2\sin^2\alpha}{2g},\qquad
R=\frac{v^2\sin(2\alpha)}{g}.
$$

| $v$ at 30° | Flight | Peak above source | Range |
|---:|---:|---:|---:|
| 0.6 m/s | 0.369 s | 0.028 m | 0.192 m |
| 0.8 m/s | 0.493 s | 0.049 m | 0.341 m |
| 0.9 m/s | 0.554 s | 0.062 m | 0.432 m |
| 1.2 m/s | 0.739 s | 0.111 m | 0.768 m |
| 1.6 m/s | 0.985 s | 0.197 m | 1.365 m |

On slopes test against terrain at the moving horizontal position. Size enters the release and optics models. It does not change the gravitational acceleration. Air drag, a slow floating tail or a persistent wind would contradict the ballistic observations. Electrostatic and interparticle effects on the finest grains remain uncertain.

The often-cited [NASA CR-4404, PDF pp. 9–11](https://ntrs.nasa.gov/api/citations/19920002733/downloads/19920002733.pdf#page=9) assumes a possible future 1.8 m/s walking pace with a 3.6 m/s boot speed. Giving all that speed to a particle yields an extreme 7.98 m range at 45° or 3.99 m height vertically. The [2024 NASA review](https://ntrs.nasa.gov/api/citations/20240003496/downloads/TM-20240003496.pdf#page=27) repeats the height estimate. Those extrema require different directions and supply no typical Apollo 11 speed or grain yield.

## 5. Concentration has a place and a time

Take the illustrative 0.45 g event. Suppose one quarter of its mass disperses according to the fine-soil distribution and the remainder stays in porous 0.5 mm aggregates at 1,500 kg/m³. That gives an effective 8.38 m²/kg of projected area using geometric midpoints. The aggregate fraction is unknown. The [crew’s observation of clods](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=97) concerns visible blocky material, so it cannot fix this fraction.

- **In the moving front.** At radius 0.30 m, take an arc of 100°, radial thickness 0.05 m and vertical thickness 0.06 m. The volume is approximately $0.30(100\pi/180)(0.05)(0.06)=0.00157$ m³. Placing the whole 0.45 g there gives 0.286 kg/m³ for that brief instant. At a solid density of 3,100 kg/m³ this occupies less than 0.01% of the volume. A broader front or grains already on the ground would lower this concentration.
- **Seen from one direction.** A projected area equal to 65% of the horizontal ribbon would be 0.0170 m². For projected area per mass $K$, extinction efficiency $Q$, mass $m$ and view area $A$, a uniform unresolved layer gives $1-\exp(-QKm/A)$. With $Q=1.5$ the example is about 28%. Particle scattering and shadowing make this quantity different from the recorded luma change in section 1. The chosen geometry and extinction efficiency are illustrative. A [published optical extinction analysis](https://arxiv.org/abs/1503.00154) concerns descent-engine erosion, a different flow.
- **After landing.** Spreading that mass uniformly over a 100° sector of radius 0.432 m gives about 2.76 g/m², or an average depth of 1.84 μm at the assumed bulk density. A concentrated rim will be thicker and patchier. By comparison, the original sole depression is on the order of millimetres. A blanket as thick as the print would require far more material.

A useful regression checks mass over time. Released mass equals the sum still flying, deposited, stuck to equipment and explicitly lost outside the simulated area. At a fixed physical time, a change in view distance, resolution or visual parcel count should conserve projected area and total deposition. The largest uncertainties are how much material the edge catches, how much stays together, the fraction actually lofted and the interpretation of a partially obscured film frame. More precise arithmetic alone cannot reduce them.


## 6. What the game computes

[Try a scuff](http://127.0.0.1:4197/?eva=contingency). Walk away from the ladder or jump. Open Learn with K, then point to a spray while it is in flight or search for “dust”. The [arc diagram](../../artifacts/checks/scuff-desktop-lab.png) starts at the most recent front speed. The controls change a single level-ground example, leaving the paused flight untouched. [Residue readings](../../artifacts/checks/scuff-mobile-coating.png) refer to the actual saved walk.

The [sole contact](../../src/flight/bootSoil.ts) supplies weight, closing and tangential velocities, time of first contact, stopping distance, impulses, depression and work. The [release calculation](../../src/flight/regolith.ts) uses the smaller of three mass bounds.

1. A triangular cut sweeps half the disturbed depth times the estimated width and slip. A vertical impact can displace a thin annulus at the perimeter. At most ten percent of the estimated mass escapes.
2. Total scalar momentum may use up to one thousandth of the extra normal and shear impulses.
3. Kinetic energy may use up to one thousandth of the compression and scraping work.

The fractions, width, speed law, front shape and sticking probabilities are modelling choices. They do not follow from the grain sieve. Three quarters of the released mass travels in nominal 0.5 mm clumps. The remaining quarter uses the eight sieve classes in section 2. Each release uses 320 weighted trajectories. The generator favours the front of the fan. It has no wind, buoyancy or size-dependent acceleration. When a boot finishes planting after the initial contact, the solver integrates from first contact using substeps of at most 1/120 s. It stops each parcel against the height field, boot and shin proxies or the four [swivelled landing dishes](../../src/flight/footpads.ts). The bodies of rocks and individual fabric fibres have no separate particle collision mesh.

A direct transfer also occurs at the soles and sampling tools. The right and left boots, the lower legs, gloves, two core tools and four dishes have separate mass records. Some material leaves a sole as its ankle flexes or transfers between a tool and a glove. The colour, specular response and roughness of coated parts use local surface coordinates. Particle contacts do not permanently alter the topography. There is no simulation of cabin contamination.

The [WebGPU program](../../src/gpu/regolith.wgsl) integrates a compact parabolic density kernel through each parcel and ends the ray at solid geometry. In the [solar projection](../../src/world/soil.ts), the same kernel has a full column proportional to $(1-r^2/R^2)^{3/2}$. The two area integrals conserve grain cross section as the visual support expands. Two 144 × 104 light grids follow the walkers. The first depth moment approximates the position of an overlapping column. This can soften a self-shadow. The effective area is 8.372 m²/kg before extinction. The game uses unit geometric extinction efficiency and a single scattering lobe. This differs from the illustrative optical example in section 5. The light curves have not been fitted to calibrated lunar photometry.

### Repeatable checks

- Run `node --import tsx --test tests/regolith.test.ts` to verify the mass and impulse bounds, curved trajectories, pauses, reconstruction from a save, contact with each footpad, solar column integral and depth-aware Learn selection.
- Run `node --import tsx scripts/check-dust.mjs` for a complete guided walk at 60 physics steps/s. Build `0b06fe98091e74b` produced 1,393 contacts, retaining at most 384 marks. The highest simultaneous airborne mass was 3.54 g, across both crew. The smallest and largest grain groups followed the same gravitational law. Of 799.90 g launched and 34.04 g transferred directly over the walk, 802.70 g returned to the terrain, 28.92 g remained on clothing and 2.32 g on hardware. Mass closure stayed within $1.4\times10^{-13}$ kg. Those values test the implementation. The crew did not weigh dust on their clothing.
- Run `node scripts/check-spray.mjs http://127.0.0.1:4197/` to render a [moving fan](../../artifacts/checks/scuff-desktop-spray.png) with and without its shadow and with the volume removed. It reloads offline, tests 4× and 1× sampling, verifies the selection ray and changes angle and speed in the [phone diagram](../../artifacts/checks/scuff-mobile-lab.png). These browser tests emulate touch and phone dimensions on the M2. No physical phone was measured.
