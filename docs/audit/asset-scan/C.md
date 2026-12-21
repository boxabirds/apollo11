# Asset scan C: crew and suits (faces first)

**21 December 2026 follow-up for S5.** The [lunar overshoe](../suits.md#lunar-overshoes) now has a ribbed silicone toe, bound woven upper, snap fasteners and mirrored buckles. A planted sole stays on its mark while the upper follows the shin. [Inspect the clasp, bend and tread](http://127.0.0.1:4197/?learn=overshoe). The S5 row below describes the earlier mesh.

**20 December 2026 follow-up.** F1. Moving the front of the cap shell back 16 mm while preserving its rear edge clears both eyes. The packed mesh is checked against the uncovered face in tests/carrier.test.ts. Headless Chrome close-ups confirmed the fix in both command and lunar module cabins.

17 December 2026 · clean export of HEAD `1d1e290` in `.work/ml-scan-C`, served on quintus (`~/moonlander-scanC`, vite 4273), headless Chrome, WebGPU, 1440 x 900, Easy, Auto play. One Chrome at a time. The simulation was frozen after loading (`flight.advance=()=>{}`) and the lens was placed by wrapping `world.frameCamera` (script `.work/asset-scan/C/shots.mjs`, shot lists `mkshots.mjs`, `mk3.mjs`). Face sizes on screen were measured by projecting two points of each head frame (chin, head-local y=0.06 m, and brow, y=0.235 m, both at z=0.09 m) through the live camera. Images: `.work/asset-scan/C/` (named crops) and `raw/`, `raw2/`, `raw3/` (full frames, JPEG).

Earlier passes (audit 20261216, status 20261217, docs/audit/suits.md) are not repeated. Rows here are what is still less detailed or less real than it could be. Where a row overlaps an audit ID it says so.

## 1. Faces (owner's priority)

### 1.1 Which faces exist, and how they are built

| Who | Where seen | Mesh (manifest tris) | How the face is made |
|---|---|---|---|
| CDR, CMP, LMP with comm cap (`carrier`) | White Room walk, couches at launch, 0:15 to 8 h, 95 to 132 h, Eagle's cabin | `carrier` 34,324 (with `bubble` 2,976, `pressureHelmet` 2,856) | `face()` loft in `models/pressure.mjs` plus cap shells, earcups, mic booms |
| CDR, CMP, LMP in coveralls (`headset`, `headsetAlt`, `headsetClip`) | Coasts 8 h to 95 h, entry from 132:19 | 52,176 / 52,176 / 50,836 | `face()` + `hair()` + ear (ellipsoid and tube) + headset, `models/flightWear.mjs` |
| Closeout team: leader, helper, suit technician, backup (Haise) in the cabin | White Room and arm | `padHead` 50,164 + `padCap`/`leadCap` 712 | `face()` + `hair()` + ears, `models/closeout.mjs` |
| Moonwalkers | Surface | `helmet` 29,088 | No face. Inside the LEVA there is only a 'rubber' ellipsoid; the gold visor is an opaque mirror (`surface.wgsl` k==8) |
| Recovery swimmers (UDT) | Splashdown | `frogman` 1,892 | A 14 x 10 segment 'complexion' ellipsoid head and a box mask |
| Helicopter crews, Hornet crew, Mission Control, the President, MQF | — | none | Not modelled: no draw call exists (grep of `src/`; the President's call is audio only, `ceremony.ts`) |

Facts common to every face above (`models/pressure.mjs:44-113`, `src/gpu/surface.wgsl:1526-1560`):

- **One face for everybody.** The same loft serves all three astronauts and all four closeout men. The only variation is `alt` (cheeks 6.8% wider, used by `headsetAlt`) and a per-instance darkening of skin colour (`in.prop.y`). In the default White Room frame the helper, the pad leader and Collins (through his bubble) all have the same face.
- **Geometry.** A lofted ellipse, 115 rows x 108 columns, about 24,800 triangles over the whole head. Rows are 2.35 mm apart between chin and brow, columns about 5.5 mm apart at the cheek. Features are sums of Gaussian bumps on that surface: nose, brow ridge, cheeks, a 4.7 mm deep eye-socket dip, lips. Brows are two tubes per side (2.2 and 1.9 mm radius), nostrils are dark ellipsoids, lips one 2.5 mm tube, ears an ellipsoid plus a 16-segment tube ring. **There is no eyeball, cornea, eyelid, tear line, philtrum or nasolabial fold in the geometry.**
- **No texture at all.** No albedo, normal, roughness or cavity map. Texel density is therefore not defined; detail comes from shader noise: `grain(p.xy*638)` gives a 1.6 mm cell for skin colour (±3.8%) and normal (±3.5%), roughness 0.68 to 0.76, no subsurface term, no second specular lobe, a fixed AO term below y=0.1 m.
- **Eyes are painted.** The shader draws an almond outline (28 mm wide), iris (5.3 mm radius), pupil, one fixed specular dot, lash line and a lower lid shadow onto the loft, only where `base.r>.804` and z>0.061 m. Blink is a time function. Seen from the side the "eye" is a decal on a curved cheek.

### 1.2 Pixels on screen (1440 x 900)

| Scene and view | Face | Distance | Face height on screen (chin to brow) |
|---|---|---|---|
| White Room, default first-person (commander's eyes) | helper (team) | 1.8 m | 71 px |
| same | pad leader | 2.6 m | 49 px |
| same | Collins through his bubble | 3.6 m | 33 px |
| Access arm, tracking view (C) | commander | 2.24 m | 78 px |
| same | Collins / team | 5.7 / 8.8 m | 29 / 18 px |
| Couch at launch, seat view turned to the CMP (fov 58°) | CMP | 0.63 m | 227 px |
| same at the player's tightest cabin lens (`lensRange` 0.2, fov 15.3°) | CMP / LMP | 0.62 / 1.2 m | 952 / 485 px |
| Lunar orbit, coveralls, seat view (fov 52°) | CMP | 0.62 m | 262 px |
| same, tightest lens | CMP | 0.61 m | 980 px |
| Eagle's cabin, other crewman | LMP | 1.09 m | about 115 px at fov 64°, about 540 px at the tightest lens (computed from the measured distance, not rendered) |
| Moon, default tracking | visor of either man | 2.0 m | 104 px (no face behind it) |
| Moon, closest the zoom allows (`standoff` 0.8 m from the chest, `suitClear` 0.55 m) | visor | 0.56 m | 535 px |
| Splashdown, default | swimmer's head | far | about 5 px |

So the player can fill the whole screen height with an astronaut's face from his own couch, in every coast, at the tightest cabin lens. That is the view the faces must survive.

### 1.3 What the faces look like (100% crops)

- `F1-arm-track-cdr-face-400.jpg` (tracking view, 78 px, enlarged 4x for reading): white patches where the eyes should be.
- `F1-commcap-eyes-cmp-0.27m.jpg`, `F1-commcap-eyes-lm-0.27m.jpg`: the cause, close up. The white comm-cap shell comes through both eye sockets; the painted eyes are hidden under it.
- `F2-padhead-painted-eyes-0.22m.jpg`: closeout face without a cap: decal eyes with one fixed highlight, no lids, nostrils as black beads, blob ears, uniform orange-brown skin, and a vertical shading crease down the midline of the nose and forehead.
- `F3-coveralls-profile-maxzoom.jpg` (980 px, a view the player can reach): profile shows the painted eye flat on the cheek, a ring-shaped ear with visible facets, skin noise that reads as wood grain, the lip as a red bead at the chin.
- `F4-coveralls-seat-glance-fov52.jpg` (262 px, default seat view turned): helmet-like hair shell with a fringe, a long cylindrical neck, the same face as the commander's.
- `F5-sealed-seat-glance-fov58.jpg`, `F5-sealed-seat-glance-maxzoom.jpg`: suited CMP from the commander's couch; earcup, cap, eye sockets filled white.
- `F6-whiteroom-default.jpg`, `arm-default-faces-300.jpg`: the White Room team as the player first sees them.
- `F8-splash-swimmers.jpg`, `F-swimmer-600.jpg`: swimmers.

**Reference photographs.** The repo holds no portrait of any crew member or team member. `public/assets/learn/surface-s69-38889.jpg` (2368 x 1879) shows the suit laid out, with no person. Public NASA portraits found by web search (captions read in search results; I did not open the image pages): S69-31739, the official crew portrait (Armstrong, Collins, Aldrin; frame number from the NASA gallery link on the Wikipedia file page), S69-31742 (Collins) and S69-31743 (Aldrin). I found no number for Armstrong's individual portrait. KSC-69PC-338 (the closeout team in the White Room) is cited in `models/closeout.mjs` for clothing and is not in the repo. So I could not compare a face 1:1 with a photograph. The comparison above is against what any face must have (eyes, lids, ears, skin), not against a likeness.

**Licensing and privacy.** NASA photographs are generally not copyrighted. NASA's media guidelines also restrict using the likeness of identifiable people in a way that suggests endorsement; I have not opened that page in this pass, so treat that as unverified. Likeness of Armstrong, Collins and Aldrin is a publicity-rights question for the owner, the same kind of question as R72 (cloned voices). The game already chooses an "original commander" (E11, R92) and states the team's faces are not portraits (`src/learn/launch.ts:319`). No Mission Control or ground staff are modelled, so no named controller is shown. Do not add one without a NASA public-domain photograph and a decision by the owner.

### 1.4 Causes, in order of effect

1. The comm-cap shell intersects the eye sockets (F1 below). This alone makes every suited astronaut look eyeless at default distance.
2. One shared, Gaussian-sum face with no eye geometry; no textures; no skin shading model. At 227 to 980 px this reads as a doll.
3. `abs(x)` in the Gaussian terms with a non-zero centre (`g(11,137,...)`, `g(30,178,...)`, `g(24,111,...)` and others) gives a kink in the surface at x=0: the midline crease.
4. Hair as a solid shell; ears as primitives; neck as the loft's lower cylinder.

## 2. Ranked findings

Rank = how often the player sees it at normal settings x size of the gap. IDs F = faces, S = suits and kit.

### High (an expert would call it poor at the default view)

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data exists? | Files |
|---|---|---|---|---|---|---|
| F1 | Eyes of every capped astronaut | The white comm-cap shell `cap` ellipsoid (centre 0, 0.205, -0.014 m; radii 0.098, 0.096, 0.119) reaches about z=93 mm at the eye (x=31, y=177 mm), while the loft there is about 90 mm after its 4.7 mm socket dip. The cap shows through both sockets as white blobs; the painted eyes are hidden. Seen on the arm, in the couches, in Eagle, in every "open"/"sealed" clothing period | `F1-arm-track-cdr-face-400.jpg` (78 px default tracking), `F1-commcap-eyes-cmp-0.27m.jpg`, `F1-commcap-eyes-lm-0.27m.jpg`, `F5-sealed-seat-glance-maxzoom.jpg` | Trim the cap front to sit on the forehead above the brows (as the carrier does in flight photos), or push it back; add a test that no `carrier` vertex lies in front of the face loft below brow height | Arithmetic from the code. Photographs of the comm carrier are not in the repo; the crew portrait S69-31739 is not a cap photo | `models/pressure.mjs` `carrier()`, `face()` |
| F2 | Faces: geometry | One face for all seven people; no eyeballs, lids, philtrum, nasolabial folds; features are tubes and beads; vertical crease at the midline | `F2-padhead-painted-eyes-0.22m.jpg`, `F3-coveralls-profile-maxzoom.jpg`, `F4-coveralls-seat-glance-fov52.jpg`; faces 227 px (default seat glance) to 980 px (tightest cabin lens) | Sculpted head meshes, several generic heads (not likenesses unless the owner decides otherwise), 20k to 40k triangles each; separate eyeballs (sclera, iris, cornea bulge that refracts and reflects), upper and lower lids, tear line; ears as sculpted meshes; smooth `|x|` (for example `sqrt(x*x+e*e)`) in the loft if it is kept | Shape: general anatomy, no source needed. Likeness: S69-31739, S69-31742, S69-31743 (NASA, numbers from search) only if the owner decides; no Armstrong number found | `models/pressure.mjs`, `models/flightWear.mjs`, `models/closeout.mjs`, `src/world/astronaut.ts:94-104` |
| F3 | Faces: skin and eye shading | No textures; 1.6 mm noise reads as wood grain at 980 px; no subsurface scattering, no oily specular lobe, no cavity shading; eyes are a flat painted decal with a fixed highlight | `F3-coveralls-profile-maxzoom.jpg`, `F2-padhead-painted-eyes-0.22m.jpg` | Albedo, normal and roughness maps per head (2048 px covers the face at about 5 px/mm, enough for 980 px on screen); a skin model with wrap or pre-integrated diffusion and a two-lobe specular; eye shader with cornea refraction and a view-dependent highlight; blink and lids in geometry | No source needed beyond general skin data | `src/gpu/surface.wgsl:1526-1560` (k==42), new textures in `public/assets/models/` |
| S1 | Gold visor reflection at the closest lens | The environment cube is 288 px per face on desktop, 128 on touch (`renderer.ts:191`). At the default 2 m the visor is about 100 px and holds; at the closest zoom (0.56 m, visor about 600 px across) the reflected LM, flag and partner are blocky and soft, while AS11-40-5903 shows a sharp reflection. E81's colour is a separate, partly fixed row | `C-visor-0.56m.jpg`, `C-eva-default-lmp-helmet-100.jpg` | Raise the probe to 512 to 1024 px when the lens is near a visor, or trace the near scene for the visor; keep mip filtering | AS11-40-5903 in the repo (904 x 913 only); larger scans exist on the ALSJ | `src/gpu/renderer.ts`, `src/gpu/surface.wgsl` k==8 |
| S2 | Suit cloth detail | The outer garment is a mass-spring grid of 4,525 vertices; 40 columns round the torso give about 2.75 cm spacing, so creases smaller than about 5 cm cannot form. In the tracking view the suit reads as smooth quilted lumps; the closeout coveralls read as fleece. No normal or displacement detail for Beta-cloth folds, seams or restraint lines between grid vertices | `F6-arm-tracking-default.jpg`, `F6-whiteroom-default.jpg`, `C-front-backlit.jpg` | A crease normal map driven by the grid's local compression, seam and stitch lines in UV space, convolute rings at elbows, knees and shoulders where the cover is tight; a cotton-twill material for the coveralls | S69-38889 (2368 x 1879, in repo); the flown-suit photographs page cited in docs/audit/suits.md (A11BA-Flown-Suit); KSC-69PC-338 for the coveralls (not in repo) | `src/cloth/cover.ts`, `src/cloth/suitPattern.ts`, `src/gpu/surface.wgsl` cloth kinds |

### Medium (visible when the player looks closely)

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data exists? | Files |
|---|---|---|---|---|---|---|
| F4 | Hair | A solid shell plus 64 strand tubes reads as a bowl-shaped wig, with a fringe | `F4-coveralls-seat-glance-fov52.jpg` | Short 1969-style cuts as hair cards or a shell with strand shading and alpha at the hairline | S69-31739 shows the haircuts (from search, not opened) | `models/pressure.mjs` `hair()` |
| F5 | Ears and neck | Ears are an ellipsoid plus a 16-segment tube ring, faceted at 980 px; the neck is the loft's lower cylinder and looks long above the coverall collar. I have no anthropometric source open for neck length, so this is a visual judgement | `F3-coveralls-profile-maxzoom.jpg`, `F4-coveralls-seat-glance-fov52.jpg` | Sculpted ears; neck with sternocleidomastoid and Adam's apple, set into the collar | General anatomy | `models/flightWear.mjs`, `models/closeout.mjs`, `models/pressure.mjs` |
| F6 | Closeout team faces | Same face as the astronauts, no variation in age or build; the four men are first seen at 49 to 71 px in the default White Room view | `F6-whiteroom-default.jpg`, `arm-default-faces-300.jpg` | At least four distinct generic heads; caps checked against KSC-69PC-338 | KSC-69PC-338 cited in code, not in repo; not opened | `models/closeout.mjs`, `src/world/whiteRoomCrew.ts` |
| S3 | Shadow edges on the suit | Shadows fall on the suit in 5 to 8 px stair steps at close range, for example the staff's shadow on the commander's leg | `C-leg-dust-edge-100.jpg`, `C-legs-boots.jpg` | Higher shadow resolution or a contact-shadow pass near the camera when it is within about 1 m of a crewman. Shared with the lighting family | — | `src/world/world.ts` (shadowWidth), renderer shadow pass |
| S4 | Silhouette sparkle on hoses and the RCU | Bright dotted pixels run along the edges of hoses and the chest unit when back-lit | `C-rcu-hoses-100.jpg` | Specular anti-aliasing (roughness from normal variance) or MSAA on thin parts; check the rim term | — | `src/gpu/surface.wgsl` |
| S5 | Overboot | Smooth upper with few parts (3,428 triangles); at 1.3 m it reads as a sneaker. The sole and lug pattern follow SD 69-419-4 table 3; the Beta-cloth upper, its tabs and the dust in the welt do not show | `C-legs-boots.jpg` | Upper with Beta-cloth weave and fold normal map, latch and strap hardware in proportion, dust packed in the sole lugs | SD 69-419-4 is cited in the model; S69-38889 shows the boots | `models/suit.mjs` `boot()`, `src/world/soil.ts` |
| S6 | Glove fingers | At 200% the fingers show thin bright slivers between them and capsule-shaped blue tips | `C-glove-200.jpg` | Check the finger gap shading and tip shape against the flown left glove (NASM record cited in suits.md) | NASM A19730040002 page (cited, not opened here) | `models/gloves.mjs`, `src/gpu/glove.wgsl` |
| S7 | RCU top label | The chest unit carries a large red "CDR" or black "LMP" (marking tiles). Audit E79 lists the chest unit reading CDR or LMP as the game's stand-in for a name tag; name tags now exist, but the RCU legend remains. I did not find a photograph in the repo that shows such a legend on an Apollo 11 RCU | `C-front-backlit.jpg`, `C-rcu-hoses-100.jpg` | Check against the RCU photographs on alsj-RCU.html (cited in docs/audit/suits.md) and remove the legend if no photograph shows it | alsj-RCU.html (cited, not opened in this pass) | `scripts/markings.mjs` (tiles 'CDR', 'LMP'), `models/backpack.mjs` |
| S8 | Suit white and dirt | Status report: E82 partly, the legs read grey above the knee in the AS11-40-5903 viewpoint. I did not re-measure; in my frames the grey on the legs was mostly shadow, which S3 makes harder to judge | status report row E82 | As E82 | AS11-40-5903 | `src/gpu/surface.wgsl` clothFill, `src/world/soil.ts` |

### Low (minor)

| ID | Part | What is wrong or lacking | Evidence | What a better version needs | Data exists? | Files |
|---|---|---|---|---|---|---|
| F7 | Recovery swimmers | Head a 14 x 10 segment ellipsoid, mask a box, body ellipsoids and rods (1,892 triangles). About 5 px for the face at the default view | `F8-splash-swimmers.jpg`, `F-swimmer-600.jpg` | Wetsuit hood, mask with a frame and glass, snorkel; only if the camera is brought close | Recovery photographs exist in the repo's Learn set (entry-*.jpg); not compared | `models/seaKing.mjs` `frogman()` |
| F8 | People not modelled | No helicopter crew in the open doors, no deck crew, no Mission Control, no President or MQF | `F-helo-door-400.jpg`, grep of `src/` | Only if scenes are added; then generic people, or NASA public-domain photographs with the owner's decision | Not checked | — |
| F9 | Faces on the Moon | None: the LEVA holds a rubber ellipsoid, and the gold visor is an opaque mirror. Whether either man raised the gold visor in a frame the game shows, I did not check | `C-visor-0.56m.jpg` | If a photograph shows a raised visor at a moment the game stages, a head inside the LEVA | ALSJ frame list (not checked) | `models/leva.mjs`, `src/gpu/surface.wgsl` k==8 |
| S9 | Bubble helmet | One reflecting interface only, plus a fixed 10.7% grey veil (`dome` shader). Physically close (about 5% at normal incidence); the strong red reflection over the commander's face on the arm comes from the bright gantry, which is right | `F7-bubble-reflection-over-face-0.46m.jpg` | Optional: second (inner) interface | — | `src/gpu/surface.wgsl` `dome` |

## 3. Counts

High 5 (F1, F2, F3, S1, S2). Medium 9 (F4, F5, F6, S3 to S8). Low 4 (F7, F8, F9, S9). Total 18.

## 4. What I could not check

- No face was compared with a photograph of the real person: the repo has no portraits, and I did not download any. NASA photo numbers above come from search-result captions; the pages were not opened. NASA's guideline on likeness and endorsement was not opened.
- The player's closest views on the access arm and the Moon were not driven through the real input path. `world.zoom` did not change the arm tracking view; the Moon limits come from `src/world/chase.ts` (0.8 m standoff, 0.55 m clearance), the cabin limit from `lensRange` (0.2, fov 15.3°). The LM figure (about 540 px) is computed, not rendered.
- Swimmers were seen only at the default distance. Helicopter interiors were not entered.
- Not covered in depth: PLSS and OPS panel layout, umbilical connector colours and positions, cuff checklist print at 100%, tethers, the chest camera, Learn's own hardware viewer (`?learn=rcu`, `?learn=suit-hoses`, `?learn=grip-test`), hand poses and tool grips. Earlier rows (E05, E21, E78 to E84, L28, L29, L41) were not re-rated.
- Dust staining was not judged against photographs, because shadow aliasing (S3) masked it in my frames.
- Reference images in the repo are small (AS11-40-5903 is 904 x 913), so 100% comparisons of stitching and seams were not possible.
