# Realism scan, family B: spacecraft

17 December 2026 · Build scanned: clean export of HEAD `1d1e290` (`.work/ml-scan-B`), rendered on quintus in headless Chrome (WebGPU, 1440×900). Read-only: no source edited.

## How this was done

- Assets: `public/assets/models/manifest.json` (triangle counts and bounds), the generators in `models/*.mjs`, the finishes in `models/kit.mjs` and their shading in `src/gpu/surface.wgsl`, and the panel artwork generators `scripts/panel.mjs` and `scripts/lm-panel.mjs`.
- Renders: a wrapper on `r.render` put the camera at a fixed eye and target in the local frame of a named mesh instance (`command`, `service`, `third`, `upper`, `descent`, `probe`, `ringAssembly`, `recovered`), so each part could be seen at 0.7 m to 22 m. Chapters: `separate`, `outward`, `landed`, `splash`, plus the cockpit views of `ready` and `pdi`. Images (JPEG, full 1440×900) are in `/Users/julian/expts/moonlander/.work/asset-scan/B/`; contact sheets `sheet1.jpg` to `sheet5.jpg`. Scripts in `.work/asset-scan/B/scripts/`.
- Closest reach: `src/world/lensLimits.ts` gives the mouse-wheel zoom `closest=1e-3`, so the player can put an exterior camera within centimetres of any hull. The cabin lens is limited to 0.2 to 1.75 of the scene's field of view (eye about 0.6 to 1 m from the panels). On the Moon the player can walk to the LM. "Closest view" below therefore means about 0.5 to 1 m.
- Texel density at closest view: at 1 m, 40° field, 1440 px across, one pixel covers about 0.5 mm, so 2,000 texels/m is the target for no visible magnification.
- References opened: CSM News Reference (local text `.work/ml-audit/entry/src/csmnews.txt`), photographs in `public/assets/learn/` (AS11-44-6642, AS11-37-5443, AS11-36-5363, AS11-37-5528, S67-23078, S69-21698, KSC-69PC-442) and the two earlier reports.

## Measured inventory

| Part | Mesh | Triangles | Texture / detail source | Density at closest view |
|---|---|---:|---|---|
| CM exterior (flight) | command | 31,914 | procedural `cm` (kind 20): 72 radial stripes, normal noise | no texture; stripe 0.17 m wide at the base |
| CM after entry | recovered | 29,178 | procedural char in surface.wgsl | no texture |
| SM | service | 19,560 | procedural `sm` (kind 21): 28 stripes | no texture |
| HGA | antenna | 3,720 | flat materials | — |
| S-IVB + IU | third | 35,760 | procedural `stage3` | no texture |
| LM descent stage | descent | 67,172 | foil.webp crumple, 1024 texels per 1.8 m tile | 569 texels/m (3.5× magnified at 1 m) |
| LM ascent stage | upper | 30,708 | same, plus riveted skin (kind 91) | as above |
| CM cabin shell | cabinHull | 20,072 | flat materials | — |
| CM couch (one) | couch | 1,920 | flat | — |
| CM main panel | instrumentPanel + console.png | 17,188 | 6144×2666 over 2.12 m | 2,900 texels/m: enough |
| LM cabin shell | cabinLM | 15,560 | flat | — |
| LM panels | consoleLM + lander-console.png | 27,292 | 4096×2048 over 1.56 m | 2,626 texels/m: enough |
| Probe / drogue / ring | probe, drogue, ringAssembly | 3,268 / 14,604 / 19,952 | flat | — |
| LM docking target | inside upper | — | geometry | — |

## Findings

Ranked by visibility in normal play × size of the gap. "Data" says whether a source exists to do the work properly.

