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

