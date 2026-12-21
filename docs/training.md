# Flying with the guidance computer

[Decisions 4, 5 and 12](decisions.md) · [Cabin plan](roadmap-cabin-controls.md)

The player can ask for help while doing the job, make a consequential mistake and try the same action again. A demonstration counts as crew work. Fly the same step yourself to practise it. The [first job and practice exercises](audit/guidance-computer.md) cover part of this design. The [plan](plan.md#hard-mode-fly-the-cabin-controls) tracks the remaining work.

## Medium at lunar orbit insertion

The crew has turned Columbia around to slow it into orbit. The Moon fills the windows. The engine needs to steer first and light at the right moment. There is one handover for the whole job.

| Moment | What the player sees or does | What changes |
| --- | --- | --- |
| Approach | “You’ll check engine steering and authorise ignition.” The crew sets up the engine. | The existing heads-up gives time to orient. The Director glides to the panel before the player is asked to use it. |
| Engine steering | The computer offers a test with flashing **50 25** and **00204**. Press **PRO**. Watch pitch and yaw swing each way and settle at trim. | The test moves the nozzle. Guidance explains why it must be able to steer. A missed test can be retried at the offer. |
| Countdown | The crew handles the remaining switch calls. The display briefly goes blank 35 seconds before ignition. | Explain in advance that this is expected. Skip uneventful waiting at the normal adaptive rate. Give the player time to read the display at normal speed. |
| Authorisation | The player waits for **99 40** to flash five seconds before ignition, then presses **PRO** on the computer or uses its labelled shortcut. | The computer fires at the planned instant. An early press cannot pre-authorise a future request. A missed window fails the task. |
| Burn and result | The Director shows the engine firing and then the captured orbit. The crew monitors thrust. | Show the computed low and high points of this orbit and what the next burn needs to change. The computer performs the normal cutoff as it did on the flight. |
| Another try | “Ignition missed. The computer needed PRO while 99 flashed.” **Retry** returns just before the request. | Keep the successful test. No coast, repeated briefing or menu trip. **Repeat test** remains available to repeat the whole exercise. |

The real procedure is in the [CSM Operations Checklist F5-4](https://apollojournals.org/afj/ap11fj/a11csmoc/a11-csmoc-f5-04.jpg) and [F5-5](https://apollojournals.org/afj/ap11fj/a11csmoc/a11-csmoc-f5-05.jpg). The [Flight Journal](https://www.apollojournals.org/afj/ap11fj/12day4-loi1.html) records the calls at 075:46, 075:49 and 075:55. Assigning these calls to one player, choosing a shorter teaching interval and scoring a missed window are training choices.

### One control language throughout the flight

- The existing grey crew label changes to orange at handover. Only the control the player owns is orange. Give one goal and one visible result. Use the handover tone once.
- Keep the flight visible. Explain the instrument in plain language beside it. **?** restores the keys and the task card gives the reason. **Esc** hands the job back to the crew. **C** still changes views. Space remains pause. Looking around must never operate a key.
- Let the player watch the test without the camera pulling away. Use the existing camera glide and return to the exterior after authorisation. Keep the display legible on a tall screen and allow touch operation.
- Keep dates, hardware behaviour and radio calls separate from training messages. No invented historical transmissions or random failures. The real display, engine and resulting orbit determine success.

### Carrying the skill forward

The approved trial ends at the first orbit. A later return burn could reuse **PRO** with less prompting. Docking already teaches matching relative velocity. An instrument cue could identify excess closure before the player corrects it with the jets. On descent, the player could read the guidance alarm, check that guidance is still working, then fly the existing final approach. The point of each challenge is to use the indication to fly, with no quiz between the indication and the action.

## Hard training

Hard with **Cabin controls** makes the player responsible for the complete procedure for each implemented job. The same instruments and physics serve Medium and Hard. Help can name the next instrument, find it, explain the reading, or show how the crew operates it. It never moves ignition. A missed burn restores a short lead-in on request. Select the earlier checkpoint to practise a longer sequence.

1. Teach the keyboard and display (DSKY). Practise verb, noun, program, signs, digits, Enter, Proceed, Clear, Key Release and Reset. Read the three registers, units, scales, activity, flashing requests and status lamps. Use editable entries, correction, refusal and recovery.
2. Fly the command module computer. Start with the steering check and ignition in P40. Include the preceding target and manoeuvre programs, monitored data, residuals, orbit checks and return to idle. Carry these skills into navigation, alignment, midcourse changes, return and entry.
3. Fly Eagle’s computer. Add alignment and rendezvous, descent targeting and landing, the historical overload alarms and their recovery, ascent and rendezvous. Use the spacecraft’s own program and sensors.
4. Test the original software with the relevant inputs and outputs. Compare displays, timing, program changes, alarm handling and commands against repeatable traces. Record the spacecraft inputs that are approximations. Save, rewind and retry must also restore the computer. Training coverage stays open until each operation can be performed, diagnosed and repeated.

The [Virtual AGC project](https://www.ibiblio.org/apollo/yaAGC.html) documents the Block II emulator. The [source archive](https://github.com/virtualagc/virtualagc) includes the command module and lunar module programs. An emulator alone does not provide sensors, crew procedure or teaching. Verify each connection to the flight model before attributing a result to flight software.

## What to test

- Complete the first job with the keyboard, by touch and with the crew. Observe one handover and a smooth view of the result. Verify that automatic play stays unattended.
- Deliberately press early, wait too long, then retry twice. Compare clock, computer state, fuel, steering, warnings and view. Verify no duplicated audio, no earlier successes lost and no limit on attempts.
- Save before authorisation, resume offline and complete it. Rewind through the decision. Repeat a successful action. Compare the resulting orbit with the reference flight.
- Leave the cabin, change view, use help and give control back during the countdown. Check that time and the computer agree and that a view change cannot count as authorisation.
- Apply the same short retry test to each player action throughout the flight. A checkpoint that only restarts a long phase needs a closer restart point.
