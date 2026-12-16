# Portable life support on the lunar surface

Each member of the surface crew has a separate oxygen supply, feedwater supply and battery. **Spacecraft systems** shows both balances, work and heat rates, CO₂ removed and the next resource likely to run out at the current load. The walking display compares usable oxygen and calls attention to the limiting pack below 30 minutes. Depleting either primary pack ends the exercise. This is a game rule. The historical crew had a separate emergency purge supply.

Run the [pack ledger](../../scripts/audit-life-support.mjs) and the [regression checks](../../tests/lifeSupport.test.ts) from the project directory.

```sh
node --import tsx scripts/audit-life-support.mjs
node --import tsx --test tests/lifeSupport.test.ts
```

## 1. Flight record and calibration

The [Apollo 11 Mission Report, p. 10-3](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=196) gives the actual pack inventories and operating times. The [metabolic work log in table 12-II](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A11_MissionReport.pdf#page=265) spans a shorter interval from 109:13 to 111:39 mission time. Those work rates are estimates from the flight. The [implementation](../../src/flight/lifeSupport.ts) integrates each interval at its reported rate, with 13 intervals for the commander and 11 for the pilot.

| Quantity | Commander | LM pilot | Role |
|---|---:|---:|---|
| Pack operating time | 191 min | 186 min | Recorded |
| Time represented by metabolic rows | 146 min | 146 min | Recorded |
| Work in the published total | 2,170 Btu | 2,982 Btu | Calibration input |
| Work integrated from rounded rates | 2,167.50 Btu | 2,980.42 Btu | Arithmetic check |
| Gross oxygen loaded | 1.26 lb | 1.26 lb | Recorded |
| Oxygen consumed | 0.54 lb | 0.60 lb | Calibration input |
| Feedwater loaded | 8.6 lb | 8.6 lb | Recorded |
| Feedwater consumed | 2.9 lb | 4.4 lb | Calibration input |
| Minimum initial charge | 270 Wh | 270 Wh | Recorded |
| Electrical energy used | 133 Wh | 135 Wh | Calibration input |
| Mean electrical load | 41.78 W | 43.55 W | Fitted |
| Initial oxygen debit in addition to the suit check | 47.17 g | 13.88 g | Fitted residual |
| Net heat term added to the work rate | 36.49 W | 132.93 W | Fitted residual |

The logged rates average about 261 and 359 W. They cover different jobs at the same time, including monitoring from the cabin. The report’s broader summary rates of 800 and 1,100 Btu/h use a different interval. Multiplying those by 146 minutes would understate the detailed totals.

For the unlogged 45 and 40 minutes, the ledger puts the fitted oxygen residual and the corresponding electrical use before the first metabolic row. It books the report’s approximate 0.06 lb of oxygen for the suit check and 0.6 lb of water for startup and trapped liquid separately. The actual distribution of those debits in time is unknown. The net heat term absorbs unrecorded startup use, cooling efficiency, electronics, chemical heat, external heat exchange and energy storage in the crew and suit. Its large difference between packs is evidence of that uncertainty.

## 2. Oxygen and carbon dioxide

The [Apollo 11 flight plan, section 5, LM environmental control assumptions](https://www.nasa.gov/wp-content/uploads/2025/11/a11fltpln-final-reformat.pdf#page=330) uses $1.643\times10^{-4}$ lb of oxygen per Btu of metabolic work. The same conversion is used here. Let $E$ be logged plus additional work in joules and $t$ seconds since the first record. With $1\ \mathrm{lb}=0.45359237\ \mathrm{kg}$ and $1\ \mathrm{Btu}=1055.05585\ \mathrm J$,

$$
k = 1.643\times10^{-4}\frac{0.45359237}{1055.05585}
  \simeq 7.064\times10^{-8}\ \mathrm{kg/J},\quad
m_\mathrm{gross}(t) = m_\mathrm{start} - kE - \dot m_\mathrm{leak}t .
$$

The assumed leak is 0.008 lb/h. The [pressure garment acceptance limit, NASA TN D-8093, table II](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf#page=17), is 0.0315 lb/h at 3.7 psid. No individual flight leak measurement was used. A different leakage assumption would change the fitted initial debit.

[The same report, pp. 37–38](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf#page=47), gives **1.04 lb usable** at a nominal ground charge of 1,020 psia and 294 K. The model retains the mission report’s gross load for mass accounting and holds back the 0.22 lb difference when predicting endurance. The available fraction is

$$
f_{\mathrm{O_2}}=\mathrm{clamp}\left(\frac{m_\mathrm{gross}-0.22\ \mathrm{lb}}{1.04\ \mathrm{lb}},0,1\right).
$$

This is a conservative interpretation of two documents. The split between reserve, trapped gas and loading conventions is uncertain. The real chest indicator used a pressure signal, with sensitivity to temperature and gas behaviour. The simulation has no bottle cooling, real-gas equation of state, regulator transient or flow alarm circuit.

At respiratory quotient 0.86, a representative value in [NASA’s metabolic simulator description](https://ntrs.nasa.gov/citations/20090017549), exhaled mass is $0.86(44.0095/31.9988) kE$. Oxygen lost to leakage generates no CO₂. The resulting estimates from the log are 191.1 g and 262.7 g. The display assumes full capture since the start of the work log. [NASA TN D-8093, pp. 50–51](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf#page=60), describes the hydrated reagent and the effect of vacuum and temperature cycling on it.

$$
2(\mathrm{LiOH}\cdot\mathrm{H_2O})+\mathrm{CO_2}
\longrightarrow \mathrm{Li_2CO_3}+3\mathrm{H_2O}.
$$

The ideal ratio is about 0.525 kg of CO₂ per kg of monohydrate. No cartridge breakthrough, channel formation, cabin gas transfer, respiratory dynamics or changing partial pressure is solved.

## 3. Heat, water and electrical energy

The circulating liquid cooling garment loop transfers heat to a sublimator. Separate expendable water cools the loop. The [NIST saturated water table at 0.01 °C](https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir5078.pdf#page=10) gives $L=2.5009$ MJ/kg from liquid feed to vapour. The freezing step releases heat, so using the complete enthalpy of sublimation of pre-existing ice would overstate the net cooling per kilogram of incoming liquid. The LM planning budget uses a different effective 1,040 Btu/lb, about 2.419 MJ/kg.

For published total work $E_f$, measured water use $m_f$ and the 8,760 s log interval $T$, all in consistent SI units,

$$
Q_0 = \frac{(m_f-0.6\ \mathrm{lb})L-E_f}{T},\qquad
m_\mathrm{water}=8.0\ \mathrm{lb}-\frac{E+Q_0t}{L}.
$$

The indicated net heat rate is $P_\mathrm{metabolic}+Q_0$. The calculation has no separate skin temperatures, sweating, inter-layer vapour transport, ice thickness, lighting-dependent radiative balance or thermal lag. These rates cannot establish comfort or safe exposure.

For electrical use, $B(t)=B_\mathrm{start}-P_\mathrm{electric}t/3600$ in Wh. The initial flight inventory is 270 Wh. The [hardware specification in table VII](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf#page=57) lists 279 Wh for the relevant liquid-cooled design and a 30-minute emergency oxygen subsystem. The calculation combines fan, pump, communications and monitoring loads. It omits voltage sag, varying radio duty, emergency purge use and battery temperature. The first limit extrapolates constant present rates until oxygen, water or battery runs out. The current-rate estimate can exceed the nominal four-hour planning duration in the [press kit](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=121). [Figure 43 of the experience report](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf#page=55) shows the dependence of real expendable limits on work rate. Treat prolonged play beyond the record as extrapolation.

## 4. Independent status checks

The following five unambiguous verbal readings do not enter the fits. Signed differences are the model estimate minus the reported value, in percentage points. The garbled reading at 109:55:32 was omitted.

| Mission time | Crew | Spoken | Estimated usable | Difference |
|---|---|---:|---:|---:|
| [109:37:10](https://apollojournals.org/alsj/a11/a11.step.html) | Commander | 81% | 78.51% | −2.49 |
| [109:37:52](https://apollojournals.org/alsj/a11/a11.step.html) | Pilot | 80% | 83.11% | +3.11 |
| [110:41:25](https://apollojournals.org/alsj/a11/a11.mobility.html) | Pilot | 63% | 62.67% | −0.33 |
| [110:42:01](https://apollojournals.org/alsj/a11/a11.mobility.html) | Commander | 66% | 63.98% | −2.02 |
| [111:32:09](https://apollojournals.org/alsj/a11/a11.clsout.html) | Commander | 54% | 50.79% | −3.21 |

The RMS difference is **2.47 percentage points**. Dividing gross oxygen by the full 1.26 lb produces 4.98 points RMS. The previous four-hour game timer, starting at 393,764 s, gives 9.36 points RMS. The five checks share one flight and the same technology. They provide a limited cross-check of the indicated trend. They cannot independently validate pressure, true mass, metabolic demand, leaks or thermal state.

The rounded rows give 0.53959 and 0.59974 lb oxygen used, 2.89767 and 4.39853 lb water used, and 133 and 135 Wh. The tests allow 3 Btu on work, 0.001 lb on oxygen, 0.004 lb on water and $10^{-5}$ Wh on bookkeeping. These are integration checks against calibrated totals. The five verbal checks have separate tolerances of four points per reading and 2.6 points RMS.

## 5. Player actions and time compression

[Mission stepping](../../src/flight/mission.ts) charges the whole mission-clock interval, including time crossed by a compressed field operation. During an interactive hold the clock and balances stop. A field chapter replays earlier steps. A pre-existing save without pack records reconstructs the historical balance at the saved time. Saved additional work survives ordinary reloads and forward changes to the clock. Rewinding to a time without a matching snapshot discards unknown extra work.

- Manual movement adds only the positive difference between the estimated walking power and the scheduled power during live movement. The [Apollo 14 walk back to the LM](https://ntrs.nasa.gov/api/citations/19750006325/downloads/19750006325.pdf#page=6) averaged 300 kcal/h at 2.4 km/h. The model ramps to 349 W near that speed. A further 12% at 1.52 m/s is an estimate. Correlation with speed alone was weak. The two crew members use their own speeds.
- A launch debits $mv_0^2/(2\eta)$ once, with $v_0=1.23$ m/s and assumed positive-work efficiency $\eta=0.25$. The [launch-day commander mass of 172 lb in NASA TM X-58034, table V](https://ntrs.nasa.gov/api/citations/19700010467/downloads/19700010467.pdf#page=33) and [183 lb nominal EMU](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=121) give about 161.0 kg and 487 J before samples. The pocket load, bagged rock or carried return case changes the cost. Consumables lost since launch, tool mass, recovery after landing and individual muscle mechanics remain unresolved.
- Beyond 111:39, task rates approximate the corresponding work in the record. Standing uses 675 Btu/h. A 60 Hz assisted run through all twelve tasks and two box transfers reached 401,956.76 s, about 16.76 s past the last metabolic row. The two pack ledgers showed 48.01% and 42.21% usable oxygen. The final scripted work rates add about 7.12 and 8.15 kJ after the record. Quicker or slower input changes those quantities.
- A synthetic dry pack checks the water failure path. Late standing, sustained activity and repeated jumps exercise battery and oxygen limits. The browser check opened **Science package** and **Spacecraft systems** at 1,280 × 760, 844 × 390, 390 × 844 and 320 × 600 CSS pixels. The pack table fit each measured scroll width. This verifies presentation in a desktop Chromium WebGPU context emulating touch sizes. It does not measure a physical phone’s frame rate.

