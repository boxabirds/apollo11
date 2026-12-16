# Resuming Apollo 11

Start with the first lines and latest feedback rows in [the plan](plan.md), then check `git status --short` and `git log --oneline -20`. The baseline `9fa7b1c` is the whole pre-existing game including original music, offline assets and procedural model recipes. The repository is local. A commit can precede installation on the two local servers.

## Work in progress on 16 December

- Both briefings passed the desktop and phone checks. Their two preferences are in `src/ui/briefings.ts` and `src/ui/kit.ts`. Recheck with `scripts/check-briefings.mjs` after changes to radio playback. Jump reactions and their disclosures are under review in `src/audio.ts` and `src/sound/`.
- Walking must use the same stones as `src/world/world.ts`. Verify boot clearance, jump support, both crew and the complete field route. See [gait](audit/gait.md) for the earlier tests.
- B opens both Earth portraits. [Leaving Earth](http://127.0.0.1:4197/?chapter=outward) and [Leaving the Moon](http://127.0.0.1:4197/?chapter=inward) are installed as 04a and 10a. The two windows and the black surround passed offline tests. Replace frame crossfades with continuous camera travel before signing off. The current timed Apollo 11 portrait is at T+023:02:50. Preserve its historical identity and keep Apollo 17 selectable separately. The transfer clock is in `src/flight/journey.ts`, the coast frames in `src/world/celestial.ts` and `coastAttitude.ts`, and the travel director in `src/ui/chart.ts`. The attitude model uses the [outbound](https://www.apollojournals.org/afj/ap11fj/04nav-housekeep.html#0105819) and [return](https://apollojournals.org/afj/ap11fj/21day6-tei.html#1365226) flight journals. [Tests](../tests/transfer.test.ts) check unobstructed sightlines before roll and through the later photograph.
- The Eagle controls are in the installed build. See [the inspection](audit/lm-controls.md). The next release needs both complete offline flight tests, worker retry checks and a refreshed portable copy.

## Local development

The project runs with Node and npm. Installed packages are already present here. For a fresh clone use `npm ci`. The offline copy runs without installing packages. The WebGPU game needs Chrome or another WebGPU browser on a secure origin such as localhost. `npm run dev` runs Vite. `npm run models` regenerates the bundled procedural Sculta assets when recipes change.

Run `npm run check` for types, `node --import tsx --test tests/journey.test.ts` for a focused test or `npm test` for the suite. `npm run build` creates the rehearsal, asset hashes and offline worker, then publishes to `dist/`. `npm run play` serves that folder at [4196](http://127.0.0.1:4196/). Use `PORT=4197 npm run play` from this project if another origin is needed with the same files. The already running 4197 server has its own copy at `.local/field-test/dist`. Refresh it after a successful build with

```sh
dest=.local/field-test/dist
mkdir -p "$dest"
rsync -art --exclude=index.html --exclude=sw.js dist/ "$dest/"
for file in sw.js index.html
do
  cp "dist/$file" "$dest/$file.work" && mv -f "$dest/$file.work" "$dest/$file"
done
```

Compare `data-bundle` on both served index pages with the plan. The game keeps snapshots and preferences per origin. Use disposable browser profiles for testing so a saved mission stays intact. The Playwright scripts use Chrome. For example, run `PORT=4197 node scripts/check-briefings.mjs` and repeat with `TOUCH=1`. `npm run portable` produces a self-contained copy. `node scripts/check-portable.mjs` verifies it.

Generated `dist/`, `.local/`, `artifacts/` and experimental `.source/` are ignored. Some screenshot references are available only on this workstation. Several staging labs use **symlinks to the real public assets and model recipes**. Changes to those shared files also affect the main game. The tracked source, tests, audit reports and bundled assets should suffice for a clean build.
