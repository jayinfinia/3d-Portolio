# MONO-01

A concept electric unicycle you can take apart, with a balance simulation that drives the 3D model. It is not a real product and the simulation is not validated for riding.

| Path | What it is |
|---|---|
| `model/parts.json` | Every dimension, part, spec and motion |
| `model/*.py` | Builds and checks the Blender model, and renders stills |
| `src/sim/` | Physics, motor, battery and firmware. No browser code |
| `src/three/` | The live 3D view |
| `src/ui/` | The page |
| `test/` | Simulation tests and a browser test |
| `docs/` | [Design](docs/design.md) and [engineering notes](docs/engineering.md) |

Directed by Jihad El-Amin and built with AI assistance (Claude).