### High (an expert would call it poor at default view)

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data | Files |
|---|---|---|---|---|---|---|
| B1 | CM exterior finish | Columbia reads as matte pale grey with 72 regular radial stripes. The real outer skin was silver Mylar tape over the ablator and in flight it acts as a near mirror: it reflects the Moon and space, darker and brighter facets, tape seams and wrinkles (AS11-37-5443). At 0.7 m the game shows smooth stripes with no tape edge, wrinkle or seam. | `cm-whole-hatch.jpg`, `cm-whole-left.jpg`, `cm-rcs-0m5.jpg`, `sheet2.jpg`; surface.wgsl kind 20 (`panel=fract(atan2*11.459)`, rough .254, metallic .76) | A mirror finish (low roughness) that takes its colour from the environment, as Eagle's film does (`filmScene`). Add tape strips of the real width with overlaps, slight pillowing and wrinkles, and a crinkle layer for near views. Texture or procedural detail at about 2,000 texels/m within 1 m. | Photos: AS11-37-5443, 5445 to 5450 (from Eagle), S69-21698 (after entry, showing strip boundaries). CSM News Reference p. 44: "silver Mylar thermal coating that looks like aluminum foil". The tape width is not in the sources I opened. | surface.wgsl (kind 20), models/kit.mjs `cm` |
| B2 | LM panel artwork | The LM panel faces are invented. Switch groups are generic ("GUID CONT, MODE SEL…", "BAT 1, BAT 2… BUS TIE", "SLEW"). Their position legends repeat AUTO/MAN, ON/OFF, PGNS/AGS, PRIM/SEC in turn whatever the switch is: BAT 1 reads PGNS/AGS, CABIN reads AUTO/MAN. There are "DESCENT ENGINE: START STOP MODE CONTROL ATT HOLD" and "COMMUNICATIONS: VOICE VOLUME AUDIO INTERCOM" boxes, and a STAGE button on panel 2. The CM panel was redrawn from AOH figure 3-1; the LM panel was not. | `lander-console-small.jpg`, `lm-cockpit-*.jpg`; scripts/lm-panel.mjs, models/lm-layout.json | Redraw panels 1 to 6 (and 8, 11, 12, 14, 16 if they are in view) from the LM drawings, with real switch names, positions, meters and placards, as was done for Columbia. | LM Operations Handbook vol. 1 (panel figures), Grumman LM Guidance and Control (`apollojournals.org/alsj/LM08_…`, already cited by the audit), LM-5 cockpit photographs. Not opened in this scan. | scripts/lm-panel.mjs, models/lm-layout.json, public/assets/models/lander-console.png |
| B3 | SM: lights | None of the seven lights in the SM fairing exist: docking lights (one red, one green, two amber), the EVA floodlight, the flashing rendezvous beacon and the rendezvous spotlight. Eagle has its lamps; Columbia's service module has none. | `sm-*.jpg`; no `navRed`/`lamp` part in `service()` in models/apollo.mjs | Seven fixtures at their sectors, with the beacon flashing and the spotlight lit when the flight plan uses them. | CSM News Reference p. 59 (P-71 text: "Seven lights are mounted in the aluminum panels of the fairing…"). Exact sector positions: not in the text I read; a drawing or AS11 photograph from Eagle is needed. | models/apollo.mjs `service` |
| B4 | SM: VHF scimitar antennas | Both are missing. | `sm-side-9m.jpg`, `sm-side-9m-b.jpg`; not in `service()` | Two thin stainless-steel blades, about 13.75 in (0.35 m) long and 0.01 in thick, on opposite sides of the SM. | CSM News Reference p. 59: "two VHF omni-directional antennas, mounted on opposite sides… made of stainless steel… approximately 13-3/4 inches long". Height and angle: from drawings or photographs, not opened. | models/apollo.mjs |
| B5 | LM ascent stage aft face and tank sides | Seen from behind or the side, the aft equipment bay is one flat cream plane with an even grid of light lines and a wrinkle print. It reads as wallpaper. The side tank sections are featureless black at 1 m: no rivets, no fastener rows, no seams. | `lm-aft-3m.jpg`, `lm-tank-1m5.jpg`; models/lmHardware.mjs `ascentFinish` | Panels at their photographed sizes, with real tape seams, rivet lines and bay doors. The black areas need their fastener rows and panel edges (AS11-36-5363 shows rivets every few cm on every panel edge). | AS11-36-5363 (close view of the top deck, rivets and taped edges), AS11-44-6584, AS11-40-5922. M67 in the status report is "partly". | models/lmHardware.mjs, models/apollo.mjs `upper`, surface.wgsl kind 91 |
| B6 | Recovered CM exterior after entry | The burned skin reads as fine orange-yellow wood grain over the whole cone, with the hatch a separate rust-coloured plate. S69-21698 shows broader patches: straw-gold Mylar with dark vertical streaks along the strip boundaries, and the hatch in the same finish as its surroundings. | `cm-splash-3m.jpg`, `cm-splash-top.jpg` beside `public/assets/learn/entry-s69-21698.jpg` | Tie the char to the tape strips from B1, with broader streaks and wider patches, and treat the hatch as part of the same skin. | S69-21698, S69-21783 (in the repo). | surface.wgsl (kind 20 `in.prop.z` branch) |
| B7 | CM hatch exterior in flight | After the boost cover has gone, the unified hatch shows as a cream square with a red border, a gold-ringed window and black bosses, plainly different from the hull. | `cm-hatch-1m.jpg`, `cm-whole-hatch.jpg` | Unless a photograph shows otherwise, give the hatch's outer face the hull's own Mylar finish, with the pull handle and window. | **Check first**: I have not opened a flight photograph of the hatch side in space. AS11-37-5443 shows the CM from above. Post-flight S69-21698 shows the hatch charred like the hull. | models/hatch.mjs `unifiedHatch`, its finishes |

