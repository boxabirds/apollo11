# Apollo 11 electrical power and reactant audit

**16 December 2026 · Liftoff to splashdown, with recovery loads checked separately.** The [power model](../../src/flight/power.ts) delivers 393.94 kWh from Columbia’s three fuel cells and generates 139.62 kg of water. The [mission report, §8.2](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=133) gives approximately 393 kWh. Its [water balance](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=157) gives 315 lb, or 142.88 kg. The 3.26 kg shortfall matters when interpreting the product water gauge.

## Reproduce the checks

Run the numerical comparison and regression tests from the project directory.

~~~sh
node --import tsx scripts/audit-power.mjs --stress
node --import tsx --test tests/power.test.ts tests/lunar-power.test.ts tests/cabin.test.ts tests/flight.test.ts tests/seek.test.ts
~~~

The [audit script](../../scripts/audit-power.mjs) uses the [mission event times](../../src/flight/transfer.ts), with all stacks connected and lights on. It compares a full mission step, event-length steps and one-second steps. It also changes the number of online stacks and repeats with lights off. The nominal water-contact time is 703,115 s from liftoff. A hand-flown entry, delays on the surface and the post-landing pump sequence can consume different quantities.

**Input** is a fixed reference quantity. **Fit** is a parameter selected to reproduce a published observation. **Check** is a comparison left out of a fit or a separate consistency test. **Estimate** marks a model assumption without a matching observation. Reported digits separate numerical effects from historical uncertainty. One pound of mass equals 0.45359237 kg, and 1 Ah equals 3,600 C. Charge in Ah and energy in kWh answer different questions.

## Columbia

