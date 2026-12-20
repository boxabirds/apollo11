# Asset scan A: launch hardware and site

**20 December 2026 follow-up.** A2, A11 and A12. Concrete walls now use their vertical coordinate for texture and normal detail. The packed crane hook reaches 85 ft from the tower centre and the concrete deflector rises 12.79 m from the floor. The measurements use the press kit cited below. The deflector remains a simplified wedge without rails. Headless Chrome checks covered the crane, platform side, trench and deflector.

17 December 2026 · Build: clean `git archive` of HEAD (`1d1e290`) in `.work/ml-scan-A`, served from `quintus:~/moonlander-scanA` (vite 4891, headless Chrome, WebGPU, 1440×900). One Chrome at a time.

Images: `.work/asset-scan/A/shots/` (49 full frames), `.work/asset-scan/A/cmp/` (100% crops `A-*`, side-by-side comparisons with reference photos `C-*`). Shot scripts: `shots.mjs`, `list*.json` (a `world.look` override places the camera exactly, in stack coordinates). Press kit text used for dimensions: `.work/asset-scan/A/src/lc39.txt`, taken from the Apollo 11 press kit PDF (`src/presskit.pdf`, pp. 161–176), which the repository already cites.

## 1. What the family is made of

Everything is procedural. There are no textures except the markings atlas, the flags and the two Cape photographs.

| Asset | Source | Triangles | Material / texture | Texel density |
|---|---|---:|---|---|
| S-IC `first` | models/saturn.mjs `first` | 26,848 | flat colour, roll pattern and frost in `saturn()` (src/gpu/surface.wgsl:269) | markings atlas 2048² = 256 px a tile: "USA" ≈124 texels/m, flag (512×384 png over 4.68×3.15 m) ≈110 texels/m |
| F-1 ×5 | `f1` | 13,004 each | flat colour | none |
| Interstage | `interstage` | 9,056 | flat | none |
| S-II `second` | `second` | 23,016 | flat + `saturn()` | "UNITED STATES" ≈149 texels/m |
| J-2 | `j2` | 6,768 | flat | none |
| S-IVB + IU `third` | `third` | 35,760 | flat + `saturn()` | none |
| SLA petal ×4 | `petal` | 2,444 each | flat | none |
| BPC + LES `escape` | `escape` | 6,670 | flat | none |
| ML base `deck` | models/complex.mjs `deck` | 11,420 | flat | none |
| Tower bay ×19 (`bay`, `entryBay`) | `bay` | 3,936 (4,752) each | `gantry` paint, grain noise only (surface.wgsl k==5) | none |
| Tower base legs | `base` | 912 | paint | none |
| Service arms 1–8 | `umbilical`, one mesh for all eight | 2,144 each | paint | none |
| Crane | `crane` | 2,992 | paint | none |
| Pad, trench, deflector, crawler ramp, spheres, poles | `pad` | 7,784 | `concrete`, k==9 → `groundTex` noise | none |
| Access arm 9 | models/ingress.mjs `access` + `accessBay` | 8,784 + 5,656 a bay | paint | none |
| White Room | models/whiteRoom.mjs | 28,308 | mixed | — |
| Ground round the pad | `public/assets/world/pad.webp` in `cape()` (src/gpu/sky.wgsl:246) | flat ground, ray-cast in the sky pass | 4096 px over 6,144 m | **0.67 texels/m (1.5 m a texel)** |
| Wider Cape | `coast.webp` | — | 3072 px over 81,920 m | 0.0375 texels/m (27 m a texel) |
| Sea | `sea()` sky.wgsl:200 | — | two grain-noise ripple layers and a sun glint | — |

## 2. How close the cameras get

| View | Closest distance | Source |
|---|---|---|
| Director, pad at T−2 h to liftoff | eye about 107 m from the stack axis, 155 m from the orbit target | src/world/world.ts:384 (`distance=155`) |
| Player lens buttons | zoom ≥ 0.2, so 31 m to the target | src/main.ts:560, src/world/lensLimits.ts `nearest=.2` |
| Player mouse wheel or pinch | zoom down to 0.001: **no practical limit**. Together with pan, the eye reaches any skin and can enter the hull (see A24) | src/controls.ts:146,168 `closest=1e-3` |
| Boarding on arm 9 (first person) | 0.3–2 m to the arm members, grating, duct and White Room; 6–20 m to the tower bays, BPC and SM | src/world/world.ts:340 |
| Title showroom | eye about 25 m from the S-II | src/world/launcher.ts showroom |

