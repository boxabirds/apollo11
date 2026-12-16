# A7L suit hardware and inspection

Use **K → Learn** or open the [chest controller](http://127.0.0.1:4197/?learn=rcu), [oxygen needle](http://127.0.0.1:4197/?learn=oxygen-dial) or [suit connections](http://127.0.0.1:4197/?learn=suit-hoses). Select a dial, switch, warning window, coupling or hose to read its entry. **Ports** removes the bundle so the six positions can be seen. Inspect either crew member during a surface excursion. Outside the excursion the controller shows an example at full supply.

## Helmet and hands

- The [Smithsonian record for the Apollo 11 visor assembly](https://collections.si.edu/search/detail/edanmdm%3Anasm_A19730041001?print=yes) lists an envelope of 30.5 × 36.8 × 35.6 cm. The [procedural assembly](../../models/leva.mjs) uses that envelope and flight photographs to place the covers, edges, pivots, side shades and stitching. The early version has no later central eyeshade. Seams and clearances are photographic estimates.
- The outer gold visor uses an ellipsoid with radii 153, 162 and 175 mm. The [surface shader](../../src/gpu/surface.wgsl) derives the normal from its gradient. The reflection uses the local environment, a warm colour response and the visible reflectance reference from [NASA TN D-8093, table V](https://ntrs.nasa.gov/api/citations/19760003073/downloads/19760003073.pdf). It approximates the coating and multiple transparent layers. There is no spectral ray trace or reproduction of the crew's faces.
- The [flown left glove](https://airandspace.si.edu/collection-objects/glove-left-a7-l-extravehicular-apollo-11-armstrong-flown/nasm_A19730040002) and [EMU handbook, §2.3.1.6](https://www.apollojournals.org/alsj/alsj-EMU1.pdf) inform the [outer glove](../../models/gloves.mjs). The palm, finger coverings, tips, bindings, cuff and lock share a hand frame. The thumb and four fingers follow the same joint pivots at both mesh resolutions. See [hand, wrist and arm checks](arms.md) for the measured range of the constraints and the remaining approximations. Cloth and restraint compliance at the fingertips are simplified.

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
