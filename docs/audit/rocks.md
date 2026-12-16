# Lunar rock contact

## Terrain and mesh provenance

The play area contains 2,649 seeded fragments in three overlapping populations. The site frame uses metres with west along +x and north along +z. Eagle's landing position offsets the walking crew in that frame. Terrain and rocks stay fixed when the pilot changes the landing target.

[Sculta](../../models/surface.mjs) lofts the basalt, breccia and scoria shapes from five irregular sections. These synthetic shapes and positions do not identify individual Apollo 11 rocks. The [collision exporter](../../scripts/rock-shapes.mjs) reads the final WebGPU triangle streams. It removes repeated vertices at material and normal boundaries while preserving every facet, including Sculta's choice of diagonal on each side panel. The simulation and renderer use [one list](../../src/flight/rocks.ts) of placements, orientations and nonuniform scale factors, cached until the terrain data changes. A 1.6 m spatial index limits fine queries to nearby stones. World-space vertices are computed on first approach.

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

