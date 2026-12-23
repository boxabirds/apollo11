# A7L suit hardware and inspection

Use **K → Learn** or open the [chest controller](http://127.0.0.1:4197/?learn=rcu), [oxygen needle](http://127.0.0.1:4197/?learn=oxygen-dial) or [suit connections](http://127.0.0.1:4197/?learn=suit-hoses). Select a dial, switch, warning window, coupling or hose to read its entry. **Ports** removes the bundle so the six positions can be seen. Inspect either crew member during a surface excursion. Outside the excursion the controller shows an example at full supply.

## Helmet and hands

- The [Smithsonian record for the Apollo 11 visor assembly](https://collections.si.edu/search/detail/edanmdm%3Anasm_A19730041001?print=yes) lists an envelope of 30.5 × 36.8 × 35.6 cm. The [procedural assembly](../../models/leva.mjs) uses that envelope and flight photographs to place the covers, edges, pivots, side shades and stitching. The early version has no later central eyeshade. Seams and clearances are photographic estimates.
- The outer gold visor uses an ellipsoid with radii 153, 162 and 175 mm. The [surface shader](../../src/gpu/surface.wgsl) derives the normal from its gradient. The reflection uses the local environment, a warm colour response and the visible reflectance reference from [NASA TN D-8093, table V](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf). It approximates the coating and multiple transparent layers. There is no spectral ray trace or reproduction of the crew's faces.
- The [flown left glove](https://airandspace.si.edu/collection-objects/glove-left-a7-l-extravehicular-apollo-11-armstrong-flown/nasm_A19730040002) and [EMU handbook, §2.3.1.6](https://www.apollojournals.org/alsj/alsj-EMU1.pdf) inform the [outer glove](../../models/gloves.mjs). The palm, finger coverings, tips, bindings, cuff and lock share a hand frame. The thumb and four fingers follow the same joint pivots at both mesh resolutions. See [hand, wrist and arm checks](arms.md) for the measured range of the constraints and the remaining approximations. Cloth and restraint compliance at the fingertips are simplified.

## Lunar overshoes

[Watch the first step](http://127.0.0.1:4197/?present&t=109:24:13) or [turn the boot in Learn](http://127.0.0.1:4197/?learn=overshoe). Drag **Ankle bend** forward. Look at the folds over the instep and the heel sling, then switch to **Sole**. The tread stays put. The slider illustrates the model’s motion, with no claim to measure an astronaut’s joint limits.

The pressure garment had integral feet. The separate lunar overshoe protected them from abrasion and heat. The [NASA construction drawing, figure 6](https://ntrs.nasa.gov/api/citations/19870017974/downloads/19870017974.pdf#page=23) and [ILC’s side view](https://www.asme.org/wwwasmeorg/media/resourcefiles/aboutasme/who%20we%20are/engineering%20history/landmarks/apollobr.pdf#page=8) guided the ribbed silicone toe, woven Chromel-R shell, pale tongue, sling, outer clasps, closure snaps and donning loop. [SD 69-419-4](https://ntrs.nasa.gov/api/citations/19690028823/downloads/19690028823.pdf#page=131) gives the medium sole as 13 by 6 inches. Both crew members use that size. The last, folds and small fittings are estimates from photographs.

The back of the suit follows photographs of Aldrin's flown garment ([Aldrinsuit17](https://www.apollojournals.org/alsj/a11/Aldrinsuit17.jpg), [24](https://www.apollojournals.org/alsj/a11/Aldrinsuit24.jpg), [25](https://www.apollojournals.org/alsj/a11/Aldrinsuit25.jpg)). A flap covers the zip. Closed, it completes one patch of woven steel across the upper back, about 300 by 180 mm, measured by eye against the inch-wide tape beside it. Collins had a lighter cover without what the backpack needed ([NASA TN D-8093, pp. 13 and 17](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf)), so his has no patch. No photograph of the back of his suit was seen.

His chest differs too. The suit for the command module needed one set of gas connectors and no water connector ([TN D-8093, p. 10 and figures 12 and 13](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf)). NASA image 6900550, of Collins suited, shows them on his right. He keeps the communication connector and an inlet and outlet below it, and his couch hoses end there. Which of his fittings were blue or red was not checked.

[The model](../../models/overshoe.mjs) has 81 solids and 28,256 triangles. The left and right boots put the clasps on opposite sides. Each [cuff](../../src/world/overshoe.ts) follows the shin about the ankle in the sole’s frame. The pressure cover narrows into the lining. The one-piece outer garment supplies the whole visible trouser leg during EVA. This keeps a second, rigid shin from crossing the folded fabric as the wearer crawls through the hatch. [The vertex shader](../../src/gpu/surface.wgsl) holds the bottom 44 mm fixed and bends the upper with the same transformation in the camera, shadow and inspection passes. The swing limit of 0.92 radians prevents inversion in folded crawl poses. This is a geometric approximation of fabric flexion. The solver uses a neutral boot outline for rock contact.

An airborne boot can turn about the ankle to relieve the bend. The [suit rig](../../src/world/body.ts) uses the swing of the foot that is actually moving. A free walk, a planned step with equipment, the [turn in Eagle](../../src/world/boarding.ts) and the [porch transfer](../../src/world/moonwalk.ts) each have their own timing. On the surface, rotation stops short of a rock or a sampled terrain contact. The cover gathers over a longer part of the shin when a planted foot limits movement.

The commander leads with the heel when stepping backwards off the footpad. The pilot lifts the inside boot before sidestepping. These paths preserve the release cues and the planted positions. The first-step camera follows the transfer until the boot is down. The separate footprint shot uses the original soil mark.

### Check the fit

- [Overshoe tests](../../tests/overshoe.test.ts) read the packed boot, check the eleven tread bars and sample both suits from the hatch to the surface. Across those poses, the centre of the gathered cloth stays within 2 mm of the cuff axis. The pad test checks both directions at 120 Hz against the rim vertices of the actual footpad at the nominal landing site.
- The top of each of the [nine round rungs](../../models/landingGear.mjs) coincides with the tread contact. At 120 Hz the rung test checks the full depth of the toe, including the gaps between tread bars. The [slope test](../../tests/walkingSlope.test.ts) checks that a turning foot keeps its ankle fixed and clears the surface while the loaded sole stays in place.
- [Hatch clearance](../../tests/boarding.test.ts) uses the mirrored and bent mesh. [Rock contact](../../tests/rock-contact.test.ts) checks the nominal boot envelope at triangle corners, edge midpoints and face centres, then checks basalt, scoria and breccia.
- Run `HZ=60 node --import tsx scripts/audit-ankles.mjs` for the [guided moonwalk](../../scripts/audit-ankles.mjs). Across all 13 jobs, 470,922 ankle checks put the joint at its pivot to within 0.001 mm. The test compared the last 13 rows of the trousers against the bent boot mesh in 36,386 poses and found no triangle crossings. It checks every frame of deep bends and the hatch transfer, then samples ordinary motion twice a second. Free walking can produce other poses.
- Run `node scripts/check-overshoe.mjs` with the built game on port 4197. It uses a separate headless Chrome profile, goes offline, exercises the slider, checks the heel, toe and cuff against the camera frame and downloads photos at fifteen mission times, from the outward crawl to the climb back to the cabin.

## Gas, water and electrical connections

The [flight suit photographs](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/A11BA-Flown-Suit.html) and [connection diagram](https://www.apollojournals.org/alsj/EMUConnectors.jpg) establish the fitting positions. Looking **at** the crew reverses the columns in this table.

| Position | Wearer's right | Wearer's left |
| --- | --- | --- |
| Top | Electrical communications | Liquid cooling water |
| Middle | Emergency oxygen inlet | Primary oxygen inlet |
| Bottom | Purge valve | Return gas |

The purge valve has a local exhaust. The other five fittings take a line. The controller's electrical trunk and emergency actuator cable make seven visible runs. The [paths](../../src/data/umbilicals.ts) round their corners twice while preserving the attachment points. The mesh sweep and the arm clearance checks use the same interpolated centreline and section radii. Photograph-based cable routes move with the suit. They do not simulate independent hose pressure, kinking or slack.

The [backpack](../../models/backpack.mjs) separates the primary life support system from the emergency oxygen purge system above it. The panel layout, straps, protective coverings, antenna and patches refer to the [PLSS photographs](https://www.apollojournals.org/alsj/alsj-PLSS.html). See also [Thomas, The Apollo Portable Life Support System, figure 31](https://www.apollojournals.org/alsj/ALSJ-FlightPLSS.pdf#page=27).

## Remote control unit

[Flight photographs and drawings](https://www.apollojournals.org/alsj/alsj-RCU.html), [NASA TN D-8093, figure 40 and pp. 54–55](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf#page=64) and the [handbook, figure 2-43](https://www.apollojournals.org/alsj/alsj-EMU1.pdf#page=122) inform the fittings. The [case model](../../src/data/rcu.ts) is 164 × 149 × 61 mm. Fine fastener and pin dimensions are estimates. The fan, pump and communications controls, guards, camera mount, emergency actuator and five normal white warning windows can be studied in the viewer. They have no independently simulated switching, warning circuits or emergency operating sequence.

The real primary oxygen readout took a transducer signal. Here the pointer travels from −0.406 to 1.058 radians with the remaining usable oxygen fraction, clamped at the stops. Each crew member has a separate [oxygen and metabolic ledger](life-support.md) using 1.04 lb of usable oxygen at a 1,020 psia charge. A later mission's bottle calibration would give the wrong reference for Apollo 11. The displayed fraction excludes unusable oxygen and does not account for a changing sensor temperature, hysteresis or pointer inertia.

## Inspection checks

[Learn](../../src/learn/hardware.ts) draws the same equipment used in flight with its own camera and studio illumination. It leaves the mission clock, camera and suit inventory untouched. [Desktop](../../artifacts/checks/hardware-desktop-controller.jpg) and [phone layout](../../artifacts/checks/hardware-phone-hoses.jpg) were exercised in offline Chromium. Both profiles selected each of the six fittings, the control face and the needle, switched packs and returned to the original mission. These are browser emulations on the Mac.

```sh
node --import tsx --test tests/hardware.test.ts tests/lifeSupport.test.ts
node --import tsx scripts/check-hardware.mjs http://127.0.0.1:4197/
```

### Try the grip

Open [the glove experiment](http://127.0.0.1:4197/?learn=grip-test). Close the hand around a 21 mm bar. Keep the hand closed and increase the diameter to 40 mm. The index knuckle and last hinge open slightly while the middle hinge bends further. Inspect **Card** to see the wrist checklists or open [the overshoe](http://127.0.0.1:4197/?learn=overshoe) and turn it over.

The adjustable bar is a teaching aid. [The inspection view](../../src/learn/hardware.ts) uses the field glove and finger transforms. The displayed angles are computed from adjacent bone directions, so the first reading also includes sideways spread. The palm stays fixed as the diameter changes. The visible behaviour depends on that choice. The controls cannot tell us how hard an astronaut squeezed or how tired the hand became.

[The mesh test](../../tests/grip-test.test.ts) reads the same packed glove vertices and bone weights used by WebGPU. It checks nine closure positions at 10, 20.8, 30.4 and 40 mm. The palm must stay clear of the bar, the permitted pad penetration is less than 1.5 mm, and the nearest point on each closed finger must be within 2 mm of the bar. A finer sweep checks the three index angles for 61 diameters and 101 closure positions. [The browser check](../../scripts/check-grip.mjs) compares the displayed angle readings with the solver and checks that the card and boot fit in both viewports.

```sh
node --import tsx --test tests/grip-test.test.ts
node --import tsx scripts/check-grip.mjs http://127.0.0.1:4197/
```