### Medium (visible when the player looks closely)

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data | Files |
|---|---|---|---|---|---|---|
| B8 | LM docking target | The disc is 0.35 m across instead of about 16 in (0.41 m), a choice made so that it clears the SPS bell (comment in the code). The ring has no luminous dots. AS11-36-5363 shows about 30 dots round the ring and dots along every arm of the cross. | `lm-target-1m.jpg` beside `public/assets/learn/orbits-AS11-36-5363.jpg`; models/lmHardware.mjs:187-206 | Dots on the ring. Check the real size and the bell clearance from drawings rather than shrinking the target. | AS11-36-5363; Handbook 2.12.4.1.4 for size (cited in the code). | models/lmHardware.mjs |
| B9 | SM RCS quads | At 1.5 m each quad is a black box with four plain cones. Real quads have a housing panel, nozzles with their own shape and a heat-shielded mounting. The LM's quad dress is better than the CSM's. | `sm-quad-1m5.jpg`; models/apollo.mjs `cluster` (shared with the LM) | A separate CSM quad: housing, panel, nozzles with lip and throat, attachment. | CSM News Reference p. 58 ("eight feet long and nearly three feet wide" for the quad package); drawings not opened. | models/apollo.mjs |
| B10 | SM fairing (EPS radiators) | The 26-inch fairing is a plain shiny band about 0.33 m high. It should be eight EPS radiator panels, each with three horizontal tubes, alternating with honeycomb panels, 26 in (0.66 m) high. | `sm-fairing-1m5.jpg`; models/apollo.mjs `service` (pipe chrome h .269 and iron cyl h .14) | Eight radiator panels with tube ridges, honeycomb panels between them, and the right height (check the overall SM length, 24 ft 2 in to the top of the fairing). | CSM News Reference pp. 49, 59, 250. | models/apollo.mjs |
| B11 | SM sector panels and ECS radiators | The SM is a smooth cylinder with 28 shading stripes. The ECS radiators are white ribbed plates. There are no maintenance doors, fastener rows or beam lines at 2 m. | `sm-radiator-2m.jpg`, `sm-side-9m.jpg` | Sector panel outlines, doors and fastener rows; ECS radiators with five horizontal primary tubes, four secondary and one vertical, about 30 ft² each, on sectors 2–3 and 5–6. | CSM News Reference p. 58 (radiator layout), p. 250 (doors). Panel and door positions: drawings not opened. | models/apollo.mjs, surface.wgsl kind 21 |
| B12 | LM forward hatch exterior | The hatch reads as a cream plate with two dark knobs and a red lever, like a face. | `lm-front-2m.jpg` | The outer face and its handle as photographed. | AS11-40-5863, 5868 (in repo); hatch handle details in the LM handbook (not opened). | models/lmHardware.mjs `pressureCabin` / lunarHatch |
| B13 | LM foil at closest view | foil.webp gives 569 texels/m, magnified 3.5× at 1 m. Up close the crinkle breaks into large flat polygons, and the sunlit strut edge shows stair-step aliasing. | `lm-strut-1m5.jpg`, `lm-plate-1m.jpg` | A finer crinkle layer below the 0.37 m one (to about 2,000 texels/m), or analytic micro-crinkle. Antialias the specular glints. | AS11-40-5864 close-up (cited in the shader). | surface.wgsl `eagleFinish`, scripts/foil.mjs |
| B14 | LM RCS quads | The housings are black boxes with cones like megaphones and a crude silver box. | `lm-quad-1m.jpg` | Nozzle shape, plume deflectors where fitted, and the film dress from AS11-44-6642. | AS11-44-6642, AS11-40-5922. | models/apollo.mjs `cluster`, models/lmHardware.mjs `quadWrap` |
| B15 | CM cabin walls, lower equipment bay | The walls, side bays and lower equipment bay are flat boxes in two greys with rows of dark slots. There are no stowage lockers with labels, no Velcro, no hoses or placards. The breaker banks are a 6×9 grid of identical knobs with no labels. | `cm-cockpit-*.jpg`; models/cabin.mjs `cabinHull` | Lockers, labelled panels (breaker panels 225 to 229, panel 8), stowage, Velcro patches and the colour of the closeouts. | CSM News Reference pp. 71–73 and 83–96 (cited in the code); S67-23078 (in repo) for the panel underside. | models/cabin.mjs |
| B16 | CM couches | 1,920 triangles: steel tubes and boxes. No attenuation struts to the floor, headrest detail or foot restraints. | manifest (couch 1,920 tris); models/cabin.mjs `couch` | Couch frame, struts and fabric from the News Reference drawing. | CSM News Reference p. 72 (cited in the code). | models/cabin.mjs |
| B17 | LM cabin walls and breaker panels | The breakers are 4 rows of 19 on a black strip with no placard labels. The walls are flat grey boxes. AS11-37-5528 shows pale quilted, perforated panels with snaps and labelled breaker rows. | models/lmCabin.mjs `cabinLM`; `public/assets/learn/controls/AS11-37-5528.jpg` | Breaker panels 11 and 16 with labels, quilted wall cloth, snaps and the placard. | AS11-37-5527, 5528 (in repo); LM handbook panel drawings (not opened). | models/lmCabin.mjs |
| B18 | S-IVB and instrument unit at 1.5 to 2 m | The instrument unit at 1.5 m is a dark band with a few blocks. The aft skirt at 2.7 m is a corrugated band with nothing else. The stage at 22 m is acceptable. | `sivb-iu-1m5.jpg`, `sivb-aft-2m.jpg`, `sivb-whole.jpg` | IU component boxes and cold plates, umbilical door, APS module detail, markings. | Saturn V News Reference (IU and S-IVB sections), KSC photographs. Not opened. | models/saturn.mjs `third` |

