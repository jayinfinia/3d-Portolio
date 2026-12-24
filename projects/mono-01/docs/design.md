# MONO-01 design

A concept electric unicycle with suspension. Nothing here has been manufactured, physically tested or certified. Dimensions and ratings are design targets.

## What it has to do

- Carry an 80 kg rider on one pneumatic tire, with the wheel, motor and suspension carriage moving as one.
- Give 90 mm of suspension travel without the tire, fenders, tray or battery cases touching.
- Come apart in an order a person with hand tools could follow: panels, batteries, electronics, frame, wheel.
- Be explained by looking at it. The parts that matter should be visible before anything is removed.

## Three directions

| | A. Twin rails beside the wheel (chosen) | B. Swingarm with a horizontal shock | C. Inverted fork, exposed frame |
|---|---|---|---|
| How the wheel moves | Straight up and down on two 16 mm rails per side | On an arc around a pivot behind the wheel | Straight, inside telescoping tubes |
| Keeps the axle centered under the rider | Yes | No. The arc shifts the axle fore and aft as it travels | Yes |
| Room for batteries | Two packs in front of and behind the rails | Less. The arm sweeps through that space | Little. The packs move up, which raises the mass |
| Hard part to make well | Four rails must stay parallel | One stiff arm and a wide pivot | Precision tubes, seals and sliders |
| What you see from outside | The spring and axle, in a slot between the panels | A linkage, partly hidden by the wheel | Everything, but it no longer reads as one object |

A won for one mechanical reason: a balance controller assumes the axle is under the rider, and a swingarm moves it. The slot between the panels is also what gives the machine its face. It exists because the rails and axle need it.

This comparison was made on paper. Only A was modelled.

## Layout

The machine is about 695 mm tall from the ground to the top of the handle, and 480 mm across the open pedals.

- **Wheel.** An 80/100-12 tire, 465 mm across. The motor's rotor is bolted inside the rim, so the wheel is the motor.
- **Suspension.** Each side has two rails, one coil spring and one damper. Under a rider it settles 27 mm and keeps 63 mm for bumps.
- **Batteries.** Each side holds a 32S3P pack shaped as a U around the suspension slot. The mass sits low and close to the wheel.
- **Electronics.** The controller sits on the deck tray with its heatsink up through the deck, in moving air. The motion sensor is fixed to the frame, away from the switching currents.
- **Pedals.** They hinge on an 8 mm steel pin and fold 88°.

## Look

Deep blue paint, bare and anodized aluminum, black rubber, and copper only where there is copper or spring steel. Edges carry shader-generated wear where hands and boots would rub. The studio is nearly black, with narrow strip lights, damp asphalt and one visible beam from the headlight. Water beads, fine scratches, dust and printed labels give the surfaces scale, and gaps between parts fall into real shadow.

The style takes cues from a video by chase_ai_: a dark blue studio, a sleeping machine you wake, a grid of parts and a line-drawing mode. The machine itself is an original design.

## Reference views

Rendered in Blender (Cycles) from the same model the page uses.

| | |
|---|---|
| ![Three-quarter view](reference/hero.webp) | ![Exploded](reference/exploded.webp) |
| ![Front](reference/front.webp) | ![Side](reference/side.webp) |
| ![Top](reference/top.webp) | ![Motor](reference/motor.webp) |

## How each part was checked

`model/build.py --check` tests every pair of parts for overlap, except pairs listed as touching in `parts.json`. It runs in five states: at rest, wheel fully up, wheel fully down, pedals half folded and pedals folded. The last run found 0 collisions in all five.

It does not check strength, tolerances, or whether a tool can reach every screw.
