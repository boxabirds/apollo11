# Apollo 11

Fly from the access arm at Pad 39A to the Sea of Tranquility and back to the Pacific. Choose the flag, fly with a simulated crew and use the field guide to examine the spacecraft and the experiments.

[Play locally](http://127.0.0.1:4196/) · [Voice comparison](http://127.0.0.1:4196/listen.html) · [Schedule and feedback](docs/plan.md) · [Engineering reports](docs/audit/)

## Play on this Mac

Double-click [Play Apollo 11.command](Play%20Apollo%2011.command) and keep the terminal window open. The launcher uses the installed copy in `dist/` and Node.js. From a terminal, `npm run play` serves the same build at [127.0.0.1:4196](http://127.0.0.1:4196/). Reload the browser after rebuilding. A second server with `PORT=4197 npm run play` gives you an independent practice save.

Choose **Easy** for automatic assists, **Medium** for manual timing with crew tips and guardrails, or **Hard** to rely on your instruments. The orange control calls out the next action when guidance is on. On the Moon, follow the commander from the footpad, test the climb back up and lower the first boot. Use **Enter** to work and **Space** to jump.

| Try this | What to look for |
| --- | --- |
| [Lunar orbit insertion in Medium](http://127.0.0.1:4197/?chapter=loi&level=medium) | Press PRO to test steering. Watch both needles return. Press PRO again when **99 40** flashes to authorise ignition. |
| [Cabin controls in Hard](http://127.0.0.1:4197/?chapter=loi&level=hard&cabin=1) | Operate Columbia’s three main panels, select P40, fly the burn and measure your orbit. [Checklist and flight data](docs/audit/guidance-computer.md) |
| [Columbia’s computer](http://127.0.0.1:4197/?computer=cm) and [Eagle’s computer](http://127.0.0.1:4197/?computer=lm) | Practise the real keypad and programs offline. Try the lamp test with **VERB 35 ENTR**, or rehearse the short ignition window. |
| [Third stage restart](http://127.0.0.1:4196/?chapter=park) | Watch the ground track, Earth’s shadow and the rising Sun. |
| [Transposition and docking](http://127.0.0.1:4196/?chapter=separate) | Turn Columbia around, approach Eagle and capture the drogue. |
| [Earth orbit from inside Columbia](http://127.0.0.1:4196/?chapter=park&view=cockpit) | Look out toward Earth. Press V to move outside again. |
| [Landing from Eagle](http://127.0.0.1:4196/?chapter=final&view=cockpit) and [ascent](http://127.0.0.1:4196/?chapter=return&view=cockpit) | Follow the angle scale on the commander’s window and the surface beneath you. |
| [Powered descent](http://127.0.0.1:4196/?chapter=pdi) | Follow braking, pitch-up, target sink rate and the soil moving beneath Eagle. |
| [First step](http://127.0.0.1:4196/?chapter=landed) | Watch the boot print form and inspect the tread. |
| [Equipment bay](http://127.0.0.1:4196/?eva=station) | Unload the work table, prepare the solar wind collector and deploy the flag. |
| [Inspect Eagle](http://127.0.0.1:4196/?eva=inspection) | Watch the camera handover from both helmets or from above. [Compare the five views](docs/audit/moonwalk-views.jpg). |
| [Soil cores](http://127.0.0.1:4196/?eva=cores) and [basalt](http://127.0.0.1:4196/?eva=basalt) | Guide the hammer, seal the tubes and inspect a piece of mare basalt under a moving light. |
| [Entry](http://127.0.0.1:4196/?chapter=service) and [recovery](http://127.0.0.1:4196/?chapter=splash) | Align the heat shield, deploy parachutes, release the mains and right the capsule. |

A chapter link selects a starting point. Starting a new flight replaces the previous autosave for that browser profile and address. **Resume** continues an existing save. Select the **mission clock** to preview a time, pick an event or enter a signed time such as `T−000:00:06.25` or `109:24:15`. The clock follows a guided reconstruction and lets you return to your original flight.

In **Hard**, select **Cabin controls** for the first burn into lunar orbit. The usual controls apply elsewhere. **Computer training** is available from the Hard start screen and pause menu. During a computer command, open Help to practise on a copy of the current computer. The mission stays paused. **Show me** demonstrates the command. **Try it myself** lets you fly it.

A late ignition fails the task. **Retry** takes you back to the countdown with the earlier checks complete. To repeat a task you already passed, pause the flight and choose **Practise a task**. Return to the original flight from the pause menu.

## Watch and take photos

Choose **Present** on the main menu for an uninterrupted flight with sound. [Start at the launch tower](http://127.0.0.1:4196/?present) with `?present` or use `?present&t=HHH:MM:SS` for a specific mission time. The hours count from liftoff and can exceed 24. Direct links can start silently under browser autoplay rules. Present leaves the saved flight alone.

- [Final descent](http://127.0.0.1:4196/?present&t=102:45:32) starts just before touchdown.
- [First step](http://127.0.0.1:4196/?present&t=109:24:13) shows the boot leaving the footpad. [Inspect the overshoe](http://127.0.0.1:4196/?learn=overshoe) and move **Ankle bend** to see how the cuff moves.
- [Outward coast](http://127.0.0.1:4196/?present&chapter=outward) follows the receding Earth and the route to the Moon.

The multiplier fades out at real time. The mission clock appears briefly at key events. Press **Esc** or hold a finger on the picture to pause. Choose **Resume**, **Photo mode**, **Copy link at current time** or **Return to main menu**.

**Copy link at current time** is also in the pause menu of a flight, and **Copy link** in the mission clock copies the time selected there. The link plays Present from that mission time. It does not carry your own flight.

During flight or Present, press **H** to freeze the view. Drag or use the arrows to pan, scroll or pinch to zoom, and press **Q** or **E** to roll. **G** toggles the grid and **0** resets the view. **Save PNG** downloads the clean picture to your device. **Done** or **Esc** restores the original view and playback state.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Confirm an action | Enter | Orange action button |
| Move between cabin controls | Arrows to focus, L to find the requested control | Tap a control or Find |
| Choose a switch position | Shift with an arrow, then Enter | Tap the switch, then the position |
| Get help or watch the crew operate a control | ? or D | Help or Show me |
| See instructions | ? | Tap Hands on |
| Walk and turn on the Moon | W forward, S backward, A and D turn, Shift+W to lope | Stick forward or back. Turn with the stick. Push fully forward to lope. |
| Sidestep | Q and E or Shift+A and Shift+D | Side arrows |
| Choose a moonwalk view | Shift+C opens Views, C cycles, V toggles a helmet | Tap Views when both astronauts are outside |
| See both checklists and change who walks | Shift+T opens Tasks | Tap Tasks |
| Jump on the Moon | Space | Jump |
| Close or brake during docking | E or Q | Hold the corresponding flight control |
| Move camera | Drag to orbit, Shift-drag to pan, scroll to zoom | Drag, two-finger pan, pinch |
| Cockpit | V toggles the window view, drag to turn your head | Tap Cockpit or Exterior |
| Camera and playback | C changes view, R opens speed, N advances to next event | Use the flight controls at the top right |
| Inspect a specimen | Drag to turn, + and − zoom, L changes light, 0 resets | Turn, pinch or use the inspection tools |
| Study a part | K, then click it | Tap the graduation cap, then the object |
| Dismiss a prompt and let the crew fly on | Esc | Let the crew carry on |
| Hide live controls | Tab, then Tab or Esc to return | Menu, then tap to return |
| Pause a presentation | Esc | Touch and hold the picture |
| Take a photo | H, then Enter to save | Pause, choose Photo mode, then Save PNG |
| Instruments, mute, settings and menu | I, M, comma and Esc when no prompt is showing | Gauge, speaker, gear and menu |
| Play or pause | P | Play button in the top bar |
| Go back or forward 10 seconds | [ or ], add Shift for one minute | Top bar arrows |
| Move to a particular time | Drag the top slider or select the clock | Drag the slider or tap the clock |

When both astronauts are outside, open **Views**. Choose either helmet or **Together** for both men with the horizon behind them. When they are far apart it puts one in the foreground and the other beyond him. Beyond 7 m you can also choose **Follow commander** or **Follow pilot**. A follow shot opens to both men when they come within 5 m. You can pause and switch angles to compare the same moment. Automatic switching between astronauts is off until you choose a minimum of 20 or 30 mission seconds in **Views**.

You keep control of the same astronaut when you switch cameras. To change walkers, bring them within 6 m with both on the ground. Open **Tasks** and choose **Walk as pilot** or **Walk as commander**. The crew finish the current job before handing over.

**Your turn** marks a required step. Play or the orange action continues the flight. For continuous playback, check **Auto play** in Settings. Select **Take control** to fly again.

The arrows can replay roughly two minutes of your recent movement in the current session. The full-flight slider and typed times use a guided reconstruction. The first jump keeps your original flight available under the clock.

**Learn** pauses the flight. Select a component, a flight reading, the terrain or the sky. Switch between Plain English and Technical, follow a source or search the library. Try the [oxygen controller](http://127.0.0.1:4196/?learn=rcu), [glove experiment](http://127.0.0.1:4196/?learn=grip-test) or [overshoe tread](http://127.0.0.1:4196/?learn=overshoe). The diagrams, formulas, selected photographs and audio comparisons are local. External references need a connection.

## Sound

Use the speaker to set master volume, music level, radio, tones and captions independently. **Authentic mission voices** cues NASA recordings at corresponding events. Extra guidance has written captions. **AI voices for game guidance** adds clearly marked synthetic dialogue. Both options start enabled and can be switched independently. The [listening page](http://127.0.0.1:4196/listen.html) compares the original tape, a synthetic reading of the same phrase and two readings of a game cue. [Source reels and transcript decisions](docs/audit/voices.md) explain what was shortened and why.

Put MP3s directly in `music/launch/`, `music/orbit/`, `music/landing/` or `music/moon-walk/`, then rebuild. Orbit music continues through final descent. A piece from `music/landing/` plays once on lunar touchdown and once on water contact. The splashdown music can finish over the mission report. Use its speaker button to fade the music out early. The moonwalk track also plays once. A folder with several tracks makes a random choice and avoids consecutive repeats. Music defaults to 17.64% gain. The two earlier defaults migrate automatically. Custom levels stay as saved.

## Offline and mobile

- The local server uses the loopback address. It needs no internet access, CDN, API key or speech service. Select **Settings → Offline play** and wait for **Ready** to confirm the browser has its own complete copy. If an update stops midway, the browser keeps the previous working build and retries missing files on reconnection.
- To take a separate local copy, run `npm run portable` after building. Unzip `artifacts/Apollo-11-local.zip` and follow [PLAY.txt](docs/PLAY.txt). The archive contains one verified version, the server and the Mac launcher. It excludes saves and development files. The packaging command uses the system `zip` and `unzip` tools.
- On a phone or tablet, serve the contents of `dist/` over HTTPS on a trusted host and open that address in a browser with [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API) enabled. The Mac's loopback address is local to the Mac. Use the browser’s [install or home screen option](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) where available. Launch the installed version and wait for **Ready** there before disconnecting. Adaptive quality is the default.
- Browser storage is per origin. Clearing site data removes saves, settings and cached files. [Browser storage limits](https://webkit.org/blog/14403/updates-to-storage-policy/) also apply to installed web apps. Keep the local copy if you will be travelling without internet.

## Develop and verify

The tested development environment uses Node.js 24 and Chrome with hardware WebGPU. On a fresh machine, `npm ci` restores dependencies from the lockfile. Existing packed assets are sufficient to build. No model weights are required to play.

```sh
npm run dev
npm run check
npm test
npm run build
npm run play
```

The production build stages files in `.local/publish/`, calculates SHA-256 digests, installs the worker and index last, then clears the published staging copies. The small `.local/rehearsal/` cache speeds up subsequent builds. [Versioned inputs and recovery instructions](scripts/inputs/README.md) cover optional asset regeneration. Use the production server for offline tests. A rebuilt archive can be checked with `node scripts/check-portable.mjs`.

- [Sculta](https://github.com/wrong-nebula/sculta) generates the rigid assemblies and suit patterns from [procedural designs](models/). Run `npm run models` or rebuild a single assembly with `node scripts/models.mjs gripGauge`. The exporter checks the solids and writes inspectable Sculta source, GLB and PNG previews in `artifacts/models/`. Packed meshes go into `public/assets/models/`.
- `npm run flag-motion` regenerates the compressed flag sequence. [Geometry and cloth](docs/audit/surface.md) describes the spatial transform, temporal differences and measured reconstruction error. [Gait](docs/audit/gait.md), [joint limits](docs/audit/arms.md) and [hardware](docs/audit/suits.md) cover the live crew models.
- The [flight code](src/flight/), [WebGPU passes](src/gpu/), [world](src/world/) and [guide](src/learn/) are separate. The engineering reports give reproducible commands and references for each model.
- [Compare the guidance computers](docs/audit/guidance-computer.md#reproduce-the-comparison) with the original programs using `node --import tsx scripts/check-computer.mjs --native`. This optional comparison requires a compiler. The game and normal builds work offline.
- Run `node scripts/check-offline.mjs` to interrupt an update, then recover and relaunch offline. With the game served locally, run `node --import tsx scripts/check-flight.mjs http://127.0.0.1:4196/` to fly the guided mission. Prefix the command with `TOUCH=1` for emulated touch or `QUIET=1` to omit screenshots while measuring frame times.

## Historical scope and credits

This is an educational reconstruction with fictional crew avatars. The flight dynamics, crew poses, material response, audio cues, weather and camera views use models of differing fidelity. The simulation compresses time and selects representative samples and experiments. See [launch](docs/audit/launch.md), [orbits](docs/audit/orbits.md), [light](docs/audit/lighting.md), [power](docs/audit/power.md), [landing](docs/audit/landing.md), [entry](docs/audit/entry.md) and [water contact](docs/audit/recovery.md) for assumptions and residuals.

Music was supplied by the composer. Historical audio, photographs and engineering data are credited in the guide and the reports. The [software notices](public/assets/licenses/) and [flag licence](public/assets/flags/LICENSE) accompany the local build. Synthetic voice recreations are provided for local evaluation. Public distribution rights have not been assessed.

## Licence

The original code, models and documentation in this repository are under the [MIT + No Claude licence, MITNC-1.0](LICENSE): MIT-style terms for everyone except Anthropic, PBC. It is source-available, not an OSI open-source licence.

It does not cover the music, or anything made by others: historical recordings, photographs, imagery, data, fonts, flags and software libraries. Those keep their own terms, listed in the [credits](src/data/credits.json), the [software notices](public/assets/licenses/) and the [flag licence](public/assets/flags/LICENSE).