### Low

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data | Files |
|---|---|---|---|---|---|---|
| B19 | CM height | The mesh runs 3.34 m from the heat shield to the tunnel top. The News Reference gives 10 ft 7 in (3.23 m) "to the top of the apex cover". Other sources give different heights. | manifest bounds (−0.321 to 3.0215) | Settle which datum the 10 ft 7 in uses before changing anything. | CSM News Reference p. 17 table. | src/data/cmHull.ts |
| B20 | SM overall length | 7.62 m from the fairing top to the nozzle exit, against 24 ft 2 in (7.37 m) "top of fairing". Linked to B10. | manifest bounds | Check after B10. | CSM News Reference p. 17. | models/apollo.mjs |
| B21 | SM markings | No marking at all. I could not confirm from an opened source whether Columbia's SM carried "UNITED STATES" or a flag. | — | Check photographs of Columbia from Eagle (AS11-44-6634 onward) first. | Not verified. | — |
| B22 | SPS bell | Uniform finish with rings and 18 stiffener rods. Whether the real bell had separate upper and lower finishes was not checked. | `sm-bell-5m.jpg` | Check photographs and change only if they disagree. | Not verified. | models/apollo.mjs |
| B23 | Descent engine bell | A squat dark drum with flat bands at 2 m. | `lm-bell-2m.jpg` | Thin skirt with a visible lip and the inner throat. | AS11-40-5921 and others in the repo. | models/apollo.mjs `descent` |
| B24 | Probe and docking ring at 0.9 m | Readable and close to the drawings. Cylinders are low in segments, and there are no labels or safety-wire detail. | `probe-0m8.jpg`, `ring-0m8.jpg` | More segments; detail only if the docking camera comes this close. | CSM News Reference pp. 135–138. | models/docking.mjs |

