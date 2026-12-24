# SONORA-01 design record

## Three directions

| | A. Sloped console (chosen) | B. Flat slab | C. Upright display |
|---|---|---|---|
| Idea | Keys in front, controls on a deck raked 8 degrees, aluminium cheeks that set the slope | One flat aluminium plate, controls in a column left of the keys | Low keyboard with a hinged display standing behind it |
| Look | Reads at once as an instrument | Clean, but close to several products on sale | Striking, but top heavy |
| Engineering | Deck height leaves room for two stacked boards. Cheeks give an honest first step for the teardown | Little depth for boards and sockets | Needs a hinge and a moving cable |
| Playing on screen | Keys and knobs both face the camera | Knobs hide behind the hand and the keys get narrower | The display hides detail when seen from above |
| Modeling effort | Medium | Low | High |

A won because the slope makes the keys and the knobs visible and clickable from one camera angle, and because it comes apart in a believable order.

![Assembled](reference/assembled.webp)
![Exploded](reference/exploded.webp)

Front, side and top views: [front](reference/front.webp), [side](reference/side.webp), [top](reference/top.webp). All five are rendered from the finished model, so their geometry cannot disagree.

## Main dimensions

Millimetres. X is right, Y is up, Z is toward the player. `src/model/spec.ts` is the source; this table is a summary.

| Item | Size |
|---|---|
| Overall | 355 wide, 217 deep, 58 high without knobs or feet |
| White keys | 15 at 22 pitch, 103 long, about 4 travel |
| Black keys | 10, 11.6 wide |
| Control deck | 334 x 113, raked 8.1 degrees, 2.5 thick |
| Display | 96 x 50 |
| Knobs | 19 diameter, cutoff 24 |
| Control board | 318 x 96 |
| Main board | 230 x 84 |

## How the model is made

`npm run model` runs `tools/build-model.ts`, which builds every part from the dimensions and writes `public/models/sonora-01.glb`. No modeling program is involved.

- Each part is a named node. The node's origin is its animation pivot: the hinge line for keys, the shaft for knobs.
- Each node's glTF extras hold `id`, `name`, `group`, `explode` (the move in metres) and `stage` (when it moves, from 0 to 1).
- `src/model/parts.ts` is the parts list, with each part's function and illustrative spec. The build fails if a part is in the list but not in the model.
- The file carries only material names. `src/three/look.ts` says what each one is, and `projects/shared/studio` turns that into worn metal, plastic and light, shared with MONO-01. Panel print and circuit traces are drawn in the browser at start-up, so the download has no image textures.
- `tools/bake-ao.py` works out how much of the room each point around the closed case can see, and writes `public/models/sonora-01.ao` (27 KB). The page uses it to darken gaps. Run it after `npm run model`.

3D Builds was considered. It makes separate named parts, but its listed exports are STEP, STL and 3MF. This project needs glTF with pivots and custom data, so building directly avoided a conversion step.

## Parts list

Specs are illustrative. No hardware was built.

| Part | Count | Group | Illustrative spec |
|---|---|---|---|
| Base plate | 1 | Enclosure | 2.5 mm folded aluminium, vented |
| Feet | 1 | Enclosure | Silicone, 14 mm |
| Left side cheek | 1 | Enclosure | Milled aluminium frame with an anodized inset, 10 mm |
| Right side cheek | 1 | Enclosure | Milled aluminium frame with an anodized inset, 10 mm |
| Left bolts | 1 | Enclosure |  |
| Right bolts | 1 | Enclosure |  |
| Front panel | 1 | Enclosure | Blue anodized aluminium |
| Rear panel | 1 | Enclosure | 2.4 mm black anodized aluminium |
| Rear screws | 1 | Enclosure |  |
| Trim bar | 1 | Enclosure | Brushed aluminium |
| Control deck | 1 | Enclosure | 2.5 mm brushed aluminium, blue anodized |
| Panel print | 1 | Enclosure |  |
| Display window | 1 | Display | Tinted glass, 1 mm |
| Waveform display | 1 | Display | 96 x 50 mm OLED style panel |
| Display driver board | 1 | Display | SPI, 256 x 128 pixels |
| Control board | 1 | Electronics | 4 layer PCB, 318 x 96 mm |
| Potentiometers | 1 | Electronics | 10 k linear, 270° travel |
| Tactile switches | 1 | Electronics | 21 switches in a scan matrix |
| Ribbon cable | 1 | Electronics | 24 way ribbon |
| Keybed frame | 1 | Keybed | 1.5 mm steel |
| Key contact board | 1 | Keybed | 25 keys, 50 contacts |
| Contact strip | 1 | Keybed | Silicone, carbon pads |
| Main board | 1 | Electronics | 6 layer PCB, 230 x 84 mm |
| Audio processor | 1 | Electronics | Dual core, 480 MHz class |
| Memory | 1 | Electronics | 8 MB RAM, 16 MB flash |
| Audio clock | 1 | Electronics | 12.288 MHz, which is 256 x 48 kHz |
| Audio converter | 1 | Electronics | 24 bit stereo DAC |
| Output amplifiers | 1 | Electronics | Two dual low noise op amps |
| Power converter | 1 | Electronics | 5 V in, about 2 W |
| Capacitors | 1 | Electronics | 100 µF bulk, 1 µF film |
| Decoupling parts | 1 | Electronics |  |
| Sockets | 1 | Electronics | 3 x 6.35 mm, 1 x 3.5 mm, USB-C |
| Speaker | 1 | Electronics | 64 mm, 4 ohm, 3 W |
| Cutoff knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Resonance knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| LFO knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Detune knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Volume knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Attack knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Decay knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Sustain knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Release knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Reverb knob | 1 | Control deck | Knurled black body, turned aluminium top, 270° travel |
| Sine button | 1 | Control deck | Lit switch cap |
| Triangle button | 1 | Control deck | Lit switch cap |
| Saw button | 1 | Control deck | Lit switch cap |
| Square button | 1 | Control deck | Lit switch cap |
| Play button | 1 | Control deck | Lit switch cap |
| Step buttons | 16 | Control deck | Lit switch cap |
| White key | 15 | Keybed | 22 mm pitch, about 4 mm travel |
| Black key | 10 | Keybed | 22 mm pitch, about 4 mm travel |
