# Lunar gait, boot contact and ladder motion

This audit separates the supporting foot, the commanded centre of mass and the position of the rendered suit. A planted foot can be perfectly still while the knee or pack moves implausibly. The tests measure each one separately.

## Reproduce

From the repository root, run the following against the local terrain and generated models.

~~~sh
node --import tsx --test tests/{first,gantry,walking,gaitTransitions,bootSoil,ladder,boarding,support}.test.ts
node --import tsx scripts/audit-surface.mjs
node --import tsx scripts/audit-gait.mjs
node --import tsx scripts/audit-crew.mjs
node --import tsx --test tests/instrument-carry.test.ts
SAMPLE=1 HZ=60 node --import tsx scripts/audit-seq.mjs
for hz in 30 60 120
do
  HZ=$hz node --import tsx scripts/audit-support.mjs
  HZ=$hz node --import tsx scripts/audit-ladder.mjs
done
CUTS=1 BY_TASK=1 HZ=60 node --import tsx scripts/audit-arms.mjs
~~~

Hz here means samples per simulated second. Presenting a full-screen frame within 16.67 ms is a separate GPU and frame-scheduling test.

## Reference motions

The [film analysis of Apollo walks, tables 1–4](https://pmc.ncbi.nlm.nih.gov/articles/PMC13047954/) provides measurements of a small number of visible strides and standing poses. Pressure garments obscure anatomical markers. Camera perspective, the astronauts’ tasks and the Apollo flights sampled limit comparisons with any individual at Tranquility Base. The [Apollo 16 traverse study](https://ntrs.nasa.gov/api/citations/19730008098/downloads/19730008098.pdf#page=67) supplies a second calibration point at 297 ft in 99 s. One stride contains two steps.

| Quantity | Reference | Simulation at 60 Hz | Use |
|---|---:|---:|---|
| Slow work speed | 0.42 ± 0.16 m/s | 0.42 m/s | Input |
| Step length | 0.391 ± 0.084 m | 0.392 m | Fit |
| Both boots down | 40% | 38.96% | Fit |
| Stride at 0.9144 m/s | 1.390 m | 1.402 m | Fit |
| Quiet standing knee bend | 42.2 ± 14.8° | 44.1° | Cross-check |
| Quiet standing torso lean | 16.4 ± 8.8° | 16.0° | Cross-check |
| Working knee bend | 44.4 ± 12.7° | 42.4° | Ankle crossing |
| Working ankle angle | 27.4 ± 12.7° | 22.3° | Ankle crossing |
| Working hip angle | 35.3 ± 18.7° | 40.9° | Ankle crossing |
| Working torso lean | 20.1 ± 16.4° | 20.8° | Ankle crossing |

The posture survey in [audit-support](../../scripts/audit-support.mjs) uses ten seconds of level travel after six seconds of settling. It projects the rig segments into a side elevation and interpolates between samples to the instant when the left ankle passes the planted right ankle. The working means use five such crossings with a mean transverse ankle spacing of 0.406 m. Quiet standing averages all 600 samples. Hip flexion here is thigh relative to torso for comparison with film landmarks. [Joint-stop checks](arms.md) use the pelvic frame instead. Means within the observed spread do not establish anatomical equivalence.

[Step timing](../../src/flight/steps.ts) shortens lateral and backward strides, anticipates a turning pelvis and places both soles before the equipment-bay and reflector holds. Side and backward input request 0.42 m/s, ordinary forward input 0.56 m/s and a deliberate forward lope 1.04 m/s. Guided motion ranges from approximately 0.48 m/s near a station through 0.9144 m/s and up to 1.04 m/s on a clear crossing. The pilot turns toward the path before accelerating. Work with the two instrument pallets uses separate [timed steps](../../src/flight/experimentSteps.ts).

## Loping

The [lope](../../src/flight/locomotion.ts) was rebuilt on 16 December. It had taken a step every 0.53 s and lifted the body 8 mm, close to an Earth jog. The limit on swing time in the step planner removed most of the flight.

| Open ground at 60 Hz | Before | Now |
|---|---:|---:|
| Speed | 1.52 m/s | 1.40 m/s |
| Time between footfalls | 0.533 s | 0.717 s |
| Both boots off the ground | 37% | 44% |
| Rise between footfalls | 8 mm | 21 mm |

The [Apollo 16 time and motion study](https://ntrs.nasa.gov/api/citations/19730008098/downloads/19730008098.pdf) reports 35 to 52 strides a minute, or 0.57 to 0.86 s between footfalls. The [mobility commentary](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11.mobility.html) gives more than 5 km/h when running on later missions, and Aldrin's remarks on starting with short hops and stopping in two to four paces. No source here measures time aloft, so the share of each stride on the ground is an estimate. The restored [Apollo 11 television scene](https://svs.gsfc.nasa.gov/10459) was examined, but its ghosting is too strong for a reliable height.

On 17 December the top speed came down to Apollo 11's. A playtest said the crew moved "like they're about 3 ft tall". Cadence and step length were already inside the Apollo 16 ranges. The speed was not: the lope ran at 1.40 m/s and assisted crossings at up to 1.32 (commander) and 1.35 m/s (pilot). [Carr and McGee, table S1](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0006614) lists nine Apollo 11 runs by Aldrin at 0.52 to 1.04 m/s (after Fordham 1970) and Armstrong's run to Little West crater at 0.89 m/s. All three ceilings are now 1.04 m/s. Footfalls now come every 0.683 s (43.9 strides a minute) instead of 0.717 s, and each step is 0.71 m instead of 1.00 m. The blend from short hops to the long lope still completes at 1.4 m/s, as before, so timed routes keep their gait. In an assisted run through the EVA, the time spent above 1.05 m/s fell from 125 to 27 s for the commander and from 96 to 46 s for the pilot. What remains is in timed routes inside jobs, which keep their recorded clocks. The [pace test](../../tests/lunar-pace.test.ts) checks the manual lope, the assisted walk and the pilot's free walk. The restored TV (a11v_1101342) is too ghosted to count Aldrin's steps, so no Apollo 11 cadence is claimed.

Loping needs intent. The player holds the run control, or a guided astronaut has a long way to go with empty hands. A hurried walk with tools keeps its earlier gait, because the new one pushed the carrying wrist past its limit.

## Support and flight

The [support model](../../src/flight/support.ts) keeps height, vertical velocity and mean ground reaction in the saved stride. With time between consecutive footfalls $T$, angular frequency $\omega=2\pi/T$ and a phase $\phi$ set by the stance interval, the walking height follows

$$y=y_{\min}+\frac{\eta g}{\omega^2}(1+\cos\phi),\qquad F_z/m=g(1-\eta\cos\phi).$$

The amplitude factor $\eta$ rises from 0.556 at a working walk to 0.710 near the long traverse. The step controller fades this motion as the wearer stops. During a fast lope the interval $F$ with both boots airborne follows $y=y_0+gt(F-t)/2$. With $C=T-F$ and time $u$ since landing, the stance reaction per unit mass is

$$\frac{F_z}{m}=\frac{\pi gT}{2C}\sin(\pi u/C),\qquad \int_0^C\frac{F_z}{m}\,du=gT.$$

This replaces exactly the momentum lost to gravity over a steady cycle. A critically damped controller tracks the integrated height and speed between step changes. It substeps at 120 Hz or faster, resets the reaction to zero in flight and bounds it between zero and 4.75 lunar weights in normal walking. These are model choices. The explicit jump has its own push and absorption strokes.

The [body solver](../../src/world/body.ts) estimates a mass-weighted centre from the [OpenSim segment fit](https://github.com/opensim-org/opensim-models/tree/master/Models/Rajagopal), approximate garment allocations and a 38.1 kg pack allowance. Two height updates move the pelvis, torso and both shoulders together, then refit the leg chains before either hand grips a tool. A leg at its reach limit can restrict the correction. The final pose audit recomputes height from the actual solved arms and gloves. It measures $|g+\Delta^2 y/\Delta t^2|$ while both boots are airborne. Because the second difference straddles support changes, small residuals remain at touchdown and takeoff.

| Level check | Earlier model | Current |
|---|---:|---:|
| Fore-aft right glove excursion at 0.42 m/s | 232 mm | 86 mm |
| Fore-aft right glove excursion at 1.52 m/s | 302 mm | 136 mm |
| Samples implying a negative vertical reaction at 0.42 m/s | 6.8% | 0% |
| Same check at 0.9144 m/s | 35.5% | 0% |
| Mean absolute flight residual at 1.52 m/s, 60 Hz | 5.578 m/s² | 0.031 m/s² |

At 30 and 120 Hz that last residual is 0.056 and 0.015 m/s². The trace is a consistency test against the selected segment masses. The limiter acts on the planned force. Residual errors in the rendered estimate can have either sign. Uneven terrain changes base elevation, loaded tasks often prescribe the trunk and the solver does not compute muscle activation, individual joint torques or the full six-axis ground reaction.

### Jump

For the [jump stroke](../../src/flight/leap.ts), $T_p=13/30$ s, $v_0=1.23$ m/s and $a=0.82g$. The wearer first unloads at acceleration $-a$ and then pushes at $b$.

$$t_c=\frac{T_p v_0}{v_0+aT_p},\quad b=\frac{v_0+a t_c}{T_p-t_c},\quad \Delta y=-\frac{a t^2}{2}+\frac{(a+b)\max(0,t-t_c)^2}{2}.$$

This gives a 64.5 mm dip before the centre returns to its original height at the takeoff speed. The level landing stroke follows the reverse curve. Peak reaction during the idealised push is 8.22 lunar weights. This short impulse is an estimate. The commanded takeoff speed does not vary with fatigue or load. The [mission integrator](../../src/flight/eva.ts) preserves horizontal momentum in flight and evaluates terrain elevation under the landing point. A level arc reaches 0.46573 m in theory and 0.46569 m in the 60 Hz test. The trace counts 1.500 s of airborne samples against 1.51457 s between exact contacts.

## Contact, slip and abrupt motion

A [five-point plane](../../src/world/bootContact.ts) samples the terrain under the middle and four tread rows of the boot. The centre of that patch sits 50 mm forward of the ankle. During swing the controller blends departing and arriving planes so crossing a small crater does not drive the sole through its own vertical stroke.

The [boot model](../../src/flight/bootSoil.ts) reconstructs the descending crossing of a 12.7 mm loose layer from three time samples. It stores first contact as an absolute simulation age, separately from the final planted time. The [Apollo 11 preliminary science report](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=78) supplies the nominal 64 lbf lunar load and 65 in² footprint. For one bearing boot this gives 284.69 N on 0.04194 m² or 6.79 kPa. The [Connolly and Carrier fit](https://ntrs.nasa.gov/api/citations/20220018853/downloads/LPSC%202023%20Abstract_Connolly_Carrier_v2.pdf#page=1) uses $q=163d^{1.86}$ with pressure in Pa and depth in mm. This simple load gives about 7.43 mm of depression. The pressure patch is smaller than the rounded outer outline.

The local contact event adds an impulse for stopping the boot and lower leg and a body contribution after flight. The two experiment loads add 8.7 and 18.7 lbf when carried. The [dust audit](dust-evidence.md) explains the transfer of available work to visible grains. These are shallow estimates. The surface renderer retains prints and ejected grains, while later walkers still query the original terrain map for support.

The [movement sweep](../../scripts/audit-gait.mjs) covers standing, forward, sideways, reverse, diagonal, lope, pivot, weave and jump cases at 30, 60 and 120 Hz, plus 40 seeded 60 Hz reversals. It checks 33 points on each loaded tread. In 73 runs and 51,369 successive loaded-boot comparisons the maximum step slip and the cumulative displacement relative to the initial support pose both rounded to zero within 0.00001 mm. The closest horizontal distance between sole origins was 164.53 mm. This distance alone does not rule out contact between turned boot corners.

At each new placement the test also measures the offset of the 33 tread points from the terrain. Over 43,527 samples the RMS discrepancy fell from 11.12 to 6.75 mm. Local extrema still reach −42.06 and +50.40 mm across rough patches. A rigid sole cannot conform to every rock. The controller uses the contact plane and does not deform each tread block around individual stones.

For a measure of jitter, the script reports the norm of $\mathbf x_i-2\mathbf x_{i-1}+\mathbf x_{i-2}$ in mm. This second difference includes intentional accelerations as well as solver changes. The table lists the largest within-run 99th percentile and largest individual sample in each rate group.

| Rate | Cases | Pelvis, p99 / peak | Ankle, p99 / peak | Knee, p99 / peak |
|---:|---:|---:|---:|---:|
| 30 Hz | 11 | 43.1 / 57.8 | 40.2 / 50.2 | 60.5 / 90.5 |
| 60 Hz | 51 | 22.6 / 47.5 | 20.2 / 42.6 | 31.9 / 68.1 |
| 120 Hz | 11 | 4.1 / 12.3 | 3.0 / 11.6 | 7.2 / 30.6 |

These stress peaks remain visible risks during abrupt reversals and over uneven ground. A separate [collision exercise](../../scripts/audit-crew.mjs) steers the commander into 32 possible interceptions along the collector path at each of three rates in assisted and manual play. All 192 attempts can continue after the commander clears the path. The minimum centre separation was 0.897 m. The longest holds were 46.0 s under deliberate obstruction and 19.35 s under the assisted sequence. The horizontal clearance envelope approximates the complete crew. The [hand and equipment audits](arms.md) test selected solid surfaces separately.

## How the crew approach a fixed task

The [surface controller](../../src/flight/eva.ts) walks the pilot onto the appointed spot while turning to face the work. A previous 16 mm stopping band left one small step to be applied in a single frame as the body switched to the prescribed core-sampling pose. The final approach now decelerates through the band and system checks require a residual below 0.17 mm on shared precision placements. This is a numerical continuity tolerance, far smaller than an astronaut could locate a boot in the field.

On the return from the reflector, the commander needs a clear way past both the moving pilot and Eagle’s ladder foot. The [visibility graph](../../src/flight/crewClearance.ts) tests them separately. The [walking regression](../../tests/walking.test.ts) measures each crew member’s distance outside the rectangular gear exclusion region, then tests the pilot's position change at the start of the first core.

### Manually placed flag

The commander may choose a safe standing location while leaving too little room for the pilot's final retreat. The [placement check](../../tests/flag-clearance.test.ts) retains the selected spot. In the pole frame the pilot traverses 0.379–1.723 m across the front and 0.567–0.665 m back. The check reserves that whole interval against the gear and solar-wind staff, checks the space occupied by the extending rod, and leaves the later observing position clear. An obstructed stance turns in 1.5° increments starting with the nearest alternatives. The pilot’s free walk also includes the planted pole as an obstacle.

For example, near $(-0.716,6.38)$ m in the local frame, the former retreat ended directly beside the north footpad at $(-0.003,4.10)$ m. Near $(0.930,10.105)$ m, one route brought the pilot’s centre within 0.292 m of the solar-wind pole. The regression includes both locations and a third close to the bulk-survey observation point. It checks the final pole insertion against the height of the terrain.

The [route check](../../src/flight/flagAccess.ts) reserves space for tasks where the hands and equipment need a prescribed path. A two-metre grid indexes the carry route, bench operations, scoop paths, foil recovery, instrument and core sites once on first use. Each candidate tests nearby line segments, avoiding a new simulation of later work on every approach. These are conservative clearance envelopes. They do not predict arbitrary future manual movement.

The test probes 4,320 combinations of range, bearing and heading. It also runs arrival, deployment, retreat and salute at three obstructed sites. At $(4.134,5.143)$ m the planned sampling traverse leaves no valid orientation. The crew retain both flag sections. A message asks the player to step clear of the route. Moving to $(6.52,8.47)$ m makes the same action available.

## Carrying the seismic package and reflector

The [crew account](https://apollojournals.org/alsj/a11/a11.clsout.html) mentions the rise at 110 h 57 min 53 s, a soft crater rim 23 seconds later and a possible reflector site at 110 h 59 min 03 s. That 70 s includes talking and scouting. The route in [operations](../../src/flight/operations.ts) uses 28.32 s of active motion to cover just over 20 m, peaking at 0.945 m/s. The two-load pose lasts longer if the player obstructs the pilot. Either player-selected time acceleration or a seek can carry the observer through this interval.

The [preliminary science report, chapter 4](https://www.lpi.usra.edu/lunar/documents/NASA-SP-214.pdf#page=78) gives lunar weights of 18.7 lbf on the left and 8.7 lbf on the right, adding 121.9 N. [AS11-40-5942](https://www.apollojournals.org/alsj/a11/AS11-40-5942.jpg) shows the pilot from behind with both elbows below the shoulders. The simulation puts the neutral handles 567 mm to either side of the body axis and 888 mm above the local support datum. At equal lateral offsets the difference in gravitational moments is $10\,\mathrm{lbf}\times4.44822\,\mathrm{N/lbf}\times0.567\,\mathrm m=25.2\,\mathrm{N\,m}$. The [posture model](../../src/world/moonwalk.ts) shifts the hips 31 mm right, tilts the trunk by up to 2.42° before gait corrections and bends both knees under load. These are fitted responses. The static moment helps illustrate the imbalance and excludes the inertia of the crew and moving loads.

The pilot skirts a steep depression in the procedural relief. The transcript does not give the crater's exact position. During each swing the sole follows a lift arc between fixed treads. The body follows the mean supporting height with the lift removed. Keeping the lift on the [individual boot](../../src/flight/eva.ts) lets the carried equipment respond to changes in support without raising the entire body over a hollow under the swinging foot.

The [model](../../src/world/instruments.ts) suspends each package from its own bar. Mass comes from lunar weight divided by $g_M$. Estimated inertia is $m(L^2/12+h^2)$ about a grip, with effective length $L=0.84$ m and centre of mass $h=0.415$ m below it. [Two damped responses](../../src/flight/toolMotion.ts) at 8 and 20 rad/s receive the boot heights, stride, acceleration and turn. [The hand response](../../src/world/toolGrip.ts) weights them by mass and inertia. The large cases use 76% of that excursion. Ground and boot planes then constrain each case separately. The arm and finger solvers grip the resulting bar. These support gains and inertia estimates are reconstruction choices. The game does not solve the internal pressure suit loads or measure exact muscle torques.

| 30 Hz route check | Earlier | Revised |
|---|---:|---:|
| Peak horizontal speed | 1.501 m/s | 0.945 m/s |
| Peak vertical pelvis speed | 2.966 m/s | 0.806 m/s |
| Peak knee speed | 6.097 m/s | 3.531 m/s |
| Peak knee bend | 119.3° | 95.0° |
| Time allotted | 19.89 s | 28.32 s |

The [carry regression](../../tests/instrument-carry.test.ts) starts at pickup. Repeating its 20.517 m crossing at 60 and 120 Hz gave peak knee speeds of 3.585 and 3.612 m/s, peak pelvis speeds of 0.912 and 0.935 m/s and grip-axis errors no greater than 4.17°. A separate [full approach from the rack](equipment.md#geometric-checks) starts earlier with the already moving crew. The observer gives the swinging cases a 1.742 m working radius during the crossing, steps in once the pilot settles and can still stop the pilot by blocking the path. The test covers guided passage, manual interception and release, saved motion and an 8× crossing that stops for the next action.

## Approach and ladder

The [pad approach](../../src/flight/gantry.ts) integrates a walk along the arm followed by individual rises into the command module. The [tread test](../../tests/gantry.test.ts) checks the compiled cabin overshoe against the deck and four risers at 240 Hz. This approach uses Earth gravity and the cabin footwear. The [lunar ladder](../../src/flight/ladder.ts) follows a separate schedule.

The [first exit account](https://apollojournals.org/alsj/a11/a11.step.html) and [closeout account](https://apollojournals.org/alsj/a11/a11.clsout.html) describe the porch, first tentative drop and return check, the pilot’s second attempt, two hoists and the commander clearing two lower rungs on the way back up. The [mission timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm) records the pilot’s egress at 109 h 39 min 57 s and surface contact at 109 h 43 min 16 s. Game seconds below exclude user holds. The mission clock compresses conversation, preparations and pauses. Grip and foot timings between reported events are reconstructions.

| Interval | Earlier duration | Current duration | Earlier peak boot speed | Current peak boot speed |
|---|---:|---:|---:|---:|
| Commander, hatch to free walking | 36.06 s | 62.066 s | 5.09 m/s | 1.44 m/s |
| Pilot, hatch to free walking | 8.53 s | 36.467 s | 5.09 m/s | 2.25 m/s |
| Commander, pad to cabin | 16.17 s | 24.02 s | 2.70 m/s | 1.93 m/s |
| Pilot, pad to cabin | 16.17 s | 24.02 s | 2.70 m/s | 2.24 m/s |

The [ladder audit](../../scripts/audit-ladder.mjs) measured the current speeds at 60 Hz on 21 December, after the [overshoe revision](suits.md#lunar-overshoes). The two inbound durations start at the pad. Inbound speed measurements include the 3.17 s approach, where the pilot sidesteps over the rim. The sideways swing accounts for his peaks in both directions.

Each outward sequence spends 10.201 s backing through the hatch, 14.218 s on eleven transfers and 1.147 s dropping to the pad. Only the commander holds the upper tread for an additional 6.75 s to [lower the equipment bay](mesa.md). The first drop reaches the footpad at 32.316 s. The commander tests the climb and then transfers left boot, voice call and right boot separately. The pilot makes an initial attempt 25.4 mm short before reaching the rung. Each ascent includes a 14.47 s climb with its initial jump and 9.55 s crawl. At 60 Hz all nine treads are visited during descent. Repeated samples at a rung move at most 0.023 mm and the largest fully engaged hand-marker error is 0.051 mm. The gloves can slide along a rail as intended. A grip-marker residual and the distance travelled along the rail are different measurements.

The [handoff regression](../../tests/gaitTransitions.test.ts) follows the same boot plane and compressed stance as manual movement resumes. At 60 Hz the single-frame changes at the two exits fell from 22.29 to 0.07 mm at the commander’s knee and from 80.88 to 0.18 mm at the pilot’s knee. The largest wrist step at the pilot’s exit fell from 59.98 to 0.47 mm. When the pilot has finished stowing the reel, waiting at the table until the commander starts sealing the box avoids an immediate reversal. The pilot’s wrist moved 0.60 mm as the basalt task finished and 0.54 mm as sealing began, down from 67.73 and 56.05 mm.

