---
category: Placement
---
A box, hollow shell, radial field, or arbitrary 3D shape inside a `<Structure>`, filled with a colour gradient between waypoint blocks. In-between blocks are matched in CIELAB using CIEDE2000 (default) or CIE76, weighted by texture uniformity so calm flat blocks beat noisy textures.

- `blocks`: waypoints in order from low end to high end, e.g. `["Ztones:tile.korpBlock@8", "Ztones:tile.iszmBlock@1", "chisel:laboratoryblock@2"]`.
- `from` / `to`: bounding box, corners inclusive. `hollow` builds only the shell, and takes `noFloor` / `noCeiling`.
- `axis`: `"y"` (default, bottom to top), `"x"`, `"z"`, or `"radial"` (fades outward from `center`, defaulting to the box midpoint; use `radialAxes="xz"` for cylindrical/plaza fades).
- `shape`: optional `(x, y, z, nx, ny, nz) => boolean` mask (`nx, ny, nz` normalized in `-1..1` across `[from..to]`). Bands automatically span the occupied shape extent; `hollow` keeps the outer boundary of the shape.
- `steps`: number of blocks in the strip. Defaults to spanning the occupied range along `axis`.
- `mode`: `"bands"` (default), `"dither"`, `"noise"` (coherent interlocking edges), or `"map"` (patches from noise alone).
- Noise settings: `randomness` (`0..1`, default `0.5`), `scale` (default `4`), `octaves` (`1..5`, default `2`), `seed` (default `1`).
- Filtering & scoring:
  - `pool`: `"opaque"` (default), `"glass"`, or `"cubes"`. `busy` allows higher-contrast textures; `unique` (default `true`) avoids repeats.
  - `metric`: `"ciede2000"` (default) or `"cie76"`.
  - `uniformity`: weight on texture contrast (`0.30` default; `0` for pure average colour).
  - `spacing`: `"even"` (default) or `"distance"` (allocates more steps across larger colour jumps).
  - `exclude` / `avoid` / `mods` / `excludeMods`: hard-exclude or softly steer away from specific blocks or mod IDs.

Additional helpers & widgets exported by `gtnh-blueprint`:
- `gradientSampler(waypoints, steps, opts)`: precomputes a strip and returns `{ sample(x, y, z, t), strip, problems }` for procedural layouts.
- `nearestBlocks(hexOrRef, opts)` & `<ColorMatcher />`: rank GTNH blocks closest to a `#rrggbb` colour or block ref.
- `suggestPalette(opts)` & `<PaletteBuilder />`: seeded Base / Wall / Accent / Extra palette generator with slot locking.

```tsx
<Gradient
  blocks={["Ztones:tile.korpBlock@8", "Ztones:tile.iszmBlock@1", "chisel:laboratoryblock@2"]}
  from={[0, 1, 0]} to={[12, 16, 12]}
  axis="radial" radialAxes="xz"
  shape={(_x, _y, _z, nx, ny, nz) => nx * nx + nz * nz <= (1 - (ny + 1) * 0.25) ** 2}
  hollow noFloor mode="noise" randomness={0.5} spacing="distance"
/>
```
