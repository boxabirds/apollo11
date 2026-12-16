# Why the heating rate and integrated load give different answers

**16 December 2026 · Apollo 11 atmospheric entry and an independent Apollo 4 check**

Apollo 11’s published reference heating rate is 286 Btu/ft²/s. Its reference heat load is 26,482 Btu/ft². A generic blunt-body diagnostic on the updated trajectory gives 298.67 and 19,367. The peak looks close, yet the area under the curve is 26.9% smaller. **Which part of the heat shield is being compared matters.** A reconstruction at the windward reference station used for Apollo 4 gives about **298.45 and 27,212** on the simulated Apollo 11 trajectory. It uses no fitted scale factor from either of those Apollo 11 target values.

This comparison does not establish Apollo 11’s exact flight heating. [NASA TN D-7564, tables II and III](https://ntrs.nasa.gov/api/citations/19740007423/downloads/19740007423.pdf#page=14) label the quantities as references. [The operational table](https://ntrs.nasa.gov/api/citations/19740007423/downloads/19740007423.pdf#page=16) gives no location or wall definition. The reference station is documented for a qualification flight and is a hypothesis for the operational table. The [live material calculation](entry.md#3-heat-transfer-and-materials) now resolves five locations independently. The change in integrated shield mass loss required a small refit of the commanded bank angles.

## Reproduce the comparison

Run `node --import tsx scripts/audit-heating.mjs`. The [audit](../../scripts/audit-heating.mjs) contains the observation table and approximate chart readings. It needs no network connection. It starts the normal entry chapter, samples the guided flight at 60 Hz to drogue deployment, then evaluates a separate historical trajectory. The peak is the largest sample. The integral uses the trapezoidal rule. Peak times refer to seconds from entry interface for Apollo 11 and ground elapsed seconds from launch for Apollo 4.

| Apollo 11 diagnostic | Peak Btu/ft²/s | Peak time, s | Integral Btu/ft² |
|---|---:|---:|---:|
| D-7564, table III reference | 286 | — | 26,482 |
| Generic Sutton–Graves convection | 136.89 | 74.75 | 14,788 |
| Tauber–Sutton shock radiation | 169.09 | 67.13 | 4,578 |
| Gross sum of the two diagnostics | 298.67 | 68.13 | 19,367 |
| Windward station, convection alone | 246.44 | 74.35 | 25,601 |
| Windward station, convection plus historical radiation chart | 298.45 | 70.35 | 27,212 |
| Windward station, convection plus current radiation correlation | 305.71 | 69.95 | 27,432 |

The two gross components peak at different times. The radiation pulse is much shorter. At the windward station, convection makes up a larger share of the peak and persists far longer. That increases the integral without requiring a comparable increase in peak flux. The effective widths $Q/\dot q_\mathrm{max}$ are 92.6 s in the mission reference, 64.8 s for the generic gross sum and 91.2 s for the windward chart reconstruction.

## Locating the measurement

The blunt face is a spherical segment with a 184.8 in radius of curvature, or 4.694 m. That is distinct from the maximum body radius $R=77$ in, or about 6.417 ft. [NASA TN D-6028, vehicle geometry](https://ntrs.nasa.gov/api/citations/19700031842/downloads/19700031842.pdf#page=13) and [NASA TN D-6792, nomenclature](https://ntrs.nasa.gov/api/citations/19720016296/downloads/19720016296.pdf#page=12) give the conventions. $S$ is distance measured along the surface from the centre of the entry face.

[Lee and Goodrich, NASA TN D-6792, p. 5](https://ntrs.nasa.gov/api/citations/19720016296/downloads/19720016296.pdf#page=15) explicitly evaluate spacecraft 017, Apollo 4, at **$S/R=0.9875$**. That is about 1.93 m along the surface. [NASA TN D-5969, fig. 2](https://ntrs.nasa.gov/api/citations/19700029061/downloads/19700029061.pdf#page=7) plots both theoretical heating histories there. The Apollo 4 stagnation-region radiometer was farther inboard at $S/R=0.732$, about 1.43 m along the surface. The two locations receive different combinations of convection and radiation.

## Reconstructing cold-wall convection

[Lee and Goodrich, pp. 7–9](https://ntrs.nasa.gov/api/citations/19720016296/downloads/19720016296.pdf#page=17) used the Detra–Kemp–Riddell correlation with a correction for the spherical segment. Their [conversion to a one-foot sphere](https://ntrs.nasa.gov/api/citations/19720016296/downloads/19720016296.pdf#page=19) gives a ratio of approximately 0.27. At a 300 K reference wall the enthalpy factor in [NASA CR-144386, eq. 1](https://ntrs.nasa.gov/api/citations/19750021093/downloads/19750021093.pdf#page=13) is one. The audit uses

$$\dot q_\mathrm{conv}=F_\alpha(0.27)(17600)\sqrt{\rho/\rho_0}\left(\frac{V}{26000}\right)^{3.15}.$$

$V$ is speed relative to the air in ft/s, $\rho_0=1.225$ kg/m³ and $\rho$ is density in kg/m³. The reference orbital speed of 26,000 ft/s is rounded. The result is in Btu/ft²/s. The 0.27 factor includes the change of size and shape from the one-foot sphere. Applying an additional inverse square root of the body radius would count part of the size correction twice.

The windward pitch-plane factors $F_\alpha$ are approximate readings near $S/R=0.9875$ at the 90° meridian. [D-6028, fig. 15a–b](https://ntrs.nasa.gov/api/citations/19700031842/downloads/19700031842.pdf#page=54) gives about 1.38 and 1.43 at 18° and 20°. [D-6792, fig. 12](https://ntrs.nasa.gov/api/citations/19720016296/downloads/19720016296.pdf#page=43) gives about 1.61 at 25°, and about 1.14 at the more central radiometer. [D-6725, table I](https://ntrs.nasa.gov/api/citations/19720013191/downloads/19720013191.pdf#page=12) uses the supplementary angle. Its Apollo 11 high-Mach trim of 160.06° is 19.94° from blunt-end first. The baseline comparison uses constant 20° for Apollo 11 and 25° for Apollo 4.

## Reconstructing incident radiation

[NASA TM X-58091, pp. 7–8](https://ntrs.nasa.gov/api/citations/19720017314/downloads/19720017314.pdf#page=17) uses a 10 ft sphere to approximate the shock stand-off at 24.4°. This third radius describes radiation geometry. The authors included equilibrium and nonequilibrium emission, gas cooling and three-dimensional effects. The [radiation chart and distribution, figs. 16 and 17a](https://ntrs.nasa.gov/api/citations/19720017314/downloads/19720017314.pdf#page=40) supply a reference field and its variation across the vehicle.

The audit interpolates a coarse reading of figure 16 in log density and log heating, then between adjacent speed curves. It drops radiation below 14,000 ft/s or 0.1 Btu/ft²/s. Figure 17a falls very steeply near the windward shoulder. The audit uses 0.40 times the reference field there and varies it by 0.05 in both directions. A second calculation uses the simulator’s existing Tauber–Sutton estimate at its 3 m radius limit, 0.048 m below the historical reference radius. Both are approximate.

One check exposes the uncertainty in these readings. The [worked QRAD example, fig. A-1](https://ntrs.nasa.gov/api/citations/19720017314/downloads/19720017314.pdf#page=52) gives 178 Btu/ft²/s for 33,500 ft/s and $1.82\times10^{-5}$ lbm/ft³. The chart interpolation gives 146 and Tauber–Sutton gives 170. Neither is the original QRAD computer program. In particular the chart interpolation is 18% low at this point. The station total is less sensitive because radiation makes up only part of it.

## Independent Apollo 4 check

[TM X-58091, table I](https://ntrs.nasa.gov/api/citations/19720017314/downloads/19720017314.pdf#page=23) gives Apollo 4’s postflight trajectory, estimated density and calculated cold-wall heating at the radiometer station. The audit uses the published speed and density, independently of the game’s atmosphere and control system. The first three rows lack density. Until GET 30,000 s the audit uses their tabulated convection scaled between locations and zero radiation. The final sample is at GET 30,520 s with residual convection of 2.7 Btu/ft²/s. The spacing reaches 50 seconds late in the flight, so both integration and timing are approximate.

| Apollo 4 diagnostic | Peak Btu/ft²/s | Integral Btu/ft² |
|---|---:|---:|
| D-7564, table II reference | 425 | 37,522 |
| Tabulated cold-wall convection at $S/R=0.732$ | 214 | 23,112 |
| Reconstructed convection there | 214.66 | 23,430 |
| Tabulated convection plus present radiation there | 423.54 | 28,363 |
| Reconstructed convection at $S/R=0.9875$ | 303.17 | 33,090 |
| Windward station with historical radiation chart | 373.82 | 34,929 |
| Windward station with present radiation correlation | 385.12 | 35,190 |

At the radiometer location, using the published convection plus current radiation nearly reproduces the reference peak while missing the integrated load by 24.4%. This resembles Apollo 11’s discrepancy. At the windward station, calculated peak convection agrees with the roughly 300 Btu/ft²/s in D-5969 figure 2. Total heating with the radiation chart is 12.0% low at the peak and 6.9% low in the integral. The chart gives a smaller local radiative pulse than the roughly 150 Btu/ft²/s plotted in that earlier figure. The sources and models are not interchangeable.

## Sensitivity on the simulated Apollo 11 trajectory

These cases hold the trajectory fixed and vary one aspect of the windward calculation at a time. They test sensitivity to model choices. They provide no statistical confidence limits.

| Change | Peak Btu/ft²/s | Integral Btu/ft² | Integral error |
|---|---:|---:|---:|
| Baseline 20°, shape 0.270, radiation 0.40 | 298.45 | 27,212 | +2.75% |
| Shape 0.265 | 293.97 | 26,738 | +0.96% |
| Shape 0.275 | 302.94 | 27,686 | +4.54% |
| Radiation factor 0.35 | 291.41 | 27,010 | +2.00% |
| Radiation factor 0.45 | 305.49 | 27,413 | +3.52% |
| Fixed 18° | 289.98 | 26,316 | −0.63% |
| Fixed 25° | 328.93 | 30,434 | +14.92% |
| Follow Mach-dependent trim, clip to available 18°–25° curves | 298.20 | 27,746 | +4.77% |

The evidence supports separating a reference-station comparison from heating at the material column. It does not support scaling every incident flux by the ratio of the two published integrals. The reported rate and load are reference quantities. Actual wall heating also depends on surface temperature, gas release, ablation, boundary-layer transition and local flow around the capsule. Apollo 11 lacks a complete temperature or surface heat-flux record for a point-by-point comparison.


## The moving shield

[The live model](../../src/flight/entryThermal.ts) follows five one-dimensional columns in a body-fixed frame. The pressure-vessel axis is local +Y and the exposed windward meridian is +Z. Because bank turns the lift vector and capsule together, the hot region stays attached to that meridian. Each time step updates windward convection using the actual air-relative speed, density and Mach-dependent trimmed incidence. The 18°, 20° and 25° factors for convection come from [D-6028, figs. 15a–b](https://ntrs.nasa.gov/api/citations/19700031842/downloads/19700031842.pdf#page=54) and [D-6792, fig. 12](https://ntrs.nasa.gov/api/citations/19720016296/downloads/19720016296.pdf#page=43). The 20° and 25° radiation factors come from [TM X-58091, fig. 17](https://ntrs.nasa.gov/api/citations/19720017314/downloads/19720017314.pdf#page=41). Each set is interpolated linearly and held constant outside its bounds. The lower shoulder factor for radiation represents the shock approaching the edge of the shield.

| Location | $S/R$ | Start mm | Convection at 18°, 20°, 25° | Radiation at 20°, 25° | Surface area weight m² |
|---|---:|---:|---|---|---:|
| Windward | 0.732 | 68.58 | 1.12, 1.12, 1.14 | 1, 1 | 2.232 |
| Centre | 0 | 45.72 | 0.92, 0.90, 0.84 | 0.78, 0.665 | 1.554 |
| Leeward | −0.66 | 50.80 | 0.73, 0.72, 0.64 | 0.32, 0.235 | 2.759 |
| Both lateral regions | 0.732 on yaw plane | 50.80 | 0.95, 0.94, 0.85 | 0.40, 0.33 | 5.518 |
| Windward shoulder | 0.9875 | 50.80 | 1.38, 1.43, 1.61 | 0.40, 0.40 | 0.527 |

Thicknesses approximate [the operational arrangement, D-7564](https://ntrs.nasa.gov/api/citations/19740007423/downloads/19740007423.pdf#page=8) and [the earlier Apollo 4 cross-section, D-5969](https://ntrs.nasa.gov/api/citations/19700029061/downloads/19700029061.pdf#page=21). The area weights approximate a spherical segment of radius $R_c=4.694$ m out to a projected radius of 1.9558 m. Surface area within arc $S$ is $2\pi R_c^2 (1-\cos(S/R_c))$. The centre extends to $S/R=0.36$. Four equal angular sectors divide the outer region. In the windward sector only, the shoulder extends from $S/R=0.94$ to the perimeter. The sector boundaries and the thickness away from the measured meridians are assumptions. Summed area is 12.590 m² versus 12.017 m² projected. The toroidal fillet and cone are outside the thermal calculation.

### Energy and oxygen

[Page 10, equations 2–3, and figure 8 of TN D-5969](https://ntrs.nasa.gov/api/citations/19700029061/downloads/19700029061.pdf#page=12) give the surface energy balance and the reduction in heat transfer when gases leave the surface. With $\Delta H$ the available enthalpy difference in J/kg, $\dot q_{HW,0}$ the hot-wall convection before blowing in W/m² and $\dot m_w$ the previous gas and char mass flux in kg/m²/s, the model uses

$$B=\frac{\dot m_w\Delta H}{\dot q_{HW,0}},\qquad \dot q_{WB}=\dot q_{HW,0}\frac{1.78B}{\exp(1.78B)-1}.$$

The 1.78 factor assumes laminar flow. At high speed the calculation approximates $\Delta H$ by $V^2/2+h(T_\infty)-h(T_w)$ and applies the enthalpy ratio to the cold-wall estimate. At very low density the free-molecular energy supply $\rho V^3/2$ bounds convection. Forced-convection cooling replaces the hypersonic estimate as the vehicle slows. The time constant of 0.12 s on outgoing pyrolysis gas smooths transport through unresolved pores.

NASA reports that the original temperature-only method overpredicted Apollo 4 stagnation-region loss by a factor of two to three. [Their postflight correction, TN D-5969, equation 7](https://ntrs.nasa.gov/api/citations/19700029061/downloads/19700029061.pdf#page=24) limits the reaction to the oxygen that can diffuse through the boundary layer. For oxidation of carbon to CO,

$$\dot m_c=\min\left(\rho_c \dot s(T_w),\ \frac{12}{16} C_{O,e}\frac{\dot q_{WB}}{\Delta H}\right).$$

The assumed boundary-layer edge oxygen mass fraction is 0.233. At 1 MW/m² with $\Delta H=45$ MJ/kg, oxygen can remove 3.88 g/m²/s of carbon, or about 15.2 μm/s at 256 kg/m³. A hot wall in a vacuum has no incoming oxygen and still radiates. The calculation ignores mechanical stripping and independent sublimation at more extreme conditions.

The surface receives convection, shock radiation and 5,000 Btu/lb of carbon combustion from [D-5969 table II](https://ntrs.nasa.gov/api/citations/19700029061/downloads/19700029061.pdf#page=16). It loses grey-body emission. Decomposition consumes 800 Btu/lb of released gas using the Rockwell certification material set in [RP-1289 §4](https://ntrs.nasa.gov/api/citations/19930009576/downloads/19930009576.pdf#page=41). Conductivity depends on peak temperature as well as current temperature. A finite-volume grid of 49 nodes moves with the receding front in each column. The rear steel and cabin-side transfer coefficient are lumped estimates. The material and boundary-law sources differ. The result omits through-char gas heat transport in the Rockwell set, [carbon redeposition](https://ntrs.nasa.gov/api/citations/19700029061/downloads/19700029061.pdf#page=25), local joints, turbulence transition and lateral conduction.

### A separate flight through the material solver

The audit drives the material model with Apollo 4 table I speeds and densities between GET 30,000 and 30,520 s. Linear interpolation at 60 Hz, a 230 K ambient proxy and 25° incidence are explicit approximations. The earliest rows lack density and the final row precedes recovery. This experiment starts cold at the first measured-density point and omits the subsequent cool-down. The temperature-only column below integrates the uncapped rate over the **same** computed surface temperatures. Changing the chemistry in a second coupled run would also change the temperature history.

| Apollo 4 column | Peak K | Temperature-only loss mm | Oxygen-limited loss mm | Penetration mm |
|---|---:|---:|---:|---:|
| Windward | 3,011 | 8.02 | 2.60 | 19.93 |
| Centre | 2,559 | 4.09 | 1.32 | 16.66 |
| Leeward | 1,996 | 1.27 | 0.64 | 13.01 |
| Lateral | 2,278 | 2.79 | 1.33 | 15.94 |
| Shoulder | 2,758 | 9.65 | 4.68 | 23.04 |

[The Apollo 4 TPS report](https://ntrs.nasa.gov/api/citations/19740007423/downloads/19740007423.pdf#page=15) describes temperatures approaching 5,000 °F, about 3,033 K. That qualitative observation supports the order of magnitude of the computed peak. [D-5969 figure 17a–b](https://ntrs.nasa.gov/api/citations/19700029061/downloads/19700029061.pdf#page=21) plots remaining thickness and remaining virgin material at different core locations. The centre section is roughly 1.8 in thick before flight and has about 1.2 in of virgin material left. That implies about 15 mm penetration. Near $S/R=0.73$, roughly 2.7 in before flight and 2 in of virgin material suggest about 18 mm penetration. Both are a few millimetres below this reconstruction. The plot does not resolve exact values at every simulated column. The apparent agreement near the centre cannot validate the shoulder or conical section.

Penetration here measures distance from the original exterior to the deepest point that reached 1,000 °F, the report's approximate 95% decomposition criterion. Equivalent remaining char integrates the reacted fraction still on the vehicle. These definitions differ from each other and from recession alone.

### Apollo 11 result at first water contact

Run `node --import tsx scripts/audit-entry.mjs` with the same checkout to reproduce these estimates. Cold peak and load include shock radiation, use the simulated trim and continue down to water. The incident columns additionally account for the hot wall and gas injection. Learn reports incident values at the windward column.

| Column | Cold peak Btu/ft²/s | Cold load Btu/ft² | Incident peak MW/m² | Incident load MJ/m² | Maximum K | Loss mm | Penetration mm | Backing K |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Windward | 353.1 | 24,668 | 2.854 | 156.24 | 2,830 | 2.16 | 18.07 | 301 |
| Centre | 279.9 | 19,493 | 1.897 | 118.49 | 2,534 | 1.33 | 15.83 | 353 |
| Leeward | 173.3 | 14,107 | 0.905 | 76.38 | 2,057 | 0.78 | 12.83 | 323 |
| Lateral | 223.3 | 18,376 | 1.257 | 103.64 | 2,271 | 1.41 | 15.33 | 329 |
| Shoulder | 305.4 | 27,928 | 1.895 | 166.19 | 2,538 | 3.36 | 19.93 | 343 |

The windward face gets hotter at peak radiation. The shoulder accumulates more energy over the longer convective pulse and loses more material. The centre's thinner shield gives a warmer backing even at a lower exterior peak. Backing temperatures are sensitive to the initial temperature, thickness, honeycomb construction and the cabin-side boundary. They cannot be used to infer interior safety margins.

[The renderer](../../src/world/thermalSkin.ts) sends five linear RGB thermal exitances and material fractions to WebGPU. The [surface shader](../../src/gpu/surface.wgsl) interpolates radially and between the windward, lateral and leeward meridians. This smooth representation of the five histories omits individual pores and cracks. The separate volumetric gas layer can obscure the bright surface. [The camera and lighting audit](cm-control.md) describes the colour conversion.

