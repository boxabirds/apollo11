# Trial: real physics and recorded movement for a moonwalk job (17 December)

The owner approved a trial of three layers on the contingency sample: a rigid-body world (Rapier, run offline), human movement recorded from film instead of typed-in poses, and a stored take replayed by mission time. The aim was to end the cycle of "that's not how humans or objects behave" fixes.

## Sources
- Body: poses estimated from NASA film 255-FR-7459 of Armstrong rehearsing this job aboard the KC-135 (May 1969); the throw from CMU motion capture (subject 79, trial 92; the CMU FAQ permits copying, modifying and redistributing the data). The Apollo 11 16 mm film of the sample was the reference.
- Objects: `@dimforge/rapier3d-deterministic-compat` 0.21.0 (Apache-2.0), run offline; take 437 KB.

## Result: it did not clearly win
- Seen from the window camera, old and new look almost the same, and both keep the scoop close to the legs where the films show it reached far out at about 45°.
- New faults: the hips jump 24 cm in 0.1 s at 9.1 s, the head snaps at 18.5 s, the free hand jitters (up to 5.5 m/s), the shaft passes 108 mm into the right thigh at 4.88 s, the hand-off misses by 120 mm, the ring leaves before the arm swings, and the planted depth was 44 mm against 171 mm.
- Gained: he bends over the pocket and the bag as in the training film, and the free hand works.
- Typed values fell from 582 decimals and 51 timed curves to about 349, but about 70 are still event times or one-moment corrections, now in the bake script. The stored take could not be rebuilt from its own scripts.
- Live Rapier: 3.11 MB WebAssembly (0.86 MB brotli), 0.7 to 2.5 ms CPU per frame in a simplified scene on an M2 laptop; playback 0.04 ms.

## Decision (owner, 17 December)
1. The trial code was removed from the game. A copy is kept outside the repository.
2. Live Rapier only for loose objects the player can bump or kick (the thrown ring, the jettison bag, dropped tools), started from their scripted state.
3. Careful hand-posed arm movement is allowed again for the faults that need it.

The weakness was the source of the movement: poses read from old film are noisy, and cleaning them needed corrections again.