The [CSM News Reference, electrical power](https://www.ibiblio.org/apollo/Documents/CSM_News_Reference_H_Missions.pdf#page=145) describes three independent alkaline fuel cell plants. Each stack has 31 cells in series. The three stacks share the demanded current. The simulator combines the two main DC buses into one equivalent circuit.

| Quantity | Flight | Simulation | Interpretation |
|---|---:|---:|---|
| Hydrogen at launch | 54.1 lb | 24.539 kg | Input |
| Oxygen at launch | 615 lb | 278.959 kg | Input |
| Mean bus voltage | 29.4 V | 29.398 V | Fit |
| Mean spacecraft current | 68.7 A | 68.785 A | Fit |
| Electrical energy | About 393 kWh | 393.944 kWh | Fit, 0.24% high |
| Hydrogen used | 15.830 kg | 15.623 kg | Check, 1.31% low |
| Total oxygen used | 160.572 kg | 158.849 kg | Check, 1.07% low |
| Hydrogen remaining at separation | 8.709 kg | 8.916 kg | Check, 0.207 kg high |
| Oxygen remaining at separation | 118.388 kg | 120.111 kg | Check, 1.723 kg high |
| Fuel cell water produced | 142.882 kg | 139.619 kg | Check, 2.28% low |
| Entry battery reserve at separation | Above 103 Ah | 103 Ah | Conservative lower bound |
| Entry battery reserve at water contact | Unknown | 58.665 Ah | Estimate |

The launch quantities come from [§8.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=134). The [§8.11.3 table](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=156) explicitly derives cryogenic usage from power production. That is a useful check on units and consumption rates. It shares an input with the electrical model, so the agreement cannot establish independent tank accuracy. Product water is a cumulative total. The real crew also started with potable and waste water, drank water and discharged excess water overboard. Those inventories and flows are omitted.

### Electrical balance

For demanded DC power $P$, source voltage $E$ and series resistance $R$, use the high-voltage operating point

$$
P=I(E-IR),\qquad V=\frac{E+\sqrt{E^2-4RP}}{2},\qquad I=P/V.
$$

Effective values $E=30.43$ V and $R=0.045/n$ Ω with $n$ online stacks produce the mean bus voltage. Normal demand is 2,049 W. It falls to 1,874 W while Eagle operates independently. This approximates changing crew and equipment loads with two averages. Simultaneously active cabins each draw an estimated 54 W for lights. A switch changes the displayed voltage and current immediately, including during a checklist hold. Consumption follows elapsed mission time.

| Online stacks, normal demand | Main bus | Total current | Current per stack |
|---:|---:|---:|---:|
| 3 | 29.384 V | 69.732 A | 23.244 A |
| 2 | 28.831 V | 71.069 A | 35.535 A |
| 1 | 27.017 V | 75.841 A | 75.841 A |
| 0 | 0 V | 0 A | 0 A |

One stack operating at this load is a fault demonstration. The model has no stack-specific overload timer or thermal derating. It assumes equal sharing. Actual sharing departed from the mean by as much as 4.5 A. Separate AC buses, the three inverters, conversion losses, switching transients, breaker heating, fuel cell warm-up, purge losses and battery charging are either lumped into demand or absent. The game requires all three stacks before launch.

### Chemistry and heat

The net reaction is $\mathrm{H_2+\tfrac12 O_2\to H_2O}$. For summed bus current $I$, the two-electron reaction in every series cell gives

$$
\dot n=\frac{31 I}{2 F},\qquad F=96485.33212\ {\rm C/mol}.
$$

The [CODATA Faraday constant](https://pml.nist.gov/cuu/pdf/JPCRD2018CODATA.pdf#page=46) converts transported charge to moles of electrons. Each mole of water uses 2.01588 g of hydrogen and half a mole of oxygen at 31.9988 g/mol. Summing the currents first avoids multiplying by the number of stacks twice. Separate estimated oxygen losses of 54 mg/s, reduced to 26 mg/s during independent lunar module operation, total 34.853 kg. This term represents cabin demand and other losses. It has no individual crew metabolic states.

The [standard enthalpy of formation of liquid water](https://webbook.nist.gov/cgi/cbook.cgi?Name=water&cTC=on) gives a reference release of 285.830 kJ/mol. Subtract electrical work from this to obtain 796.99 MJ of residual heat. The implied electrical efficiency on this basis is 64.0%. These are energy balances at a reference state. They cannot predict operating temperatures or radiator margins. Accounting for reactant conditioning, phase change, actual stack temperature, radiator view factors and thermal storage would require a heat-transfer model.

## Eagle

The [mission report, §9.3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=159) records the stage totals, two within-pair differences, peak demand and a bus voltage bound. The [Apollo battery experience report, NASA TN D-6976](https://ntrs.nasa.gov/api/citations/19720024228/downloads/19720024228.pdf#page=12) gives capacities, acceptance criteria and flight voltage curves. The six silver oxide–zinc batteries now have independent charge ledgers. Columbia’s three fuel cells and entry reserve remain separate.

### Which batteries were doing the work?

Descent batteries 1 and 2 normally feed the pilot’s bus, 3 and 4 the commander’s. Ascent battery 5 normally joins the pilot’s side, 6 the commander’s. Each pair shares current according to terminal voltage and feeder resistance. A balance tie can join the sides. The [Grumman operations handbook, §§2.5.2–2.5.4](https://www.ibiblio.org/apollo/Documents/aoh_lm-6_vol1.pdf#page=372) explains this wiring and the protective relays. This is an adjacent-vehicle manual for LM-6. Flight-specific switch calls and [Eagle’s surface checklist](https://apollojournals.org/alsj/a11/surface11.html) take precedence.

| Start, elapsed time | Participating batteries | Basis and timing uncertainty |
|---|---|---|
| 082:59:35 | 1–4, 17-cell taps | [Collins confirmed the transfer](https://apollojournals.org/afj/ap11fj/15day4-eagle-checkout.html#0825935). The low taps and closed balance tie follow [ACT-13](https://www.ibiblio.org/apollo/Documents/Apollo_11_LM_Systems_Activation_Checklist.pdf#page=18). |
| 083:26:40 | External supply | [Aldrin reported approaching 27 V and powering down](https://apollojournals.org/afj/ap11fj/15day4-eagle-checkout.html#0832626). The exact cable handoff is uncertain. |
| 095:54:00 | 1–4, high taps | [Armstrong’s elapsed time](https://apollojournals.org/afj/ap11fj/16day5-landing-prep.html#0965757). The model omits the brief low-to-high transfer and isolates the sides per [ACT-19/20](https://www.ibiblio.org/apollo/Documents/Apollo_11_LM_Systems_Activation_Checklist.pdf#page=25). |
| 097:25:30 to 097:28:30 | 5 and 6, then 1–4 again | Three-minute equivalent exercise within [the reported checkout](https://apollojournals.org/afj/ap11fj/16day5-landing-prep.html#0972454). [ACT-36/37](https://www.ibiblio.org/apollo/Documents/Apollo_11_LM_Systems_Activation_Checklist.pdf#page=42) includes both normal and backup feeds. Their individual switching instants are unknown. |
| 102:08:33 | All six, isolated sides | [Aldrin connected both normal feeds](https://apollojournals.org/afj/ap11fj/17day5-undock-doi.html#1020833) before powered descent. |
| 102:55:00 | 1–4 | [SUR-1](https://apollojournals.org/alsj/a11/a11sur01.gif) directs the crew to remove 5 and 6 after the stay decision. This is the page time. |
| 104:35:00 | 1–4, shared load | [Power-down call](https://apollojournals.org/alsj/a11/a11.postland.html#1043455) and [SUR-20 breaker positions](https://apollojournals.org/alsj/a11/a11sur20.gif). The earlier [SUR-16](https://apollojournals.org/alsj/a11/a11sur16.gif) boxed steps appear in a simulated countdown. No second launch transfer is assumed there. |
| 121:43:00 | 1–4, isolated sides | The [SUR-47 chart](https://apollojournals.org/alsj/a11/a11sur47.gif) opens the pilot’s balance breaker. The crew [reached SUR-48 around 121:43](https://apollojournals.org/alsj/a11/a11.launch.html#1214301), so the adopted time is approximate. |
| 123:56:53 | 2, 4, 5, 6 | [Houston instructed the transfer at 123:56:21](https://apollojournals.org/alsj/a11/a11.launch.html#1235621). The solver uses Armstrong’s acknowledgement. |
| Five minutes before liftoff | 5 and 6 | [SUR-64](https://apollojournals.org/alsj/a11/a11sur64.gif) removes 2 and 4 and isolates the descent-stage feeders. The ascent sources remain in use until jettison. |

The loaded sides split demand equally when isolated because a time history of circuit loads per side is missing. During the extended stay the closed balance tie has negligible modeled resistance. Either side can then help the other. This omits the current limit and transient operation of the breaker. The single legacy reading uses $P_{\rm total}/I_{\rm total}$, the harmonic mean of two voltages when the isolated buses each support half the load. A failed side reads zero. Voltage checks use the lower actual voltage. Learn shows both voltages and all six battery currents and reserves.

### Source voltage and current sharing

The solid curves in [TN D-6976, figure 15](https://ntrs.nasa.gov/api/citations/19720024228/downloads/19720024228.pdf#page=16) were read at 5, 10, 20, 30, 40, 50 and 60 A. The current scale is logarithmic. The [audit script](../../scripts/audit-power.mjs) includes those readings and refits the lines in volts against amperes. Approximate midrange fits for a single loaded battery are $31.28-0.046I$ V for descent and $31.00-0.039I$ V for ascent. These are effective slopes and intercepts over the plotted load range. An idle battery can recover well above them, as [Aldrin observed at 104:25:47](https://apollojournals.org/alsj/a11/a11.postland.html#1042547).

The low-tap checkout uses an estimated 1.62 V per cell and 17/20 of the plate resistance. Fresh silver oxide can have a higher initial voltage. [NASA’s cell chemistry summary](https://ntrs.nasa.gov/api/citations/19950010146/downloads/19950010146.pdf#page=33) describes the two discharge reactions. No plate composition or idle voltage recovery is integrated.

For remaining charge $q_i$ in Ah and nominal capacity $C_i$, define $u=\max(0,1-q_i/(0.8C_i))$. The effective source voltage falls from the fit intercept $E_0$ as $E_i=E_0-(E_0-E_{\rm end})u^2$. The low-current flight points were taken after about 20% discharge. A flat initial response and a quadratic tail are assumptions. The endpoint uses the [sample-cell acceptance criterion](https://ntrs.nasa.gov/api/citations/19720024228/downloads/19720024228.pdf#page=14) of 1.41 V per cell under the rated test current. Thus $E_{\rm end}=20(1.41\,\mathrm V)+r I_{\rm test}$ with $I_{\rm test}=25$ A below and 50 A above. The acceptance test constrains the endpoint only. Nominal Ah exhaustion opens that branch in the game.

With conductance $g_i=1/R_i$ of each live path and bus voltage $V$,

$$
G=\sum_i g_i,\qquad E_{\rm eq}=\frac{\sum_i g_i E_i}{G},\qquad
V=\frac{E_{\rm eq}+\sqrt{E_{\rm eq}^2-4P/G}}2,\qquad I_i=g_i(E_i-V).
$$

The same maximum-power limit as Columbia applies. The electrical check is $\sum_i E_iI_i=P+\sum_i R_i I_i^2$. A weak source can sink current. The [ECA reverse-current relay](https://www.ibiblio.org/apollo/Documents/aoh_lm-6_vol1.pdf#page=394) warns and leaves manual isolation to the crew. The simulation counts the reverse drain on the other sources, with no credit for recovered charge. It omits relay delays, thermal changes, breaker trips and manual fault isolation.

### Calibration and checks

The source fit across 5–60 A misses the hand-read solid curves by at most 0.05 V for descent and 0.11 V for ascent. Against the upward LM-5 triangles, the largest discrepancy is about 0.20 V for six legible descent points and 0.29 V for a single ascent point. These points are on the same plot as the fitted lines and have no clock or charge labels. They check the scale of the source characteristic. They cannot validate a particular battery’s history. Reading uncertainty from the line and marker thickness alone is of order 0.1 V.

Every path starts with an estimated 6 mΩ allowance for feeders and contacts added to the source slope. For each descent pair, equal nominal conductance is scaled by $1-\delta$ for the odd source and $1+\delta$ for the even source, preserving the sum. Two fitted values $\delta_{12}=-0.0018$ and $\delta_{34}=0.10531$ give complete resistances of 51.91, 52.09, 58.12 and 47.05 mΩ. Each upper source uses 45 mΩ. These path values are effective parameters. Different temperatures, connections, plate condition or asymmetric demands could produce much the same accumulated split.

Five fitted parameters were varied together against five report quantities. The peak, stay and ascent demands set peak current and total Ah. The two conductance offsets set the two pair differences. The report omits their signs. This example assigns the greater total use to batteries 2 and 4, the pair left connected longer. That choice and the equal split of isolated demand are assumptions. The reported bus limit was left out of the fit.

| Quantity | Flight | Simulation | Status |
|---|---:|---:|---|
| Descent nominal capacity | 1,600 Ah | 4 × 400 Ah | Input |
| Ascent nominal capacity | 592 Ah | 2 × 296 Ah | Input |
| Powered descent initiation peak | 81 A | 80.994 A | Fit |
| Descent used at staging | 1,055 Ah | 1,055.005 Ah | Fit |
| Difference 1 versus 2 | 2 Ah | 2.001 Ah | Fit, magnitude |
| Difference 3 versus 4 | 23 Ah | 23.001 Ah | Fit, magnitude |
| Ascent used at jettison | 336 Ah | 336.050 Ah | Fit |
| Minimum high-tap DC bus | Above 28.8 V | 29.622 V | Bound check |
| Checkout near power-down | Approaching 27 V | 27.313 V | Scale check for the assumed low tap |

The model spends 263.45, 265.45, 251.55 and 274.55 Ah on the four lower sources, followed through disconnection. The two upper sources spend 167.96 and 168.09 Ah through jettison. Of that combined upper draw, 29.20 Ah has already been delivered by liftoff. The report’s later 680 Ah at or above 28 V **includes** the 336 Ah delivered before jettison. Nominal capacity was a rating. The game freezes Eagle’s ledger at jettison and makes no prediction for the remaining unattended time.

| Grouped operating interval, lights on | DC demand | Basis |
|---|---:|---|
| Initial low-tap checkout | 550 W | Estimate |
| Activated on the docking adapter, early landed operations, preparation for ascent | 1,400 W | Estimate |
| Undocking through lunar approach, outside the peak | 2,090 W | Retained estimate |
| First 26 s of powered descent | 2,471 W | Fit, duration follows the [low-throttle interval](../../src/flight/eagle.ts) |
| Surface power-down through wake-up | 890.2 W | Fitted average over 17 h 8 min |
| Liftoff to jettison | 1,577 W | Fit |

For example, at descent ignition each pilot-side lower battery supplies about 14.8 A and the upper battery adds 10.9 A. The commander’s three sources supply about 13.3, 16.3 and 10.9 A. Both buses are near 30.51 V. The independent energy sum $\sum P_j\Delta t_j$ is 42.27 kWh for the modeled LM intervals.

Uncertainties exceed the rounding residuals. A 100 W error over the long surface interval corresponds to about 56 Ah at 30.5 V. Another 10 mΩ at an upper-branch current of 26.6 A costs about 0.27 V before load feedback. The simulator does not resolve each pump, heater or sleep interval. It starts its charge budget at nominal capacity and omits any prelaunch and early flight use before the crew checkout. Columbia’s fitted averages still absorb docking-cable power and the simplified metabolic oxygen schedule still changes at undocking. The model cannot establish total transfer energy across that cable.

## Integration, failure and recovery

For Eagle each active branch spends $dq_i/dt=-\max(0,I_i)/3600$ Ah/s. Fourth-order Runge–Kutta evaluates the coupled currents again at each stage. The internal step is capped at 30 seconds of mission time, with smaller steps at switches and reversals. A step that would use the last fraction of charge is bisected to the first exhausted source. The solver then redistributes load among remaining connected batteries. A zero bus on one isolated side persists even if the other is healthy. A later connection of the balance tie can restore both.

Columbia’s entry model remains a single 103 Ah reserve. For remaining charge $q$ in Ah and knee $Q_k=103/1.8$ Ah the effective open-circuit voltage is $28.8+2.4\min(1,q/Q_k)$ V. Resistance is 38 mΩ. Above the knee the current is constant. Below it the solver integrates $V(q)\,dq=P\,dt/3600$ in the direction of decreasing charge and inverts the integral with three Newton steps. It splits time at every configuration change and counts any interval after depletion separately. At entry, 2,514 W for about 1,762 s consumes 44.335 Ah. After landing, the base demand falls to 506 W, plus 28 V times the compressor current estimated by [flotation](../../src/flight/flotation.ts). Turning the lights off for the full nominal mission saves 10.52 kWh of fuel cell output and about 1.08 Ah of entry reserve.

The [power tests](../../tests/power.test.ts) and [lunar source tests](../../tests/lunar-power.test.ts) cover these cases.

- A depleted reactant stops chemical and electrical output at depletion. A tank sized for 5 s followed by a single 120 s advance produces 5 s of water and electricity, with 115 s of undervoltage.
- Demand above $E^2/(4R)$ is limited to the maximum power point. At 30 V and 90 mΩ this is 2,500 W. The 25.5 V Columbia and 24 V Eagle thresholds, accumulated for more than 8 s, are gameplay failure criteria.
- Both a single step and 3,600 steps of 1/60 s run one side dry in a 60 s fault case. The other side remains live. A closed balance tie recovers both voltages without adding Ah to the exhausted batteries.
- A save preserves all six balances and the aggregate totals. An older checkpoint carries only two totals. The solver splits each evenly to preserve the recorded charge and never invents prior per-battery history. The interval before an old checkpoint keeps the former demand model’s result.
- [Cabin tests](../../tests/cabin.test.ts) cover launch interlocks, warnings and lighting. Many panel switches illustrate layout. Power routing follows the mission timeline. The shared cabin lighting control changes demand by 54 W on each operating vehicle.

### Numerical results

A single jump and the one-second schedule agree within $10^{-10}$ Ah on each of the six sources. The nominal electrical power residual at the sampled switch boundaries is under $2\times10^{-11}$ W. The stack mass balance closes to within $10^{-10}$ kg. These tolerances measure numerical consistency only.

The optional stress run starts 600 reproducible, partially depleted cases around every switching epoch with either setting of the lights. Across 1,334,272 smaller steps of 0.41 or 7.18 s plus fractional endpoints, the largest difference from a single jump was $8.7\times10^{-10}$ Ah per battery and $8.1\times10^{-10}$ s of undervoltage. Of 38,835 sampled operating points, 7,847 included reverse flow. The largest loaded power residual was $2.74\times10^{-11}$ W. Neither step scheme credited charge to the receiving branch.

The [chapter and clock test](../../tests/lunar-power.test.ts) compares a Hard-mode ascent start and out-of-order GET requests before, during and after lunar operations against direct battery integration. The time jumps reconstruct the nominal electrical history. A player’s saved lighting choices remain part of their own timeline.
