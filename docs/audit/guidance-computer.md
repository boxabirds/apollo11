# Flying Columbia and learning both computers

21 December 2026 · [Training design](../training.md) · [Owner decisions](../decisions.md) · [Cabin roadmap](../roadmap-cabin-controls.md) · [Flight checks](flight.md)

## Try the first burn

[Medium](http://127.0.0.1:4197/?chapter=loi&level=medium) starts 3 minutes 35 seconds before ignition. [Hard with Cabin controls](http://127.0.0.1:4197/?chapter=loi&level=hard&cabin=1) starts 8 minutes 30 seconds before ignition. Start the selected chapter. The clock waits for the first input. These two starts use the same engine, guidance software, gravity and fuel model.

- In **Medium** wait for flashing **50 25** with **00204** in the top row. Press **PRO**. Watch pitch and yaw move about two degrees both ways and return. The crew completes the switch calls. A brief blank countdown at 35 seconds is expected.
- When **99 40** flashes about five seconds before zero, press **PRO** once. The computer starts the engine on schedule. The Director opens the view for the burn. The low and high points of the orbit show the effect of your decision. A second burn will lower the high point.
- Try missing the window. **Retry** returns to 12 seconds before ignition with the steering checks intact. Look for the flashing request again. **Pause → Practise a task** also lets you fly a successful step again, then return to your original flight.
- In **Hard** one player covers the three central panels. Start with **VERB 37 ENTR 40 ENTR**. **?** explains the current line. **L** finds the control. **D** demonstrates the line and counts it as crew work. Arrows move focus, **Shift** with an arrow selects a position, **Enter** operates the selection. You can also select the switch and choose its position by touch. **C** changes view and **Esc** hands the job to the crew.

## Which calls are yours

The [approach](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html) includes the actual manoeuvre pad. The [lunar orbit insertion journal](https://www.apollojournals.org/afj/ap11fj/12day4-loi1.html) records what Armstrong, Collins and Aldrin said. The [call list](../roadmap-cabin-controls.md#first-slice-lunar-orbit-insertion) gives the individual times. The [operations handbook](https://www.apollojournals.org/afj/aoh/aoh-v1-3-cont-disp.pdf) gives the control positions and indications. The [flight procedure](../../src/flight/cabinJob.ts) uses shorter explanations beside each call. The table separates the player's work in Hard from the remaining crew work.

| Checklist | Hard player | Crew and computer |
| --- | --- | --- |
| [F5-2](https://www.apollojournals.org/afj/ap11fj/a11csmoc/a11-csmoc-f5-02.jpg) | Select P40 using **VERB 37 ENTR 40 ENTR** at step 11. | The crew has loaded the target and completed the preliminary manoeuvre. |
| [F5-3](https://apollojournals.org/afj/ap11fj/a11csmoc/a11-csmoc-f5-03.jpg) | Check the backup drives, controller power and four gimbal motors. Set pitch and yaw trim. | Connect Main Bus Tie A. Supply both steering servos. Move the translation hand controller for the backup check. |
| [F5-4](https://apollojournals.org/afj/ap11fj/a11csmoc/a11-csmoc-f5-04.jpg) | Restore controller power. Check steering, gyros and indicators. Accept **50 18** with **ENTR** and request the steering test. Set up both direct supplies, helium valves, limit cycling and instrument scale. Open guard A and arm bank A. Set EMS MODE to NORMAL after the countdown blanks. | Return the controller to neutral. Run the steering test and check each excursion and return. Arm the hand controllers. |
| [F5-5](https://apollojournals.org/afj/ap11fj/a11csmoc/a11-csmoc-f5-05.jpg) | Accept **99 40**. After ignition open guard B and enable bank B. | Start on bank A and cut off under computer control. In Medium the crew enables bank B. |
| [F5-6](https://apollojournals.org/afj/ap11fj/a11csmoc/a11-csmoc-f5-06.jpg) | Secure both banks and four motors. Press **PRO** at **16 40**. Read the three residuals under **16 85**, isolate direct power and release the display. Use **VERB 82 ENTR** to check the orbit. | Switch off the two servo supplies and disconnect the bus tie. The computer calculates the remaining velocity change and orbital heights. |
| [F5-7](https://www.apollojournals.org/afj/ap11fj/a11csmoc/a11-csmoc-f5-07.jpg) | Read the orbit under **16 44**, press **PRO**, then **00 ENTR** when 37 flashes. | The computer returns to P00. |

The [input check](../../tests/insertion.test.ts) compares the Hard flight with an independent sequence of 55 accepted inputs. They comprise 20 keypresses, 33 switch and trim actions and two guard lifts. Grouping the keys by computer request and treating the guard as part of the switch gives 42 pilot checks. The same test verifies that Medium asks for exactly two actions, both **PRO**, on F5-4 and F5-5. The page changes from F5-4 to F5-5 after the EMS switch moves. The orbit request at the foot of F5-6 returns its values at the top of F5-7.

This covers the lines implemented for the pilot. Separate guard lifts and the indicator selector are training aids. The trim values come from the recorded calls. Several printed checks are still outside the simulation, including individual circuit breakers, the recorder, the propellant checks during thrust and the full post-burn equipment reset.

The bank lettering in the transcript is ambiguous. We follow the journal editors' interpretation of A first. Reading all three panels from one seat, advancing between calls, combining roles and failing a late approval are training choices. The crew times in the code give the automated sequence. A person may work faster. The camera moves for legibility. Some switches represent procedural checks and interlocks. A full electrical or hydraulic model and hand contact for every call remain open.

## What runs

[Comanche 055](https://github.com/virtualagc/virtualagc/tree/357ffb6a8e020c46e06df28e63cd9407fe25a968/Comanche055) runs in Columbia. [Luminary 099](https://github.com/virtualagc/virtualagc/tree/357ffb6a8e020c46e06df28e63cd9407fe25a968/Luminary099) runs in Eagle's exercises. [Rebuilding the images](../../scripts/agc-programs.mjs) verifies the public domain listings and places 36 banks of 1,024 words in numerical order. The program images are part of the offline game.

The [Block II processor](../../src/agc/blockII.ts) runs 2,048,000 / 24 memory cycles per simulated second. Instructions, extra code, bank selection, both zeros, timer requests and interrupt state follow the [assembly manual](https://www.ibiblio.org/apollo/assembly_language_manual.html) and [hardware notes](https://www.ibiblio.org/apollo/developer.html). Saves include pending instructions, key contacts, the fractional cycle, 2,048 erasable words, channels and display relays. The flight program images are shared. Addresses, channels and bit masks below are octal.

The [keyboard](../../src/agc/dsky.ts) sends key codes on channel 15. **PRO** closes a separate contact, clearing 20000 on channel 32. A contact lasts 55 ms, or 180 ms for PRO, followed by a 50 ms gap. This lets someone type without waiting for an interrupt between keys. Channel 10 drives the display relays. The computer can flash the verb and noun while keeping the three register rows visible. The procedure waits for pending writes to drain at NOUT (1016). The [trainer](../../src/agc/school.ts) checks the display and the computer state after the input.

## What the computer controls in flight

The [Columbia load and accelerometers](../../src/flight/loiComputer.ts) and [flight integration](../../src/flight/cabinFlight.ts) couple one live job to [P40](https://www.ibiblio.org/apollo/listings/Comanche055/P40-P47.agc.html). The operating system, displays, steering test, command to fire, cutoff, residuals and [orbit check](https://www.ibiblio.org/apollo/listings/Comanche055/R30.agc.html) run from the original program.

- **Setup.** Start from a constructed post-P30 memory load. Mission time is in hundredths of a second at 24 and 1204. The two navigation states start at E3,1554 and E3,1606. The reference matrix at E3,1735 is identity in the training frame. X is retrograde at ignition and Z is radial up. E4,1425 holds the reference to the landing site. The time of ignition is at E7,1412. The planned position and velocity at ignition start at E7,1631 and E7,1637. The impulsive target is at E7,1645 and E7,1404 in inertial and local coordinates. See the [erasable assignments](https://www.ibiblio.org/apollo/listings/Comanche055/ERASABLE_ASSIGNMENTS.agc.html).
- **Target.** Integrate the planned thrust in a rotating orbital plane and undo the first-order turn used by S40.1 to obtain a P30 target. The exercise uses the simulator's 075:49:50.40 and −2889.4, −390.5, −77.9 ft/s. The [actual pad](https://www.apollojournals.org/afj/ap11fj/11day4-approach.html) gives 075:49:49.65 and −2889.7, −394.4, −68.6 ft/s. A manual load in the P30 exercise stays in that exercise.
- **Steering.** The [stroke test](https://www.ibiblio.org/apollo/listings/Comanche055/TVCSTROKETEST.agc.html) commands pitch at 54 and yaw at 53. The actuator accumulates changed pulse counts at 85.41 arcseconds per pulse. Check positive and negative excursions and the return on both axes. The training motors follow the commands directly. The flight model still provides the thrust direction during the burn. Closing the full attitude and autopilot feedback loop remains open.
- **Thrust.** Channel 11 mask 10000 commands ignition and cutoff. The flight also checks the time window, enable circuit and motors. It samples the computer through the current hundredth at ignition without extending the input deadline. During thrust the integrator supplies propulsive velocity change from exhaust velocity and mass ratio. Transport the basis through pitch, yaw and orbit motion. Feed the three [accelerometer counters](https://www.ibiblio.org/apollo/listings/Comanche055/SERVICER207.agc.html) at 37–41 in pulses of 0.0585 m/s. Exclude gravitational acceleration.
- **Independent indication.** The entry monitor counts the magnitude of propulsive change from the pad's +2910.8 ft/s. The engine model includes tail-off in total impulse. The monitor has no independent backup cutoff circuit here. The [journal](https://www.apollojournals.org/afj/ap11fj/12day4-loi1.html) records −6.8 ft/s after shutdown. This is a useful comparison with the simulated reading.
- **Orbit.** Verb 82 reports far then near height in tenths of a nautical mile above the landing site reference. The external view reports near then far in kilometres above the mean radius. The simulator gives 170.6 and 61.5 nmi from the computer in the touch run and 112 × 315 km from the orbit integrator. Navigation propagation, reference radius and gravity differ. The crew reported 169.6 and 60.9 nmi on the flight.

## Exercises with the original programs

Select **Hard**, then **Computer training** on the start screen or while paused. Direct starts open [Columbia](http://127.0.0.1:4197/?computer=cm) or [Eagle](http://127.0.0.1:4197/?computer=lm). The practice computer is isolated from the flight. In either flight level, open **Help → Practise this command with flight paused** on a computer step. Work with a copy of the instrument, then return to the same instruction. The real command remains yours. An unfinished key sequence starts at its checkpoint. Ignition practice includes the approach to the five-second window. **Try it myself** after a demonstration goes back to the first step the crew performed. Only completing a whole exercise yourself adds a tick. **Show me** operates the same keys. **Retry step** restores the checkpoint. Free practice accepts commands outside the current exercise. The [Apollo 11 manual](https://www.ibiblio.org/apollo/Documents/AcElectronicsApollo11.pdf#page=110) gives the crew displays and codes. These exercises teach the documented subset below.

| Computer | Exercises at e4ce238 | Boundary |
| --- | --- | --- |
| Both | Six per craft. Lights and digits, monitor and release, time entry with errors and correction, octal inspection of TIME1, recovery from a cold start with 01107, P52 reference selection | P52 ends at the star request before optical acquisition and marking. |
| Columbia | Four more. P30 manual vector load through P40, direct P40 selection and steering test, P40 ignition, residuals and orbit check through P00 | The post-cutoff exercise starts from a completed crew burn. Fly the chapter for the switches and actual burn. |
| Eagle | Eight more. V82, missing inertial platform in P63, P63 setup, 1202 and 1201 recovery, P12 setup, P63 and P12 ignition | The ignition drills finish at the command to start. Eagle's live descent and ascent still use the flight model. |

The [Eagle load](../../src/agc/trainingLoad.ts) transforms the simulated lunar orbit into a local inertial basis at the event. It uses the LM-5 site vector and approximate up and pole directions at the two epochs. Read the [LM-5 prelaunch load](https://www.ibiblio.org/apollo/Documents/Luminary99PadLoads.pdf) alongside [Luminary's address table](https://www.ibiblio.org/apollo/listings/Luminary099/ERASABLE_ASSIGNMENTS.agc.html). The 70 words at 2402–2507 supply braking, approach and ignition constants. ZOOMTIME at 3422 is 5050 octal, or 26 seconds. The landing time comes from the simulation. [P63](https://www.ibiblio.org/apollo/listings/Luminary099/THE_LUNAR_LANDING.agc.html) solves its own ignition time. The exercise requires the landing antenna to move to position 1 and models the radar service interrupt. The ALT lamp warns that there is no measured height yet. This is a pre-ignition case without a radar lock.

For 1202, occupy all eight core sets before requesting a job. For 1201, occupy all five vector accumulator areas. The original [executive](https://www.ibiblio.org/apollo/listings/Luminary099/EXECUTIVE.agc.html) raises the alarm and restarts. The trainee reads the code, acknowledges it and verifies a fresh calculation. This isolates resource exhaustion. The electrical cause and exact timing of the flight's rendezvous radar interference remain outside the exercise.

The three ignition drills run the preparation procedure once and advance the computer clock to 12 seconds before the event. The offline build caches this state and the first settled reading after cutoff in a crew flight. The checkpoint at the flashing request allows another attempt within seconds. Repeated failure must preserve the computer, contact state and time available for the decision.

## Reproduce the comparison

Run from the project root with Node and the project dependencies. The optional native check also needs a C compiler and Node-API headers. Set `NODE_INCLUDE_DIR` if the directory containing `node_api.h` is outside the Node installation. The reference build was tested on macOS. It compiles pinned [yaAGC sources](https://github.com/virtualagc/virtualagc/tree/357ffb6a8e020c46e06df28e63cd9407fe25a968/yaAGC) in a temporary directory and removes them on exit. The game and normal build contain no reference CPU.

```sh
node --import tsx --test tests/{agc,lessons,insertion,cabin-guide,cabin-sight}.test.ts
node --import tsx scripts/check-computer.mjs --native
```

The [comparison script](../../scripts/check-computer.mjs) verifies SHA-256 digests of external data before use. [webAGC](https://github.com/michaelfranzl/webAGC/tree/0575ea7a1231e3948bae7d2c22a6ac146da0c38d) supplies the three independent binaries. Without `--native` its older WebAssembly build checks 23 exercises. It skips the last part of P63 because it predates the radar interrupt in yaAGC. Use the native check for all 24. For an offline comparison, append a directory holding `Comanche055.bin`, `Luminary099.bin` and `Validation.bin`. Put `yaAGC.wasm` there for the older check or the four files named in the [native builder](../../scripts/agc-reference.mjs) in a `cpu26` subdirectory.

On 21 December both 36,864-word flight images agreed word for word after accounting for parity and physical bank order. We ran each CPU from cold, delivered the same external loads, keys, discretes and accelerometer pulses and compared central registers 0–7 and the engine bit **after every memory cycle**. After each run call we compared all 2,048 erasable words and display relays 1–12. A different result stops the check. The initial 22 exercises produced identical results with fetched and cached sources. The 24-exercise run used the same verified inputs from disk.

| Trace at e4ce238 | Memory cycles | Observed agreement |
| --- | ---: | --- |
| Validation binary | 6,000,000 | First six million cycles |
| Basic commands, each craft | 2,577,066 | Lamp test, alarms, monitor, release and idle |
| Columbia practice | 105,833,238 | 10 exercises, 52 steps |
| Eagle practice | 65,251,832 | 14 exercises, 66 steps including both alarms and radar service |
| Medium, automatic crew | 51,935,288 | Engine on at 19,268,044 and off at 49,777,311 |
| Hard, automatic crew | 76,654,933 | Engine on at 43,980,577 and off at 74,490,699 |

| Automatic flight | Flight burn | Remaining change on the three axes in ft/s | Entry monitor in ft/s |
| --- | ---: | --- | ---: |
| Medium | 357.533 s | +0.2, 0.0, −0.9 | −6.73 |
| Hard | 357.550 s | +0.1, +0.2, −0.9 | −6.89 |

The command edges are processor cycles. Flight times include quantisation at the physics step. Agreement checks processor execution under these inputs. Both comparison runs share the same spacecraft model and starting loads. Independent flight data remains necessary for judging those inputs. Full optics, navigation, other burns, entry, rendezvous and Eagle's powered flight still need live integration and procedure tests.

## Headless browser checks on 21 December

These runs used one headless Chrome at a time on the M5 Max. After the local assets were ready, Playwright disconnected the profile from the network. [Public links](../../scripts/check-training-links.mjs) used default settings. The longer [instrument checks](../../scripts/check-insertion.mjs) and [practice checks](../../scripts/check-training.mjs) skipped the introduction. A simulated touchscreen verifies tap input and layout. It does not measure a physical phone.

| Build | Check | Result |
| --- | --- | --- |
| `841ec989593f06f` | Hard, Guided via Automatic, keyboard and 390 × 844 touch | Both completed 42 checks, returned the computer to P00 and repeated ignition from 12 seconds out. |
| `841ec989593f06f` | Hard, Checklist, keyboard | Completed the same 42 checks using arrows to move focus. |
| `cf3ebf24ef8cc79` | Hard, Hints, mouse | Operated the projected controls on all three panels. Used a copy for help, watched the crew, then entered the command. All 42 live checks passed. |
| `cf3ebf24ef8cc79` | Fresh profiles | Both chapter links went through the first briefing. The two training links opened the right programs. Inspect Eagle opened the moonwalk. |
| `cf3ebf24ef8cc79` | Training, 1280 × 832 keyboard | Completed all 24 exercises. A deliberately missed P63 ignition returned to flashing 99 62 and a successful repeat. Practising from pause preserved the whole flight. |
| `d9a705d2c84a7f1` | Training at 390 × 844 | All 24 exercises passed with touch, including a late P63 attempt and retry. |
| `b1c887aecb71009` | Medium, keyboard and 390 × 844 touch | Missed zero, retried at −12 s and completed both PRO requests. The orbit measured 111,766 × 315,075 m on both runs. |
| `b1c887aecb71009` | Hard, 844 × 390 touch and 390 × 844 touch with Hints | Both completed 42 checks. The resulting orbit measured 111,766 × 315,072 m. |
| `b1c887aecb71009` | Hard, Guided, mouse and one demonstration | The crew demonstrated the pitch control. The player completed 41 checks. Practice returned to the ignition request at −12 s. |
| `b1c887aecb71009` | Hard, Esc at the first control | With no pilot checks the crew completed insertion at 111,765 × 314,832 m. |
| `79849cf80ac0f5a` | Hard, Checklist, keyboard | Recovered from a wrong input. Passed all 42 pilot checks, with the panel references advancing from F5-2 to F5-7. Orbit 111,766 × 315,073 m. Practice returned to −12 s. |
| `79849cf80ac0f5a` | Medium, keyboard, practice during flight | Practised on a copy, returned to the same countdown, missed zero and retried at −12 s. Both PRO requests succeeded. Orbit 111,766 × 315,075 m. |

The first four Hard pilot runs finished with 111,766 m at the low point and 315,071 to 315,075 m at the high point. Each showed +00002, +00000 and −00009 on the residual display and −6.7 ft/s on the entry monitor. Each replay preserved the original orbit, clock and computer. One early touch test tried to select a moving switch where the bottom card covered it. The test now waits for the control to settle over the canvas and fails if it stays obscured.

Run each command separately against a local test server. Playwright uses a fresh browser context and leaves the normal profile alone.

```sh
node --import tsx scripts/check-training-links.mjs
ALL=1 node --import tsx scripts/check-training.mjs
ALL=1 TOUCH=1 node --import tsx scripts/check-training.mjs
node --import tsx scripts/check-insertion.mjs
COPY=1 node --import tsx scripts/check-insertion.mjs
HARD=1 TOUCH=1 node --import tsx scripts/check-insertion.mjs
HARD=1 GUIDE=Checklist node --import tsx scripts/check-insertion.mjs
HARD=1 MOUSE=1 GUIDE=Hints COPY=1 node --import tsx scripts/check-insertion.mjs
HARD=1 MOUSE=1 GUIDE=Guided DEMO=1 node --import tsx scripts/check-insertion.mjs
HARD=1 CREW=1 node --import tsx scripts/check-insertion.mjs
COPY=1 node --import tsx scripts/check-insertion.mjs
HARD=1 TOUCH=1 VIEWPORT=844x390 SHORT=1 node --import tsx scripts/check-insertion.mjs
```
