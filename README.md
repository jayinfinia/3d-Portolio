# Jihad El-Amin portfolio

A static site with interactive engineering projects.

| Path | What it is |
|---|---|
| `index.html`, `site/` | Homepage |
| `sonora-01/` | Project page for SONORA-01, a playable synthesizer |
| `projects/sonora-01/` | Its sound engine, 3D model, interface, tests and [notes](projects/sonora-01/docs/engineering.md) |
| `mono-01/` | Project page for MONO-01, a concept electric unicycle with a live balance simulation |
| `projects/mono-01/` | Its Blender model scripts, simulation, 3D view, tests and [notes](projects/mono-01/docs/engineering.md) |

## Run it

Needs Node 22.18 or later.

```
npm install
npm run dev      # local site
npm test         # sound engine and balance simulation tests
npm run model    # rebuild the synthesizer's 3D model
python3 projects/sonora-01/tools/bake-ao.py    # then its baked shading (needs pip install trimesh embreex numpy)
npm run build    # output in dist/
```

## Host it

`dist/` is plain files with relative links, so any static host works. On Vercel, import the repository and keep the Vite defaults. No domain is written into the code.

Built with AI assistance (Claude). The synthesizer's sound engine is real; its hardware is a concept. The unicycle is a concept, and its simulation has not been checked against a real machine.
