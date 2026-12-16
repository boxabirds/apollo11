# Resuming Apollo 11

Start with the first lines and latest feedback rows in [the plan](plan.md), then check `git status --short` and `git log --oneline -20`. The baseline `9fa7b1c` is the whole pre-existing game including original music, offline assets and procedural model recipes. The repository is local. A commit can precede installation on the two local servers.

## Handover on 16 December 2026 at 11:07 UTC

The user asked to stop after the camera corrections, update the plan and leave a clean handover. Build `939dc9ab8ca1150` is installed locally on [4196](http://127.0.0.1:4196/) and [4197](http://127.0.0.1:4197/). 4196 is the main flight. 4197 isolates chapter tests, local storage, settings and the service worker from that flight. Both serve identical content. [Voice comparisons](http://127.0.0.1:4197/listen.html) live on the same origin. Temporary lab servers and test browser sessions were closed. No remote deployment or push was made.

For a visual check open the [outward](http://127.0.0.1:4197/?chapter=outward) or [inward](http://127.0.0.1:4197/?chapter=inward) chapter. Approve the midcourse correction once, leave speed on Auto and wait for the director. On the outward leg the camera looks through the side window, moves through the glass, tracks Earth, pulls out to the rotating Earth–Moon frame and returns to the vehicle for Earthset. The return begins over the receding Moon. The wide shot lasts 5.85 seconds. [Total timings and projection](audit/orbits.md#6-time-graphics-and-verification-limits) include the camera travel. V reverses cabin views, C cycles cameras and Shift-drag pans.

### Commits worth reading

- `d5a37f2` and `18fc21f` remove the previous-frame blend and move the exterior camera in 3D. Keep explicit timeline seeks distinct from directed transitions.
- `1bf3cb3`, `b9300f2`, `05ad172` add [the window apertures and reversible path](audit/window-flight.md). The director passes a virtual eye through solid glass. Extreme manual offsets and all nearby geometry have limited coverage.
- `671c30c`, `b1899a0`, `912618b`, `2b364c2`, `7a2706d`, `c59d1d4`, `40b03a6` connect the transfer clock, map and arrival. In `src/world/navigation.ts`, the ray to the ship clears the lunar horizon, the departure stays in frame and the destination remains visible on approach. The map is SVG linework projected over the live WebGPU scene.
- `78d41be`, `56036d3`, `6dd3f07`, `281e731` place [dated Earth imagery](audit/blue-marble.md) on the globe and align the lunar lighting. The weather outside the two exposures, spacecraft roll, glass thicknesses and near-limb response are approximations.
- `7cb37d6`, `420a196`, `e5933cf`, `e83f9cf` cover [the shared surface mesh, swept contacts, guidance and checks](audit/rocks.md). Scripted tool tasks still prescribe horizontal paths. Mixed rock and soil contacts suppress the full footprint. The collision hull is conservative around recesses.
- `79a67ce` records the jump reaction sources and replay checks. The introductory and first-walk panels have independent preferences.

### Checks on the release

- TypeScript passed. The following 44 tests passed, including the Auto and Fast 60 Hz transfer sweeps and the four lunar overview moves. See `b285073`, `edf0342` and `2f5ca04`.
- Chrome WebGPU completed both transfers offline at 1512 × 900 and 390 × 844 with touch emulated. Temporary captures were cleared. The commands below recreate them in `artifacts/checks/departures/`. The camera tests run against the production distribution. The portable ZIP previously passed independent loopback, byte-range and digest checks on all 1,436 assets. The ZIP is now absent. Regenerate it only if a separate portable copy is needed.

```sh
npm run check
node --import tsx --test tests/{journey,transfer,camera-path,windowFlight,orbit-audit}.test.ts
PORT=4197 node scripts/check-departures.mjs
TOUCH=1 PORT=4197 node scripts/check-departures.mjs
node scripts/check-portable.mjs
```

### Next session

1. Start with the [plan](plan.md). Run the complete test suite and [full offline flights](audit/performance.md) on the new build, one GPU run at a time. Prior complete flights and fullscreen results describe an earlier build. The 60 fps walking sample is short and used adaptive resolution. A real phone remains unverified.
2. Review camera interruptions during mid-transfer rate changes, very large pan offsets, gallery entry and return, and the beginning of crew ingress. Manual gallery photo selection and explicit mission seeks still change contexts immediately. Inspect the dark lunar approach on an actual display.
3. Check the gallery’s Learn entry and return path, including the article for each date. The shader and picker support the disk. The guide wiring from the gallery needs verification. Keep the unresolved engineering assumptions in the audits visible when reporting fidelity.

## Local development

The project runs with Node and npm. Installed packages are already present here. For a fresh clone use `npm ci`. The offline copy runs without installing packages. The WebGPU game needs Chrome or another WebGPU browser on a secure origin such as localhost. `npm run dev` runs Vite. `npm run models` regenerates the bundled procedural Sculta assets when recipes change.

Run `npm run check` for types, `node --import tsx --test tests/journey.test.ts` for a focused test or `npm test` for the suite. `npm run build` creates the rehearsal, asset hashes and offline worker, then publishes to `dist/`. `npm run play` serves that folder at [4196](http://127.0.0.1:4196/). Use `PORT=4197 npm run play` from this project if another origin is needed with the same files. Both server processes read the same `dist/` directory. A successful build updates both origins. No mirror or file synchronization is needed.

Compare `data-bundle` on both served index pages with the plan. The game keeps snapshots and preferences per origin. Use disposable browser profiles for testing so a saved mission stays intact. The Playwright scripts use Chrome. For example, run `PORT=4197 node scripts/check-briefings.mjs` and repeat with `TOUCH=1`. `npm run portable` produces a self-contained copy. `node scripts/check-portable.mjs` verifies it.

### Disk cleanup and versioned inputs

Both `.source/` and `.local/` were cleared on 16 December. A rebuild with neither directory present produced the same `939dc9ab8ca1150` release. All 1,436 HTTP responses matched their digests on each port. Both servers now support MP3 byte ranges. The desktop and mobile voice comparison checks passed for all 16 tracks. The separate server origins keep browser saves independent.

[Versioned inputs and restoration instructions](../scripts/inputs/README.md) cover the OpenSim and JPL inputs (`d794db3`), Earth and Cape maps (`6b093c3`), lunar data (`1d643b4`, `cdc916f`), pinned speech dependencies (`17c308b`) and lossless synthetic dialogue masters (`fea4e41`). The final game assets are in Git. Restore the large external datasets and models only when regenerating the corresponding assets. The previous scratch labs and temporary screenshots are gone.

`5ec40aa` releases staging copies after successful publication. A normal build leaves about 2.7 MiB under `.local/`, chiefly the optional rehearsal cache. `82e4bff` sends the voice comparison check to 4197 and stores its screenshots in `artifacts/checks/listen/`. Preserve `dist/` for current players.
