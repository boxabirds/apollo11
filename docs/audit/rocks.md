# Lunar rock contact

## Terrain and mesh provenance

The play area contains some 180 rocks at mapped places and about 4,500 seeded fragments, with the blocks of West Crater beyond them. [Section 9 of the landing audit](landing.md#9-the-ground-near-eagle) gives the sources. The measurements further down were made on the earlier field of 2,649 seeded fragments. The site frame uses metres with west along +x and north along +z. Eagle's landing position offsets the walking crew in that frame. Terrain and rocks stay fixed when the pilot changes the landing target.

[Sculta](../../models/surface.mjs) lofts the basalt, breccia and scoria shapes from five irregular sections. These synthetic shapes do not reproduce individual Apollo 11 rocks. The [collision exporter](../../scripts/rock-shapes.mjs) reads the final WebGPU triangle streams. It removes repeated vertices at material and normal boundaries while preserving every facet, including Sculta's choice of diagonal on each side panel. The simulation and renderer use [one list](../../src/flight/rocks.ts) of placements, orientations and nonuniform scale factors, cached until the terrain data changes. A 1.6 m spatial index limits fine queries to nearby stones. World-space vertices are computed on first approach.

The pre-change assisted route took the pilot over a roughly 13 cm high fragment (index 35) during the loaded traverse and a 16 cm one (924) heading back from the instruments. These identifiers refer to the original seeded population before excluding the central patch.

After changing the procedural shapes, rebuild the meshes and run the exporter. The tests compare the full original draw field and every collision triangle to the baked positions.

```sh
node scripts/models.mjs basalt breccia scoria
node scripts/rock-shapes.mjs
node --import tsx --test tests/rocks.test.ts
```

## Loaded walking on a grade

A baseline replay at 30 Hz found the trailing knee nearly straight as the pilot crossed the crater shoulder 20.3 seconds into the instrument carry. Peak pelvis speed was 1.066 m/s, exceeding the [existing 1 m/s regression bound](../../tests/instrument-carry.test.ts). The [scripted step planner](../../src/flight/experimentSteps.ts) now projects the carrying boot 0.323 steps beyond the next footfall, compared with 0.294 on the shorter, unloaded transfers. This is a gait assumption. The mission clock, handoff points, path, number of steps and landing times stay fixed.

## Shared surface queries

[StaticSurface](../../src/flight/staticSurface.ts) indexes any positioned triangle mesh above a continuous height field. A query asks for candidates near a point, a swept region, or the highest solid or bed under a vertical ray. Contact code knows nothing about the identity of the mesh. A short sweep uses one padded spatial cell. Longer sweeps collect unique neighbours from only the intersected region.

The [support solver](../../src/flight/surfaceContact.ts) represents an oriented object with rounded prisms. It projects the neighbouring triangles along gravity into that object's support plane, then clips each against the base and every downward-facing side independently. This catches thin edges and steep facets even if no vertex lies inside the footprint. The greatest required translation clears all intersecting faces. [Analytic tests](../../tests/staticSurface.test.ts) exercise a tilted block, an upward tip, yawed and pitched soles, and a clipping point under a raised side while the bottom cap misses.

## Boot support

Each [overboot](../../src/flight/soleSupport.ts) uses three overlapping 16-sided support bands for the tread, upper with straps, and ankle ring. The soft bed keeps the existing five-height fit. On reaching a rigid facet, the boot tilts about the opposite side of its tread within a ±0.323 rad roll and ±0.461 rad pitch response, then solves for support again. The ankle response and the extra swing clearance are estimates. A 0.15 mm numerical separation accommodates WebGPU float32 coordinates at the 275 m play boundary.

The landing and take-off planes set the swing endpoints. A look ahead over the sweep lifts the boot before contact. The [knee reach adjustment](../../src/world/body.ts) cannot lower a moving foot past the same support limit. The instrument cases follow the grade between the support planes so the extra lift of a single boot does not pull the cases up. Reusing the last fixed contact is safe only with the same placement, orientation, landing offset and terrain revision.

[Regression tests](../../tests/rock-contact.test.ts) check every boot vertex plus triangle centres and edge midpoints against the bands. They also test both edge-to-triangle directions on the actual shipped boot and fragments in 510 translated and rotated poses and during the loaded crossing. The [shared triangle test](../../tests/sight-line.ts) uses the render meshes independently of the support solver.

## Tread impressions and ejecta

Walking, equipment work, take-off and landing all pass new foot placements through the same support test. When a rigid facet takes the load, the foot makes no new regolith impression or dust fan. At mixed contacts this is conservative. The model cannot yet resolve individual lugs on a partially buried fragment. Old prints from previous saves are retained. Dust uses the [same swing and contact pose](../../src/flight/bootContact.ts) as the visible boot, before final knee reach adjustment. Its trajectories stop on the highest intercepted facet or the underlying terrain at the existing 120 Hz sampling interval.

## Continuous horizontal collisions

The [disc sweep](../../src/flight/surfaceSweep.ts) takes a surface, a displacement, a radius and a function selecting barriers over the object's vertical interval. It caches a convex outline for each local obstacle and computes the earliest entering time along each straight edge and rounded corner. At contact it removes only inward normal travel and sweeps the remaining displacement again. Four impacts are allowed in a tick, after which any unresolved remainder is dropped. A reach query can stop at first contact. Starting in contact permits motion away from the surface.

The horizontal hull is conservative in a concave recess. Vertical foot contact instead retains individual facets. [Tests](../../tests/surfaceSweep.test.ts) include tunnelling through a 0.2 mm wall, a glancing corner, repeated pushes into a two-wall pocket, a saved overlap and 664 oblique approaches verified against an independent distance function.

## Moving, steering and jumping

The [walking constraints](../../src/flight/surfaceWalk.ts) use a 0.465 m turning envelope around a walking suit. The free boot's desired touchdown and intervening swing have a separate 0.283 m bound, measured from the corresponding neutral ankle. These vertical cylinders are clearance allowances. A step is accepted when the highest point of the local object rises at most 183 mm above its base. Both the user and a walking crewmate may stop, back away or slide along a face. Approaching from a distance, the guide also uses the local barriers as waypoints with extra margin. A 4.84 m look-ahead keeps a cluster in the same decision while a suited walker turns. These distances are modelling choices.

A grounded suit takes up the mean support rise through its legs. A jumping suit has to clear an obstacle in the fixed lunar frame. Translate the height coordinate from the initial support pair to the landing pair while advancing the same free-flight trajectory under lunar gravity. A landing already on top permits a step down. [Tests](../../tests/surfaceWalk.test.ts) check a running collision, a stationary push and a retreat, both assisted routes, a previously oscillating cluster, a successful jump onto a 32 cm crest and a blocked jump into a 55 cm face. At 30, 60 and 120 Hz the absolute flight follows the gravity equation and a mid-air JSON save restores the same landing and impressions. Walking saves without the optional support rise start at the existing grade.

## Reproducing the checks

```sh
node --import tsx --test tests/{rocks,staticSurface,surfaceSweep,surfaceWalk,rock-contact}.test.ts
HZ=30 node --import tsx scripts/audit-rocks.mjs --wide
node --import tsx scripts/check-rocks.mjs http://127.0.0.1:4197/
```

The last command uses a running game server. It moves the starting point and sets the camera, then advances the game with ordinary directional and jump inputs. It saves PNGs in `artifacts/checks/rocks`, including the step, takeoff, landing on the crest, the stop before the high face and close-up treads. HUD controls remain visible for the portrait frames.

### Independent route and mesh probes

The [route audit](../../scripts/audit-rocks.mjs) runs both crew from the ladder to the completed walk, checks each new impression and runs triangle tests on both boots when either is close to a collider. The 30 Hz assisted route completed after 34,387 ticks with 1,436 regolith impressions. No crossings occurred in 4,806 commander and 2,823 pilot boot–mesh pairs. The largest residual between the ankle target and the end of the solved shin was less than a micrometre. In the separate wide test the commander started directly behind each of 340 tall obstacles within 269 m, with seven starting points rejected for already overlapping a neighbour. All 333 clear starts reached the first task.

The following measurements count broad-phase candidates in the assisted replay, excluding independent verification. The sharp distinction between dust and movement comes from the number of parcels receiving 120 Hz ballistic substeps.

| Query | Count | Mean candidates | Median | 95th percentile | Maximum |
| --- | ---: | ---: | ---: | ---: | ---: |
| Particle height ray | 19,789,770 | 2.64 | 3 | 6 | 7 |
| Local body and boot | 273,730 | 2.67 | 3 | 6 | 7 |
| Longer sweep or navigation | 37,941 | 15.36 | 22 | 28 | 39 |

### Rendered timing

In the [browser check](../../scripts/check-rocks.mjs), Chrome on Apple Metal 3 rendered a 180-frame walking segment after a 60-frame warm-up. The test counted animation callbacks, with one 1/60 s simulation tick per frame. In both viewports the simulation tick took 0.2 ms at the median and 0.3 ms at p95.

| Viewport | Final internal target | Average callback rate | Median interval | 95th percentile |
| --- | --- | ---: | ---: | ---: |
| 1512 × 920 desktop | 1482 × 902 | 60.19/s | 16.6 ms | 17.9 ms |
| 390 × 844 portrait touch emulation | 390 × 844 | 60.14/s | 16.5 ms | 18.5 ms |

This is a short local run with adaptive resolution. The portrait measurement uses the same desktop GPU. A physical phone, sustained thermal load and other parts of the flight can yield different results.

