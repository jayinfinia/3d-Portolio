# Jihad El-Amin portfolio

A static site with interactive engineering projects.

| Path | What it is |
|---|---|
| `index.html`, `site/` | Homepage |
| `sonora-01/` | Project page for SONORA-01, a playable synthesizer |
| `projects/sonora-01/` | Its sound engine, 3D model, interface, tests and [notes](projects/sonora-01/docs/engineering.md) |
| `projects/mono-01/` | Next project, planned |

## Run it

Needs Node 22.18 or later.

```
npm install
npm run dev      # local site
npm test         # sound engine tests
npm run model    # rebuild the 3D model
npm run build    # output in dist/
```

## Host it

`dist/` is plain files with relative links, so any static host works. On Vercel, import the repository and keep the Vite defaults. No domain is written into the code.

Built with AI assistance (Claude). The synthesizer's sound engine is real; its hardware is a concept.
