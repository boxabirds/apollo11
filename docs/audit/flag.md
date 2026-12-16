# From the ladder to the flagstaff

[Play the retrieval](http://127.0.0.1:4197/?eva=station) · [Start at the planting site](http://127.0.0.1:4197/?eva=flag) · [Surface equipment](surface.md)

## Evidence and interpretation

[Anne Platoff’s account for NASA](https://www.apollojournals.org/alsj/alsj-usflag.html) describes the thermal case, spring load, two pip-pin releases, insulating packet, pull tab, two-piece staff and telescoping top support. The crew had trouble fully extending that support. The [Apollo 11 surface journal and technical debrief](https://www.apollojournals.org/alsj/a11/a11.step.html#1100701) describe working the pole into the soil by hand. The [science report, pp. 110–112](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/as11psr.pdf#page=101) describes easy penetration through the first four to five inches and then resistance. The simulation reproduces 4½ inches followed by another 2½ inches. The crew did not use the geology hammer to plant this flag.

| NASA photograph | What the image establishes |
| --- | --- |
| [S69-38755](https://www.apollojournals.org/alsj/mccraw.gif) | Dave McCraw demonstrates how the shroud comes off the ladder. The pin is in his right hand. |
| [S69-38748](https://www.apollojournals.org/alsj/a11/ap11-S69-38748USFlagPreflight.jpg) | The open assembly, separate pole sections and protective cover. |
| [AS11-40-5875](https://www.apollojournals.org/alsj/a11/AS11-40-5875.jpg) | The deployed fabric and the ripples near the crossbar. |

### Dimensions against two independent records

The [Apollo 11 Preliminary Science Report, p. 92, fig. 4-8](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/as11psr.pdf#page=83) gives the assembled length including cap and ⅛-inch collar, the annular lower section and the unextended horizontal section. The metric dimensions in the game follow that drawing. [Pustynski and Jones, §§4.4.1–2](https://www.apollojournals.org/alsj/a11/a11Photogrammetry.html#4.4) derived staff dimensions from frames AS11-40-5875, 5886 and 5905. Their estimated scale uncertainty is about 20 mm. The upper grip and the joint depth use the preflight photograph for proportions.

| Distance in mm | Model | Photographic estimate |
| --- | ---: | ---: |
| Overall length including cap | 2,352.7 | 2,350 |
| Top to bottom of upper grip | 1,111.4 | 1,100 |
| Top to beginning of long lower grip | 1,213.0 | 1,220 |
| Top to end of long lower grip | 1,517.8 | 1,510 |
| Top to centres of the two narrow bands | 2,052.6 and 2,120.9 | 2,050 and 2,120 |
| Exposed pole above the soil | 2,174.9 | 2,170 |
| Crossbar, pole axis to tip | 1,193.8 | 1,180 |

The drawing labels the narrow bands as grit-blasted and shows an annular end section. The lower piece in the preflight photo appears flat at the rim, with a short rounded plug on the other half. The plug measures about 3.5% of the length of the lower tube in the image. The reconstruction uses 41.275 mm. The [assembly history](https://www.apollojournals.org/alsj/alsj-usflag.html) mentions a hardened point and the [designer’s oral history, pp. 9–11](https://www.nasa.gov/wp-content/uploads/2025/05/mosertl-4-9-10.pdf#page=9) recalls red tape. The game uses a short bevel within the drawn open end and two matte gold bands visible in [AS11-40-5875](https://www.apollojournals.org/alsj/a11/AS11-40-5875HR.jpg). The exact end construction and markings remain uncertain.

The [crew debrief](https://www.apollojournals.org/alsj/a11/a11.step.html#1100629) and the photos suggest very little movement of the slider. Its simulated 2.8 mm elastic play during two pulls is an estimate. The pilot holds the lower section and helps tug the rod. The game compresses the chronology, including the later attempts to pull the bottom edge of the flag. A two-degree tilt represents the measured westerly lean. The player can change the site and azimuth. The real crossbar pointed about 24 degrees south of east at a site 10.7 m from Eagle. Apollo 11 carried the US flag.

The close-ups reconstruct the shroud, captive loops, labels, spring geometry, hand positions and throw. The photographs and distant video do not establish individual finger paths or component tolerances.

## Constraints

- [Procedural meshes](../../models/banner.mjs) share [dimensions](../../src/data/flagKit.ts) with the motion and contact tests. Both simulated pins have to move through at least 42.5 mm of a 52 mm stroke. The rigid cover cannot travel on its guide before then. The guide and lip constrain how far a mast can be drawn. The spring release is a geometric contact solve for the leaf tip. Spring stress and release force are unmeasured.
- [Glove contact](../../src/world/gloveContact.ts) uses deformed finger supports on flat faces, finite cylinders and the racetrack-shaped rings. [Suited arm motion](arms.md) limits shoulders, elbows, forearm rotation and wrist angles. The cover is held to the left glove, then [falls as a rigid body](../../src/world/rigidDrop.ts) under lunar gravity. The right glove opens and clears the first loop before lifting to the second. Both crew members share a single lower tube through the handoff. [Load and stride](tool-motion.md) move the tube and the two glove targets together.
- A [9 × 37 flexible liner](../../src/cloth/flagLiner.ts) follows the pull tab. The partially exposed section can fall, touch the suit and settle on the surface. [Live contact](../../src/world/clothContact.ts) also displaces the free flag vertices after decoding.
- The [bar and staff](../../src/world/flagKit.ts) have separate transforms. The 508 mm sliding section retains at least 98 mm inside its outer tube. The 36-sided lower bore limits a 10.1 mm radius plug bearing to about 0.085 mm radial play. A [mesh test](../../tests/flag-kit.test.ts) sends axial rays around that bearing to check the fit. Axis offset and tilt can prevent seating. Penetration in soil follows the measured depth and reconstructed two-stage push and twist. There is no soil strength calculation here.
- The folded crossbar and shaft rest side by side in the carrier. On extraction, the [finger solve](../../src/world/glove.ts) checks each articulated phalanx against both cylinders before the hand changes to a single-tube grip. The [nylon](surface.md#flag-and-solar-wind-collector) winds about the folded arm. Its computed surface can cross itself inside the roll. The packed grid does not resolve every layer of cloth.
- [Work time](../../src/flight/flagProgram.ts) is distinct from historical mission elapsed time. Pauses let a player inspect the catch, extension and insertion. Saved holds migrate once. A [moving-frame test](../../tests/flag-kit.test.ts) compares the cloth origin and orientation against the independently assembled hardware every 1/90 s from the start of opening through planting.

## Reproduction

Run from the repository root.

```sh
node scripts/models.mjs flagpole flagTop flagHinge flagSlide flagWrap flagBracket flagSpring flagPin flagStrip flag
npm run flag-motion
node --import tsx --test tests/{flag-kit,flag-clearance,tool-motion,tool-camera,cloth}.test.ts
for hz in 30 60 120
do
  HZ=$hz node --import tsx scripts/check-flag.mjs
done
```

[The sweep](../../scripts/check-flag.mjs) replays the assisted route, including the walk to the site. It evaluates the shipped Sculta glove vertices with their packed bone weights. It tests analytic contact surfaces for the tubes, pin loops, cover and rack. Rigid shafts and soft cloth are checked against limb capsules, an ellipsoidal helmet and chest boxes. The simulation uses inverse kinematics and contact constraints. Small residual offsets measure the fit to these shapes. This check cannot bound every point of every triangle, the soft-tissue loads or a different path chosen by a player.

## Contact sweep on 16 December

| Replay rate | Samples for retrieval / walk / planting | Maximum glove overlap with shafts | Largest air gap in checked holds | Depth below local terrain |
| --- | --- | --- | --- | --- |
| 30 Hz | 751 / 476 / 740 | 1.021 mm | 1.218 mm | 178.064 mm |
| 60 Hz | 1,502 / 929 / 1,480 | 1.003 mm | 1.358 mm | 178.097 mm |
| 120 Hz | 3,005 / 1,924 / 2,958 | 0.996 mm | 1.440 mm | 178.123 mm |

The air-gap check finds the closest skinned vertex to each required tube during the indicated holds. It checks both upper tubes separately throughout the walk. At 120 Hz the worst clearances on that walk were 0.232 mm to the mast and 0.427 mm to the folded bar. The worst gap in the table occurs as the commander supports the pole before seating. The animation does not model the glove pad compressing under grip force.

The sweep also checks the gap to the upper assembly on every planting sample through 20.341 s. At least one of the commander’s gloves stays within 1.5 mm of the mast or its hinged bar. The left hand shifts to the mast while the right regrips the swinging bar. The hinge angle follows a prescribed curve, so this test cannot establish continuous torque or finger forces on the bar. During the second transfer, the right hand now keeps hold of the upper section until the left has taken the weight. At 120 Hz, peak right wrist speed over 11.30–14.38 s of the action fell from 4.97 to 0.91 m/s.

A separate 60 Hz planting test delayed each of the three player confirmations for four seconds. Over its 2,197 samples, the largest gap stayed at 1.358 mm. The right wrist peaked at 0.741 m/s over the same transfer interval.

No shaft-to-arm, cloth-to-rail or pin-to-glove intrusion exceeded the sweep’s 0.03 mm reporting threshold. The small differences in burial reflect different traverses and a tilted staff entering sloping terrain. The hand and body [joint sweep](../../scripts/audit-arms.mjs) on this segment found no violations of the modeled joint stops or hand targets missed by over 1 mm at these rates. Peak 60 Hz frame-to-frame turns were 11.42° for the glove, 10.54° for the upper arm and 10.68° for the forearm. The motion limits are reconstruction assumptions.

The simplified arm capsules show up to 7.68 mm of overlap at the pilot’s left upper arm during release. A separate [garment test](../../scripts/sleeve-contact.mjs) took horizontal sections through the animated jacket triangles. It found no measurable overlap of the fitted sleeves with those sections at any of the three rates. This test starts 154 mm below the shoulder and excludes the sewn join. For the arm and sleeve sweeps, start the joint audit at `Mission.field('station','easy')`, sample from 39 s of equipment work through planting and set `SLEEVES=3-0L,3-0R,3-1L,3-1R`.

WebGPU views from the guided route show the [two-tube grip](../../artifacts/checks/flag/phone-transfer.jpg), [raised arm](../../artifacts/checks/flag/desktop-hinge.jpg), [stuck slider](../../artifacts/checks/flag/phone-tug.jpg), [socket](../../artifacts/checks/flag/phone-seat.jpg) and [planted flag](../../artifacts/checks/flag/desktop-salute.jpg). The [lower release](../../artifacts/checks/learn-flag-carrier.png) and [tube joint](../../artifacts/checks/learn-flag-staff.png) have separate Learn articles with local NASA photos.