## Counts

High 7 (B1–B7), medium 11 (B8–B18), low 6 (B19–B24).

## What I could not check

- The docking sequence was not played through, so the docking camera's real closest distance to the probe and drogue was not measured. The parachutes in flight were not rendered (`drogue`, `canopy` and `petal` not looked at), nor were the SLA panels and the LM inside the SLA.
- I did not open the LM Operations Handbook, the Saturn V News Reference, or any AS11-44-66xx photograph of Columbia from Eagle. So the positions of the SM lights and antennas, the tape width on the CM, the LM panel layouts and the S-IVB/IU detail rest on the sources named in each row, not on a drawing.
- In the cockpit runs my zoom and turn commands did not take effect: the four CM and four LM cockpit images show the same default view. Closest-view judgements of the cabins come from those default views and from the code.
- `flight.rate=0` did not stop the clock in every chapter, so the lighting differs between shots of one part.
- Nothing was compared at true 100% against a photograph from the same viewpoint, except the docking target (5363), the LM from orbit (6642) and the recovered CM (S69-21698).

## Columbia on 21 December

B1 is partly fixed. B7 is fixed for the finish. See [before and after in Earth orbit and lunar orbit](columbia-comparison.jpg). The earlier build occupies the left column. The same hatch, from the same camera, changes from near black over Earth to bright silver above the Moon. The close view shows clouds on the same side as the blue horizon.

