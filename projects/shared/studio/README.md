# Shared studio

The dark studio look used by the project pages. No image files: every texture is made in code.

| File | What it gives |
|---|---|
| `env.ts` | `studioEnv(renderer)`: strip lights in a black room, as an environment map |
| `surface.ts` | `surfaceUniforms()` once per machine, then `surface(name, finish, uniforms)` per material: wear, scratches, brushing, flake, dust, water beads. `loadOpenness()` reads a baked shading grid |
| `floor.ts` | `Floor`: damp asphalt with a broken reflection |
| `air.ts` | `backdrop()`, `Beam`, `Dust`, `glow()` |
| `post.ts` | `Post`: draw into `post.target`, then `post.finish(camera)`. Corner shading, focus blur, glare, vignette, grain and tone mapping |

`projects/mono-01/src/three/stage.ts` shows them together. Things that matter when reusing it:

- Create the renderer with `antialias: false`. `Post` antialiases its own target. Set `renderer.toneMapping = AgXToneMapping`; `post.exposure` sets the brightness.
- Positions are in metres. Detail sizes assume that.
- When one material is shared by several parts, set `material.userData.sh.home` and `.dim` in each mesh's `onBeforeRender` and set `uniformsNeedUpdate`.
- `uniforms.occ` is 1 when assembled and 0 when apart. Without a baked grid leave it at 0.
- Set `uniforms.wet` to 0 for a dry object.
- The baked grid comes from `projects/mono-01/tools/bake-ao.py`.
- On small devices skip the corner shading, focus blur and floor reflection: `new Post(r, { ao: false })`, `aperture = 0`, and leave the mirror off.