So for every part, "closest" means a few metres. Default distance means 100–160 m.

## 3. Findings, ranked by (visibility in normal play) × (size of gap)

### High: an expert would call it poor at the default view

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data exists? | Files |
|---|---|---|---|---|---|---|
| A1 | Pad mound, berm and crawlerway ramp | The whole mound and the 142 m wide ramp loft are one uniform, untextured grey "concrete" surface. In the photographs the mound slopes are grass and scrub, cut by a concrete edge wall, a perimeter road and a drainage ditch. The crawlerway is two 40 ft lanes of pale river rock with a grass median, not a 142 m slab. The press kit gives the roadway as 131 ft wide, "divided by a median strip", with a cover of river rock 6–8 in deep. | `cmp/C-berm-vs-69HC717.jpg`, `shots/p-wide.jpg`, `shots/p-south.jpg`, `shots/ref-aerial.jpg`, `shots/pad-crawler.jpg`. Ramp loft half-width 71 m at its base (complex.mjs:242) against a 131 ft (40 m) roadway | Split the mound into grass slopes (material that takes the pad photograph's tone plus scrub detail), a concrete hardstand top, the zig-zag edge wall and the perimeter road. Make the crawlerway two river-rock lanes (pebble shader) with a grass median. Ramp sides become grass. | Yes. 69-HC-717 and 6900560 (in public/assets/learn), S69-40640 (cited in the audit), press kit p.~171 (lc39.txt), USDA 1969 frame already registered in scripts/cape1969.py | models/complex.mjs `pad()`, src/world/padFloor.ts, src/gpu/surface.wgsl k==9 |
| A2 | All concrete vertical faces: trench walls, pad blocks, the band under the ML | `groundTex` projects on `pt.xz`, so every vertical face is smeared into vertical streaks. It reads as tan plywood, not concrete. It shows at default as the tan band under the launcher. | `cmp/A-concrete-woodgrain-100.jpg`, `shots/pad-trench.jpg`, `shots/ml-side.jpg`, `cmp/C-wide-vs-39525.jpg` (tan band) | Triplanar or normal-aligned projection for k==9. Add board-form or joint lines, staining, efflorescence and burn soot near the trench. | Photographs only; no drawing of the finish | src/gpu/surface.wgsl `groundTex` (l.659) and the k==9 branch (l.1422) |
| A3 | Service arms 1–8 | All eight are the same 2,144-triangle mesh: a 12.55 m parallel-chord box truss with straight rigid pipes and a box "head" against the skin. No flexible umbilical hoses, no carrier plates on the vehicle, no white insulated loops (arm 8 in 69-HC-717 has a big white line looping to the SM), and no per-stage differences in length, shape or level of equipment. They read as balconies. | `shots/t-arm-side.jpg`, `cmp/A-armhead-100.jpg`, `cmp/C-arm-vs-69HC717-arm8.jpg`, `shots/p-default.jpg`. src/world/launcher.ts:20 draws the one `umbilical` mesh at eight levels | One model for each arm (1–8), with its own truss form, umbilical carrier, drooping lines with sag, vehicle-side umbilical plates and retract linkage. Lines should swing and trail during retraction. | Partly. SA-507 flight manual §8 (cited in src/learn/launch.ts as p.187), TM X-62812 fig. 8 (cited in complex.mjs), photographs 69-HC-717, 39525, 39961. Arm lengths and weights are **not** in the press kit; I did not open the manual | models/complex.mjs `umbilical`, src/world/launcher.ts `complex()` |
| A4 | Roll-pattern black blocks (S-IC forward skirt and intertank, S-II/S-IVB interstage) | The block edges step in visible stairs at default and 31 m zoom. The black is flat and unlit, with no seams, specular or corrugation showing through. Across the black on the LOX tank top (y≈37.2–38 m) the frost mask draws a soft horizontal white gradient band, which looks like a rendering seam, not frost. | `cmp/A-rollpattern-steps-100.jpg`, `cmp/A-sii-interstage-jaggy-100.jpg`, `shots/p-z02.jpg` | Make the mask edges anti-aliased (analytic edge in angle with `fwidth`), and make the black paint a lit gloss or semi-gloss material that keeps the corrugation normals. Frost should follow photographed streaks, not a height smoothstep. | Yes. KSC-69PC-241 and -442, 69-HC-717 | src/gpu/surface.wgsl `saturn()` l.269–330 |
| A5 | Umbilical tower | 19 identical, perfectly clean red bays. Missing: the white insulated LOX/LH2 risers that zig-zag up the tower face, orange equipment cabinets, cable trays, level-specific platforms and the elevator machinery. No weathering or paint variation. It fills half the default frame. | `cmp/C-tower-vs-69HC717.jpg`, `shots/t-bay.jpg`, `cmp/C-wide-vs-39525.jpg` | A level-by-level equipment pass: propellant lines between the levels where arms connect, cabinets and trays. Paint variation, grime and rust streaks at joints. | Yes, photographs (69-HC-717, 6900560, 39525, 39961). No dimensioned drawing in the repo | models/complex.mjs `bay`, launcher.ts `complex()` |
| A6 | Mobile launcher deck and tail service masts | The deck is an empty, glossy, mirror-like grey slab (sky reflections). Missing: the 29 deck deluge nozzles (press kit), the blast-shield lining of the 45 ft opening, pipe runs, deck hatches and wear. The three TSMs are a box with two tubes, with no umbilical carrier or hood. The side walls carry an unsourced louvre pattern. | `shots/ml-deck.jpg`, `shots/c-deck-above.jpg`, `cmp/C-deck-vs-39961.jpg`, `shots/v-tsm.jpg` | Matte non-skid deck with scorch and water staining, nozzles, opening liner, TSMs modelled with carrier, hood and counterweight. Check the base side walls against photographs. | Partly. Press kit (nozzles, opening, deluge; lc39.txt l.150–167, 304). TSM dimensions should be in SA-507 §8, not opened. Photographs 39961, 39525 | models/complex.mjs `deck`, surface.wgsl (material code 1/0 for 'steel'/'iron') |
| A7 | Cloud edges at the Cape | Halftone or hatched speckle on cloud edges is still visible in live (unpaused) and paused frames. Audit L19 is marked fixed. | `cmp/A-cloud-dither-100.jpg`, `shots/ready-default.jpg` from the first unpaused run (dotted clouds left of centre), `shots/sea-east.jpg` | Resolve the jitter: temporal accumulation that also converges while paused, or a wider reconstruction filter. | n/a | src/gpu/weather.wgsl, src/gpu/sky.wgsl `resolvedWeather` |

### Medium: visible when the player looks closely

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data exists? | Files |
|---|---|---|---|---|---|---|
| A8 | Ground near the pad | The photograph holds 1.5 m a texel; below that, invented noise. At eye level (the camera floor is 1.7 m, padFloor.ts) it is a smeared green blur with streaks: no 3D scrub, palmetto, sand tracks, fences or drainage. It is visible at the bottom of the default frame and in every zoomed-out shot. | `cmp/A-grass-smear-100.jpg`, `shots/pad-ground.jpg`, `shots/p-wide.jpg` | Instanced low scrub and grass cards near the pad, ground mesh with real micro-relief, roads and ditches as geometry, anisotropic filtering of the photograph. | Photographs (69-HC-717 shows ditch, road, scrub). The vegetation species and heights are not documented in the repo | src/gpu/sky.wgsl `cape()` |
| A9 | Engine fairings and fins | Plain white cones and flat fin slabs with a metallic edge. No rivet rows, panel seams, access panels or titanium leading-edge colour. The retrorocket ports are dark crescents. | `cmp/A-fairing-blank-100.jpg`, `cmp/C-aft-vs-69H365.jpg` | Rivet and seam normal detail, fairing panels, retro exhaust covers, leading-edge finish. | Yes, 69-H-365 (in repo, detailed aft end), launch-fins.png (AS-506 fig. 22) | models/saturn.mjs `first`, surface.wgsl k==22 |
| A10 | Hold-down arms | Built from tubes on a 4.8 × 3.18 m plate, about 3.2 m tall. Press kit: "cast in one piece, about 6x9 feet at the base and 10 feet tall", i.e. 1.8 × 2.7 m. The model's footprint is about 3× the area, and its form (tubes) is wrong for a casting. | `cmp/A-holddown-100.jpg`; complex.mjs:44–53; lc39.txt l.194–196 | A single cast body with the hold-down clamp, release mechanism and base bolts, at the documented size. | Yes for size (press kit). Form: photographs only (39961 and 69-H-365 do not show it closely); a detail photo is still needed | models/complex.mjs `deck` (circle at 45°) |
| A11 | Flame trench and deflector | The deflector is one flat untextured wedge whose apex is 16.7 m above the trench floor. The press kit gives "height of the trench and deflector approximately 42 feet" (12.8 m). It has no refractory concrete face (press kit: 4.5 in of volcanic-ash aggregate with a calcium aluminate binder), no rails, and no storage position. The trench floor is pure black; the walls have no lining. The Learn article invites the player to look down through the deck at it. | `cmp/A-deflector-100.jpg`, `shots/pad-trench.jpg`; complex.mjs:297 (apex −10.4 against floor −27.1) | An inverted-V deflector of the right height with a refractory surface and erosion, rails, a trench floor with water and staining, and lined walls. | Height and finish: yes (press kit, lc39.txt l.319–334). Plan dimensions of the deflector: not found | models/complex.mjs `pad()` |
| A12 | Hammerhead crane | The hook sits 34.5 m from the tower centre. Press kit: "traverse radius of 85 feet" (25.9 m), so the jib is about 33% too long. Hook height is 113.2 m against 376 ft (114.6 m), which is fine. The cab and counterweight are plain boxes. The lightning mast top is 140.8 m above the deck; the tower is "398 feet above the launch platform" (121.3 m), and I found no source for the mast height. | `shots/t-crane.jpg`, `shots/p-south.jpg`; complex.mjs:200–229; lc39.txt l.156–159 | Shorten the jib to the 85 ft radius, add cab windows and machinery, find the mast height. | Radius and hook height: yes. Mast: no source found | models/complex.mjs `crane` |
| A13 | Stage skins (S-IC, S-II, S-IVB) | At close range the only fastener detail is a vertical line every 5.6° (about 0.49 m). There are no circumferential weld seams on the tanks, no rivet rows on the skirts, no umbilical doors and no vent staining. The corrugation is drawn as thin boxes that turn into blurry stripes with moiré from 5 to 30 m. | `shots/v-sii-top.jpg`, `shots/c-fins.jpg`, `shots/v-sic-fwd.jpg`, `shots/c-hold.jpg` | A normal-mapped or analytic corrugation and rivet shader, filtered by pixel size. Tank weld lines and the umbilical and access doors at their stations. | Yes. 69-H-365 (S-IC aft), 69-HC-717 (S-IVB/IU/SLA), TM X-62812 stations already used | models/saturn.mjs, surface.wgsl `saturn()` |
| A14 | Flag and lettering under frost | The frost wash (up to 82% white over y 16.2–37.2 m) turns the S-IC flag pastel pink and lavender, with a grey border. Photographed frost forms patchy streaks rather than a uniform veil. Whether the real flag looked dimmed on launch morning is **not verified**. | `cmp/A-flag-washed-100.jpg`, `shots/v-sic-flag.jpg` | Frost as streaks and patches following the tank, keeping paint saturated between them. Check the flag border against KSC-69PC-241. | KSC-69PC-241 (rollout, no frost), -442 (liftoff, flag edge-on) | surface.wgsl `saturn()` frost block l.316–329 |
| A15 | SLA, BPC, SM at the boarding level | The SLA is plain white with bolt rows and one pale band. 69-HC-717 shows panel lines and many small round markings. The BPC is a perfectly smooth white cone. The player sees these from 6–20 m throughout boarding. | `cmp/C-sla-vs-69HC717.jpg`, `shots/v-sla.jpg`, `shots/v-bpc.jpg` | SLA panel joints and the marking pattern from the photograph, BPC seams and fastener rings, slight paint sheen variation. | Yes, 69-HC-717 and 6900560 | models/saturn.mjs `petal`, `escape` |
| A16 | Sea and beach | The sea is uniform blue-green with a noisy speckled glint. There is no surf or breaker line and no wet sand; the beach is only a pale band of the photograph. 69-HC-717 and 6900560 show lines of white breakers. It is in view for the whole boarding phase (look left from arm 9). | `cmp/C-sea-vs-69HC717.jpg`, `cmp/A-sea-noshore-100.jpg`, `shots/arm-left.jpg` | Breaker bands along the shore line (`shore()` already exists), a foam and swash strip, a calmer filtered glint, a lagoon with its own darker tone. | Yes, photographs. The wave state on 16 July is not documented in the repo | src/gpu/sky.wgsl `sea()`, `cape()` |
| A17 | Crawlerway lanes from the ascent camera | From the director's climb and aerial views the pad complex is drawn until 2.7 km altitude. The grey slab of A1 dominates, and the LOX/LH2 lines run as two thin straight rods across bare ground. | `shots/ref-aerial.jpg` | Follows A1. Run the lines in their trenches and on their supports. | Press kit (1,500 ft of LH2 line), aerial photographs | models/complex.mjs `pad()` |
| A18 | S-IC base heat shield and F-1 engines | The base heat shield under the engines is plain dark; 69-H-365 shows insulation curtains and plumbing. The F-1s (13k triangles) carry hat bands but simplified turbopump plumbing. Visible only from under the stack. | `shots/v-eng-under.jpg`, `cmp/C-aft-vs-69H365.jpg` | Flexible curtains, heat-shield panels, denser F-1 plumbing near LOD. | Yes, 69-H-365, 6760478 (F-1 installation) | models/saturn.mjs `f1`, `first` |

### Low

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data exists? | Files |
|---|---|---|---|---|---|---|
| A19 | ML base size | Length 50.76 m (166.5 ft) against the press kit's 160 ft (+4%). Width 41.1 m and height 7.6 m match 135 ft and 25 ft. | complex.mjs:13; lc39.txt l.150 | Shorten the north block to 48.77 m and move the tower base accordingly. | Yes | models/complex.mjs `deck` |
| A20 | Access arm 9 and White Room finish | The geometry is good, but the paint is perfectly clean, the grating has no wear, and the duct is smooth with no seams or straps. | `shots/arm-default.jpg`, `arm-down.jpg`, `arm-right.jpg` | Paint wear on treads and handrails, scuffed grating, duct seams and clamps. | KSC-69PC-399 and -338 (cited in the code) | models/ingress.mjs |
| A21 | Pad perimeter poles | Each pole is an 11.3 m stick with a box. Whether these are lights or cameras, and their real form, is not sourced. The press kit mentions only "sixty television cameras" around the vehicle. | `shots/pad-pole.jpg`; complex.mjs:251–256 | Identify from photographs (39525 shows tall light poles on the deck edge and pad) and model them. | Photographs only | models/complex.mjs `pad()` |
| A22 | "SA-506 / S-IC-6" stencil on the S-IC | No source is given (scripts/markings.mjs:20). I found no photograph in the repo that shows it. | `shots/p-z02.jpg` | Verify against a close photograph of the S-IC or remove it. | Not found | scripts/markings.mjs, surface.wgsl l.291 |
| A23 | LES | The motor case, skirt and nozzles are adequate. The tower truss is white, which matches 39961. The canard and pitch-motor section is simplified. | `shots/v-les.jpg` | Small details only. | launch-escape-tower.png (P-186) in the repo | models/saturn.mjs `escape` |
| A24 | Camera clipping (not an asset, but it shows assets badly) | Wheel zoom has no lower limit (`closest=1e-3`) and pan moves the eye. In my runs the eye entered the S-IC (radius 2.8 m inside a 5 m hull) and showed the "USA" mirrored from inside. | `shots/c-eng.jpg`, `shots/c-hold.jpg`, `shots/c-deck.jpg` | Keep the eye outside the vehicle and complex hulls (a capsule test against the stack radius). | n/a | src/controls.ts, src/world/world.ts `look`/`frameCamera` |

## 4. Counts

- High: 7 (A1–A7)
- Medium: 11 (A8–A18)
- Low: 6 (A19–A24)

## 5. What I could not check

- I did not open the SA-507 flight manual §8 or TM X-62812. I have no arm lengths, arm levels, TSM or hold-down drawings, and no deflector plan dimensions. The arm levels in launcher.ts (`services`) were therefore not checked.
- No KSC-69PC-241, -399 or -338 in the repo. I judged the White Room, arm finish and flag border from the photographs that are in public/assets/learn.
- I did not determine which mobile launcher (ML-1/2/3) carried AS-506. I make no claim about prior-launch scorching.
- The colour and material of the ML base side walls, and whether the pad slopes were grass everywhere, rest on 69-HC-717 and 6900560 only (part of the mound).
- Liftoff and ascent effects (cloud, flame, ice, collar) were excluded as not in this family. I did not render T+0 to T+12 s.
- Renders were mostly taken paused at T−2:07 (the `ready` chapter). I did not check whether the cloud dither (A7) is reduced by temporal accumulation in continuous play, beyond one live frame where it is still visible.
- Mobile and portrait aspect ratios were not rendered.
- Quintus server stopped at the end. `.work/ml-scan-A` export kept.
