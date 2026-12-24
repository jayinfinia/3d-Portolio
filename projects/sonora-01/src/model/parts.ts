import { KEYS, KNOBS, STEP_BUTTONS, WAVE_BUTTONS } from './spec.ts';
/**
 * The parts list. `explode` is the move in mm from assembled to exploded; `stage` is when it moves (0..1 of the teardown).
 * `what` describes the function. `spec` is illustrative: no hardware was built.
 */
export interface PartInfo { name: string; group: GroupId; explode: [number, number, number]; stage: [number, number]; what?: string; spec?: string }
export type GroupId = 'enclosure' | 'controls' | 'display' | 'keybed' | 'electronics';
export const GROUPS: Record<GroupId, string> = { enclosure: 'Enclosure', controls: 'Control deck', display: 'Display', keybed: 'Keybed', electronics: 'Electronics' };

const T = { shell: [0, .24], caps: [.16, .4], deck: [.32, .6], keys: [.44, .74], ctl: [.5, .78], board: [.64, .92], chips: [.76, 1] } as Record<string, [number, number]>;
const P = (name: string, group: GroupId, explode: [number, number, number], stage: [number, number], what?: string, spec?: string): PartInfo => ({ name, group, explode, stage, what, spec });

export const PARTS: Record<string, PartInfo> = {
  base_plate: P('Base plate', 'enclosure', [0, -62, 0], T.board, 'Carries every board and the keybed. Slots under the speaker let sound out, and the metal doubles as an electrical ground plane.', '2.5 mm folded aluminium, vented'),
  feet: P('Feet', 'enclosure', [0, -84, 0], T.board, 'Stop the instrument sliding and keep vibration from the desk out of the keybed.', 'Silicone, 14 mm'),
  cheek_left: P('Left side cheek', 'enclosure', [-74, 0, 0], T.shell, 'Closes the side of the case and sets the slope of the control deck.', 'Milled aluminium frame with an anodized inset, 10 mm'),
  cheek_right: P('Right side cheek', 'enclosure', [74, 0, 0], T.shell, 'Closes the side of the case and sets the slope of the control deck.', 'Milled aluminium frame with an anodized inset, 10 mm'),
  bolts_left: P('Left bolts', 'enclosure', [-104, 0, 0], T.shell), bolts_right: P('Right bolts', 'enclosure', [104, 0, 0], T.shell),
  front_panel: P('Front panel', 'enclosure', [0, -14, 86], T.shell, 'Comes off first to give access to the key contacts.', 'Blue anodized aluminium'),
  rear_panel: P('Rear panel', 'enclosure', [0, 0, -88], T.shell, 'Holds the sockets in line and takes the strain when a cable is pulled, so the solder joints do not.', '2.4 mm black anodized aluminium'),
  rear_screws: P('Rear screws', 'enclosure', [0, 0, -112], T.shell),
  trim_bar: P('Trim bar', 'enclosure', [0, 84, 40], T.caps, 'Covers the joint between deck and keys, and stops the keys from lifting out.', 'Brushed aluminium'),
  deck_panel: P('Control deck', 'enclosure', [0, 104, -14], T.deck, 'The control surface. Each opening lines up with a control mounted on the board below, so no wires run to the panel. Rings of light pipes around the knobs show each setting.', '2.5 mm brushed aluminium, blue anodized'),
  deck_print: P('Panel print', 'enclosure', [0, 104, -14], T.deck),
  display_glass: P('Display window', 'display', [0, 170, -58], T.caps, 'Protects the display and hides its edge.', 'Tinted glass, 1 mm'),
  screen: P('Waveform display', 'display', [0, 138, -52], T.deck, 'Draws the real output of the audio engine: the waveform over time, or its frequency content.', '96 x 50 mm OLED style panel'),
  display_module: P('Display driver board', 'display', [0, 138, -52], T.deck, 'Receives pixels from the processor over a serial link and scans them onto the panel.', 'SPI, 256 x 128 pixels'),
  control_board: P('Control board', 'electronics', [0, 62, -10], T.ctl, 'Holds the potentiometers, switches and step lights. An analog multiplexer reads ten knobs through one converter input.', '4 layer PCB, 318 x 96 mm'),
  pots: P('Potentiometers', 'electronics', [0, 76, -12], T.ctl, 'Turn a knob angle into a voltage. The converter reads it about a thousand times per second, and firmware smooths the reading to avoid stepping noise.', '10 k linear, 270° travel'),
  switches: P('Tactile switches', 'electronics', [0, 76, -12], T.ctl, 'Detect the step and waveform buttons. Firmware ignores the first few milliseconds of contact bounce.', '21 switches in a scan matrix'),
  ribbon: P('Ribbon cable', 'electronics', [0, 32, -4], T.ctl, 'Links the two boards: power, ground, the display bus and the scan lines.', '24 way ribbon'),
  key_frame: P('Keybed frame', 'keybed', [0, -10, 66], T.keys, 'Holds the hinge line of all 25 keys straight, so every key has the same travel.', '1.5 mm steel'),
  key_contacts: P('Key contact board', 'keybed', [0, 6, 76], T.keys, 'Two contacts sit under each key. The time between them closing gives the playing speed, called velocity.', '25 keys, 50 contacts'),
  contact_domes: P('Contact strip', 'keybed', [0, 22, 82], T.keys, 'Rubber domes press the contacts closed and push the key back up.', 'Silicone, carbon pads'),
  main_board: P('Main board', 'electronics', [0, 0, -6], T.board, 'Carries the processor, memory, audio converter and power supply. Digital and analog sections sit at opposite ends to keep switching noise out of the audio.', '6 layer PCB, 230 x 84 mm'),
  soc: P('Audio processor', 'electronics', [0, 40, -6], T.chips, 'Runs the synthesis: oscillators, envelopes, filters and effects. In this portfolio your browser does this job, with the same algorithm.', 'Dual core, 480 MHz class'),
  memory: P('Memory', 'electronics', [0, 34, -6], T.chips, 'Stores presets and the delay and reverb lines. One second of stereo delay at 48 kHz needs 96,000 samples.', '8 MB RAM, 16 MB flash'),
  crystal: P('Audio clock', 'electronics', [0, 46, -6], T.chips, 'Sets the sample rate. Jitter here would become noise in the sound.', '12.288 MHz, which is 256 x 48 kHz'),
  codec: P('Audio converter', 'electronics', [0, 40, -6], T.chips, 'Turns 48,000 numbers per second into a voltage, for left and right.', '24 bit stereo DAC'),
  opamps: P('Output amplifiers', 'electronics', [0, 34, -6], T.chips, 'Filter what is left above the audible range and drive the cable or headphones.', 'Two dual low noise op amps'),
  power: P('Power converter', 'electronics', [0, 40, -6], T.chips, 'Steps 5 V from USB down to 3.3 V and 1.2 V. The copper coil stores energy between switching pulses.', '5 V in, about 2 W'),
  capacitors: P('Capacitors', 'electronics', [0, 28, -6], T.chips, 'The large cans smooth the supply. The amber film types sit in the audio path, where low distortion matters.', '100 µF bulk, 1 µF film'),
  passives: P('Decoupling parts', 'electronics', [0, 0, -6], T.board),
  jacks: P('Sockets', 'electronics', [0, 0, -30], T.board, 'Stereo line out, headphones, MIDI and USB-C power.', '3 x 6.35 mm, 1 x 3.5 mm, USB-C'),
  speaker: P('Speaker', 'electronics', [-26, 34, -10], T.board, 'A copper coil in a magnetic field pushes a cone. It fires down through the base for practice without headphones.', '64 mm, 4 ohm, 3 W'),
};
for (const k of KNOBS) PARTS[k.id] = P(`${k.label[0]}${k.label.slice(1).toLowerCase().replace('lfo', 'LFO')} knob`.replace('Lfo', 'LFO'), 'controls', [0, 168, -26], T.caps, 'A knurled cap on a potentiometer shaft. On this page it turns the matching number in the audio engine.', 'Knurled black body, turned aluminium top, 270° travel');
for (const w of WAVE_BUTTONS) PARTS[w.id] = P(['Sine', 'Triangle', 'Saw', 'Square'][w.wave] + ' button', 'controls', [0, 148, -22], T.caps, 'Chooses the shape of oscillator 1.', 'Lit switch cap');
PARTS.play = P('Play button', 'controls', [0, 126, 14], T.caps, 'Starts and stops the step sequencer.', 'Lit switch cap');
for (const s of STEP_BUTTONS) PARTS[s.id] = P(`Step ${s.i + 1}`, 'controls', [0, 126, 14], T.caps, 'One sixteenth note of the sequence. Press it to turn it on with the last note you played.', 'Lit switch cap');
for (const k of KEYS) PARTS[k.id] = P(k.black ? 'Black key' : 'White key', 'keybed', [0, k.black ? 74 : 48, 88], T.keys, 'A lever hinged at the back. Pressing it closes the contacts below and starts one voice.', '22 mm pitch, about 4 mm travel');