The material named in the original audit needs correcting. [NASA TN D-7564, pp. 5–6](https://ntrs.nasa.gov/api/citations/19740007423/downloads/19740007423.pdf#page=9) describes pressure-sensitive Kapton coated with aluminium and oxidised silicon monoxide over the ablator. [AS11-37-5443](https://images-assets.nasa.gov/image/as11-37-5443/as11-37-5443~orig.jpg) shows the window in the hatch between the two rendezvous windows and a reflective door. The placement of highlights in the game differs from that photograph. The simulated attitude and viewing direction determine which part of the cone faces the Moon.

- `e5bf87c` uses the Sun, the planet's angular diameter and the Earth, cloud and lunar albedo maps for the reflection. A pixel crossing a seam samples both slopes. Fine wrinkles fade with distance. The cover gives way to the existing heat damage during entry. Hinges, glass, the cabin lining and the open door on the pad retain their own materials.
- The 120 tapered runs, 4 to 10 cm pitch, 3.2 mm overlap, small puckers and optical roughness are estimates. I could not verify a tape layout drawing for CM-107. Nearby vehicles, their shadows on one another and the fine hatch markings in the photograph remain outside this reflection model.
- Run `PORT=4197 node scripts/check-thermal-skin.mjs` in headless Chrome. The check uses 15 fixed views offline, including the two after release and the burnt hull at sea. The 644 × 510 central crop of the hatch rose from 29 to 86 on a brightness scale of 0 to 255 between the two orbital close-ups. The recovered view differed from the previous build by at most one level per channel.
- With `PAN=1 ONLY=earth,detail,moon,skin,pass,service`, eight quarter-pixel steps in each view changed mean brightness by at most 1.37 levels per pixel per step. In the lunar front view, 0.36% of pixels changed by more than 40 levels per step, down from 0.49% on the first reflection trial. The original matte model had less contrast and fewer of these jumps. This checks sensitivity to sampling. It cannot measure perceived smoothness in a visible browser.
- TypeScript and all 47 focused tests passed. `2326af9` also updates the [orbital lighting measurements](../lighting.md#orbital-check-on-21-december).

## Eagle’s blankets on 21 December

B13 is partly fixed in `9bc5b2c`. See the [bay and the collector in close-up](foil-scenes.jpg). The earlier shader already had a 37 cm layer, but it used different scales on hanging sheets and wrapped struts. The two now agree in metres. A 10.3 cm tile adds a finer set of pleats to the bright film close to the camera. At 1,024 source texels this gives about 9,940 samples per metre before filtering. The large folds still follow the existing geometry. Adjacent facets share reflected light at a grazing angle. The shadow and colour passes use the same geometry.

In the [headless test](../../../scripts/check-thermal-skin.mjs), `PAN=1 ONLY=bay,strut,rear,leg` takes eight quarter-pixel steps at 1,440 × 900. The fraction of pixels that changed more than 40 brightness levels in a step went from 0.168% to 0.130% at the strut and from 0.341% to 0.303% at the rear. It rose from 0.859% to 0.915% looking along the ladder leg, with the flag and the crew in the background. The close views retain some speckling on thin edges. This is a sampling test in a headless browser. The fine wrinkles and their strength are reconstructed.

## Columbia after entry on 21 December

**B6 and X3 improved in `df0ab14`.** [The comparison](columbia-recovery.jpg) shows the earlier and current finish in the same light. Below are the hatch and the far side. The broad discoloured patches and dark areas around the jets follow [S69-21294](https://images-assets.nasa.gov/image/S69-21294/S69-21294~orig.jpg), [S69-21698](https://images-assets.nasa.gov/image/s69-21698/s69-21698~orig.jpg) and [S69-21783](https://images-assets.nasa.gov/image/S69-21783/S69-21783~orig.jpg). The photographs and the game have different lighting. The film is coated Kapton, as described in [NASA TN D-7564](https://ntrs.nasa.gov/api/citations/19740007423/downloads/19740007423.pdf#page=9). This corrects the material name in the original B6 row.

The model keeps the seams from orbit. Intact strips reflect the sky and sea, while exposed patches scatter the light. The outside of the closed hatch uses the same coordinates as the surrounding cone for the marks. Its own seams, glass, fasteners and lining remain separate. Four energy totals from the aft shield guide the result. The cone uses an angular interpolation with less heating on the lee side and more influence from the shoulder near the base. Heat flow on the cone, the sizes of the marks and where individual strips come away are estimates. Older saves without the full profile use the scalar heating history.

The [offline check](../../../scripts/check-thermal-skin.mjs) removes one recorded load at a time and then restores it with the ocean and the finished cloud map held still. The restored mean brightness agreed to 0.001 levels on a 0–255 scale in each view.

| View | Absorbed energy in the rehearsal, MJ/m² | Mean absolute brightness change |
| --- | ---: | ---: |
| Hatch, windward | 156.24 | 9.140 |
| Far side, lee | 76.38 | 3.763 |
| Side, flank | 103.64 | 6.781 |
| Jet, shoulder | 166.19 | 0.902 |

With eight quarter-pixel steps, 0.115% of pixels at the hatch and 0.003% by the jets changed by over 40 levels per step. Build `64713a53945998c` passed TypeScript, 44 focused tests, all 56 finish views and [both recovery runs](../../../scripts/check-recovery.mjs), including offline replay.
