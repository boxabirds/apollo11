# UI/UX Improvements

## Summary

Reviewed the hands-on route from the [launch tower](http://127.0.0.1:4197/) to [Pacific recovery](http://127.0.0.1:4197/?chapter=splash), including the instrument close-ups, mission clock, sound controls and Learn. The review covers keyboard, mouse and touch in Chrome on the development Mac. The smaller viewport exercises touch interaction on the same Mac GPU. A physical handset remains unverified.

The key test for a close-up is whether the player can see what their next input will do. At the science bay that means seeing a hook, the slipping wire link, the pin and then the loaded hand. At hard dock it means keeping both collars in view until capture.

## Critical Issues

| Risk to the player | Change and verification | Recommendation |
|---|---|---|
| Holding Close to the speed limit could prevent braking. The HUD appeared to show a valid command while the controller latched at its limit. | Resolved. [Docking tests](../../tests/docking-brake.test.ts) hold Close at saturation, reverse the command and verify actual motion. | Repeat the saturation and reversal check whenever the controller changes. |
| A partial offline update could strand a player in the middle of a trip. | The [offline test](../../scripts/check-offline.mjs) breaks a download, checks the usable cache and repairs a missing file. The [portable test](../../scripts/check-portable.mjs) verifies a clean local installation. | Preserve the current complete build until its successor has passed integrity checks. |

## High Priority

| Finding | Impact | Change and evidence |
|---|---|---|
| A camera inside the legs at the first core hid the tube. The visor and door jamb could hide the second package in Quad II. | The prompt named an invisible part. | The core camera now approaches from the working side. [Both core holds](../../tests/coreCamera.test.ts) cover displaced landing sites and selected camera offsets. The [bay test](../../tests/science-camera.test.ts) checks the sight line to each release and load against the generated geometry. |
| The docking sight disappeared over bright Earth and the ascent stage hid the collar. | The player lost their visual reference just as closing speed mattered most. | The [sight](../../artifacts/checks/docking-sight.png) has its own backing beside the telemetry. The [collar test](../../tests/docking-sight.test.ts) checks approach, contact yaw, hold and pullback against both meshes. |
| Fast coasts and changes of daylight could look like a cut. | Players could mistake elapsed flight time for a camera error. | The clock, rate cue and crossing chart share the mission timeline. The [clock test](../../scripts/check-timeline.mjs) covers preview, return to flight, jumping and mobile layout. The [flight check](../../scripts/check-flight.mjs) flags any regression in mission time. |
| A crew member could disappear while boarding. | The player saw the outside of the craft and missed the transfer through the hatch. | The camera follows the [pilot through the open hatch](../../artifacts/checks/boarding-pilot-crawl.png). The [boarding checks](../../scripts/check-boarding.mjs) cover the ladder, threshold and closure. |

## Medium Priority

- **Radio authenticity.** The [sound panel](../../artifacts/checks/voices-options-desktop.png) separates historical calls and generated guidance. The [listening page](http://127.0.0.1:4197/listen.html) pairs the same words for each speaker and distinguishes game dialogue. Keep the source labels visible in captions and the reference reel accessible. The listener accepted the existing McCandless reading.
- **Scale and dexterity.** The [glove study](../../artifacts/checks/gear-phone-grip.jpg) reuses the field rig. Changing bar diameter and hand closure shows how the three finger joints share the bend. Readings are angles. They cannot establish human force or fatigue.
- **Sample context.** The rock article used to leave a launch vehicle on screen when opened from the library. The [specimen study](../../scripts/check-specimen.mjs) uses the same 3D basalt as fieldwork, independently movable light, two-point measurements and two photographs of the same thin section. The archive and reconstructed surfaces have separate labels.
- **Phone controls.** The [clock](../../artifacts/checks/timeline-mobile-flag.jpg) and Learn use dedicated reading space. Continue checking tap targets, landscape rotation, the virtual keyboard and sustained heat on real hardware when available.

## Low Priority

- **Terminology.** Show the meaning of a measurement and its units beside the control. For example, the glove reports a diameter in millimetres, finger angles in degrees and separate cuff cards for each role. Keep the two interpretations of the same technical reading available without leaving the scene.
- **Motion preference.** The study viewer follows the browser's reduced-motion preference when changing inspection angles. A player can still orbit and reset the object manually.

## Positive Observations

- Reusing the mission meshes in Learn makes the [helmet](../../artifacts/checks/gear-desktop-visor.jpg), [overshoe](../../artifacts/checks/gear-desktop-sole.jpg) and pack recognisable when the player returns to the flight.
- The dark telemetry backing and orange action button remain distinguishable against both the [bright access arm](../../artifacts/checks/arm-9.png) and the [Pacific](../../artifacts/checks/splash-angle-0.9.png).
- Testing the same event from clock jumps, chapter starts and a complete offline journey catches different problems. The isolated views expose obstructions. The long run exposes retained camera state, missed handoffs and occasional long frames.
