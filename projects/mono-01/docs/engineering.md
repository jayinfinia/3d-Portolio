# MONO-01 engineering notes

This is a conceptual simulation. It has not been checked against a real machine and must not be used to control one.

One file, [`model/parts.json`](../model/parts.json), holds the dimensions. The Blender script, the simulation and the page all read it.

## Balance

Three bodies move in one plane: the wheel, the machine, and the rider standing on it.

| Symbol | Meaning | Value |
|---|---|---|
| R | Tire radius | 0.232 m |
| m_w, I_w | Wheel mass and inertia | 17 kg, 0.30 kg·m² |
| m_b, l_b, I_b | Machine body mass, height above axle, inertia | 26 kg, 0.12 m, 1.2 kg·m² |
| m_r, l_r, I_r | Rider | 80 kg, 0.93 m, 11.5 kg·m² |

The masses and inertias are estimates, not taken from the model.

With θ the machine's tilt and x the distance travelled, Lagrange's equations for a rider who holds still give, near upright:

```
M ẍ + C θ̈ = τ/R − drag          M = m_w + m_b + m_r + I_w/R² = 128.6 kg
C ẍ + J θ̈ = m g l θ − τ         C = m_b l_b + m_r l_r      = 77.5 kg·m
                                 J = 82.3 kg·m²,  m g l = 760 N·m/rad
```

The motor pushes the wheel forward and pushes back on the machine by the same amount, which is why τ appears twice. The code in `src/sim/plant.ts` keeps the full nonlinear form with slope, rider motion and centripetal terms. It integrates with fourth-order Runge–Kutta at 1 kHz.

### Gains

Eliminating ẍ leaves one equation for tilt:

```
(J − C²/M) θ̈ = m g l θ − (1 + C/(M R)) τ
      35.5 θ̈ = 760 θ − 3.59 τ
```

With `τ = kp θ + kd θ̇`, the machine only stands up if kp is above 760 / 3.59 = 212 N·m/rad. The design uses kp = 1000 and kd = 155, which gives a natural frequency of 8.9 rad/s and a damping ratio of 0.88. That is quick enough to catch a shove without ringing.

There is no integral term. It would fight a rider who leans on purpose, which is how a unicycle speeds up. This makes it a PD controller, not a full PID.

Above 45 km/h the target tilt moves nose-up, which pushes the rider back. With no rider, a slower position loop keeps the machine in place.

### Knowing which way is up

The controller never sees the true tilt. It reads a simulated gyro (fixed error and noise) and accelerometer (noise).

- The gyro is smooth but its error adds up.
- The accelerometer knows where down is, but reads acceleration as tilt.

A complementary filter with a 1.6 s time constant blends them and learns the gyro's fixed error. Wheel speed gives the machine's own acceleration, which is subtracted from the accelerometer first. In a run that speeds up and brakes, the typical error was 0.10° blended and 5.8° from the raw accelerometer.

## Motor

A 36-slot, 40-pole outrunner with coils on single teeth.

- **Winding factor.** The star of slots gives 0.945. `src/sim/design.ts` computes it and a test checks it.
- **Torque.** Kt = 1.5 × 20 pole pairs × 0.031 Wb = 0.93 N·m per peak amp. The 190 A limit gives 177 N·m.
- **Is that plausible for the size?** At 177 N·m the average shear stress in a 236 × 40 mm air gap is about 50 kPa. That is a short burst figure. A motor this size could not hold it for long without overheating, and heat is not modelled.
- **Speed limit.** The usable phase voltage is 0.95 × V_bus / √3. At 115 V the motor's own voltage reaches that at about 85 km/h, and torque is gone. The page plots this for three charge levels.

The flux and resistance are chosen values. No magnetic field analysis was done.

## Battery

32 cells in series and 6 in parallel, split into two packs: 192 × 4.9 Ah × 3.6 V = 3,387 Wh. The model has an open-circuit voltage curve and 0.171 Ω of resistance, so voltage drops under load and rises when braking. Both packs are in parallel. The 130 A limit is 21.7 A per cell.

At a steady 25 km/h the model uses about 8 Wh/km. Expect a real machine to use clearly more: inverter switching, iron losses, bearing drag and a rider who keeps correcting are all left out.

## Suspension

A quarter-car model: body on springs, wheel on a tire that can leave the ground.

- **Spring.** k = G d⁴ / (8 D³ n) = 79,000 × 6⁴ / (8 × 42³ × 9) = 19.2 N/mm each, 38.4 N/mm for two.
- **Sag.** 106 kg × 9.81 / 38.4 = 27 mm.
- **Ride frequency.** 3.0 Hz with a damping ratio of 0.35. That is firm for a vehicle, chosen so the pedals do not wallow while the rider balances.
- **Spring stress.** At the full 90 mm of compression each spring carries 1,730 N. With the Wahl correction the wire sees about 1,040 MPa in shear. That needs high-strength spring wire and a fatigue check, which was not done.

## What is left out

- Steering and falling sideways. All motion is in one plane.
- Tire slip, tire heat and tire deformation in the picture.
- Motor and controller heat.
- Sensor failure, a lost phase, a battery cutting out. Real firmware has to survive all of these.
- Structural strength. No stress analysis was done on any part except the spring figure above.

## Model and page

`model/build.py` creates 52 parts in Blender from Python, about 513,000 triangles. `tools/pack-model.ts` compresses them to 2.7 MB. Paint, wear, water beads, lighting and the headlight beam are made in code (`projects/shared/studio`), so there are no image textures. `tools/bake-ao.py` measures how open each point of the assembled machine is to its surroundings and saves it as a 100 KB grid, `mono-01.ao`, which darkens the gaps. Run it again after any change to the model.

The page draws only when something changes. If a device falls behind, it lowers the resolution, then drops corner shading and focus blur, then floor reflections, then shadows, then lowers the resolution once more. With reduced motion set, nothing turns or bobs by itself. Without WebGL, the page keeps a still picture, the text and the results.

## Run it

```
python -m pip install bpy shapely                     # Blender as a Python module
python projects/mono-01/model/build.py --check       # model, plus the collision check
npm run model:mono                                    # compress for the web
python projects/mono-01/model/render.py hero --size 1920x1200 --samples 192 --out hero.png
npm test                                              # simulation tests
npm run measure:mono                                  # rewrite the numbers on the page
node projects/mono-01/test/browser.mjs                # needs `npm run build && npm run preview`
```

## Not measured yet

Frame rate on real phones and laptops. The build machine has no graphics card, so its frame rate says nothing useful. The page has a "Test this device" button.
