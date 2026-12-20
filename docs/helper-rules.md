> **Update, 20 December 2026.** Anything that must last more than a few minutes goes in `.work/` at the project root (gitignored), never `/tmp`, which the owner empties without warning and which macOS cleans daily. Make a clean working tree with `bash scripts/work/tree.sh .work/ml-<name>` (a clean `git archive` of HEAD plus a `node_modules` link); land with `bash scripts/work/land.sh <tree> <message file>`; bring an older tree up to HEAD with `bash scripts/work/rebase.sh <tree> <the commit it was exported from>` (the commit it was really exported from: a wrong base overwrote `docs/plan.md` once); merge two trees with `scripts/work/merge-into.sh`. Do not use `rm -rf` with a shell variable in the target (a safety check blocks it): write the literal path. One full test run at a time (`nice node --import tsx --test --test-concurrency=3 tests/*.test.ts > .work/<unique>.log`); the Mac overloads when several run, and when it does, kill your own stragglers by their working directory. Where these rules say /tmp, read .work.

# Working rules for every helper

Repo: /Users/julian/expts/moonlander (TypeScript, native WebGPU, branch main). Audit: docs/reports/20261216-realism-audit.md. State of the work: docs/plan.md, "Current work". The player's camera rule: every change of view is a 3D move, never a cut, except uneventful orbits and the Earth-Moon crossing.

SHARED FOLDER. Several helpers and I edit this one checkout at the same time. So:
- Stay inside your own files as listed in your task. src/flight/mission.ts, src/ui/hud.ts, src/ui/task.ts and src/flight/state.ts are shared: make small, separate edits with the Edit tool, re-read the spot right before editing, never rewrite or reformat the file.
- Changes you did not make belong to someone else. Never revert, stash, checkout, reset or "clean up" them. Use no git command that changes the working tree or index. No branches, no worktrees, no commits, no pushes. I review and commit.
- The tree may briefly fail to type-check or fail a test because of someone else's half-finished edit. Check whether the failing file is yours. If not, wait a little and re-sync. Say so in your report.
- Helpers that edit files in the shared checkout (`/Users/julian/expts/moonlander` itself) do not run `npm run build`, touch `dist/`, or start or stop servers or browsers there. This is the lead's arrangement to keep helpers from fighting over one folder: the owner did not set it, and it does not stop anyone working in their own `.work/ml-<name>` tree from building, serving on their own port and running Chrome on this Mac (the owner plays on it, so frame rates measured here are the ones that count). One Chrome at a time, stop what you start by process ID.

REMOTE MACHINE: `ssh -n -o BatchMode=yes quintus` (M5 Max, 18 cores, Chrome, Node). Use your OWN directory there, ~/moonlander-<task>:
  rsync -a --delete --exclude .git --exclude artifacts --exclude .local --exclude dist --exclude node_modules /Users/julian/expts/moonlander/ quintus:moonlander-<task>/
  ssh -n quintus 'ln -sfn ~/moonlander-check/node_modules ~/moonlander-<task>/node_modules'
Run vite there (detached, `--port <yours> --strictPort --host 127.0.0.1`), wait until curl gets an answer, and stop it at the end. Only one vite per directory. Playwright: import from ~/moonlander-check/node_modules, launch({channel:'chrome',headless:true}); scripts/flight-start.mjs directStart(page,{autoPlay:true}) skips panels; URLs ?diagnostics&chapter=<arm|ready|park|separate|outward|loi|pdi|final|landed|return|tei|inward|service|splash> (&view=cockpit) and ?diagnostics&eva=<contingency|station|flag|bulk|science|crater|cores|basalt|boarding>; click .launch after window.r?.ready; window.flight, window.world, window.r are exposed. scp images to /tmp/ml-<task>/ on this Mac and LOOK at them with Read. scripts/check-cuts.mjs finds camera cuts.
Tests: `npm run check` locally is fine. Full suite in your own remote directory: `npm test`. 577 of 577 pass at commit "Land Eagle on its true heading".

QUALITY
- Write the failing test first for logic. Never weaken a test. If a test encoded the old wrong behaviour, update it and say so.
- Dense code style, no semicolons, named constants for meaningful numbers, short comments giving the reason or source. Smallest change that does the job properly.
- Historical claims need a source you have opened. If you cannot verify, say so. Never invent.
- Player text: plain, short, true of history AND true of the game.
- src/learn/making.ts lists known omissions and faults. If you put one right, correct that text.
- Verify by looking or measuring, and report exactly what you did not verify. Earlier helpers' mistakes that passed every test: a dropped brace in a conditional, a claim the game does not bear out, trusting a guess when a photograph settled it.

FINAL MESSAGE: per audit ID, fixed / partly / skipped / disagree with evidence and an honest rating on the audit's scale; tests added or changed; files changed; the exact suite result; what still differs; what you could not verify; paths of your best images.

## Load on quintus (added 17 December, 02:30)
Load average was 270 on 18 cores, so every full test run took over 40 minutes. Until further notice:
- While you work, run only the test files that concern your change.
- Run the full suite at most once, at the end, as `nice node --import tsx --test --test-concurrency=3 tests/*.test.ts`. If it takes over 30 minutes, stop it and say so: the lead runs the full suite on a clean tree anyway.
- One Chrome at a time, closed when done. No idle dev servers.

## Scrubbing and live physics (owner's policy, 17 December)
Scrubbing the timeline does NOT have to reproduce effects frame for frame. Smoke, flames, dust, debris, cloth and objects that are only seen may be simulated live and may come out differently after going back and forth. Do not bake or freeze an effect to make it a function of mission time. What must stay exact: the mission itself (trajectories, timeline, saves, the player's results). After a seek an effect must not start empty or jump: warm-start it from a stored seed state and let it run on.

## Arm movement allowed again (owner, 17 December, after the physics trial)
The trial of recorded movement did not win (docs/audit/physics-trial.md). Careful hand-posed arm and hand movement is allowed again for faults that need it. Standards: hands meet what they hold (contact within the existing tolerances), joints stay inside the suit's limits (armature.ts), timing and positions from the Lunar Surface Journal and photographs, checked as image sequences at 10 frames per second, and no correction for a single moment where the cause can be fixed. Loose objects that the player can bump or kick move with live Rapier physics (separate work).
