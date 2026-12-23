# SONORA-01 engineering notes

An AI-assisted project directed by Jihad El-Amin and built with Claude. The sound engine is real and tested. The hardware is a concept: it has not been manufactured, and its circuit has not been designed in full or tested.

## Signal path

```
keys, MIDI, step pattern
  -> voice allocator (12 voices)
  -> each voice: oscillator 1 + oscillator 2 -> 24 dB/octave low-pass -> envelope
  -> stereo mix -> ping-pong delay -> reverb -> volume -> DC blocker -> soft limiter -> output
```

All of it is in `src/dsp/core.ts`, which uses no browser features. The same file runs in the AudioWorklet, in the page (graphs and device test) and in Node (tests). The browser's built-in oscillators, filters and effects are not used.

## Decisions

**Oscillators.** A phase accumulator per oscillator. Saw and square use polyBLEP, a two-sample polynomial correction at each jump. Triangle uses its integral, polyBLAMP, at each corner. A wavetable per octave would alias less but costs memory and hides the idea.

**Envelope.** Exponential segments. Attack aims at 1.3 and stops at 1, which gives the curve of an analog envelope and an exact attack time. A retrigger continues from the current level, so it cannot click.

**Filter.** Two trapezoidal state-variable filters in series. The first has Q fixed at 0.54 and the second takes the resonance control. This form stays stable while cutoff moves, which a direct-form biquad does not guarantee. Coefficients update every 16 samples, because `tan` and `pow` are the most expensive steps.

**Voices.** Same note first, then a free voice, then the oldest released, then the oldest held. A stolen voice keeps its phase, filter state and level.

**Effects.** The delay time glides, so moving it bends pitch like tape. The reverb is an eight-line feedback delay network with a Hadamard matrix. The line lengths are chosen to share few common factors, which avoids a metallic ring.

**Limiter.** Linear to 0.7, then a tanh curve that approaches 1. Output cannot pass full scale.

**Pattern.** The step clock counts samples inside the audio loop, so page load cannot disturb its timing.

**Threads.** The page sends notes and settings to the worklet as messages. If AudioWorklet is missing, the same class runs in a ScriptProcessor with a larger buffer.

**Stuck notes.** Each held note records who holds it: a pointer, a keyboard key or a MIDI port. Losing focus, hiding the tab or unplugging MIDI releases everything.

## Latency

One block of 128 samples is 2.7 ms at 48 kHz. The browser adds its own buffer (`baseLatency`) and the system adds output delay (`outputLatency`). The page reads both, and times the message round trip from key press to engine and back. None of these is the full delay from finger to ear, which needs a microphone to measure.

## Measured

Intel Xeon server at 2.1 GHz, Node 22, 48 kHz, December 23, 2026. Reproduce with the commands shown.

| Result | Value | Command |
|---|---|---|
| 12 voices with effects | 2.8% of real time | `node projects/sonora-01/tools/bench.ts` |
| Per extra voice | 0.15% of real time | same |
| Voices at half of one core | about 330, extrapolated | same |
| Aliasing, 1661 Hz saw | -29.6 dB (plain: -13.8 dB) | `npm test` |
| Aliasing, 1661 Hz square | -30.6 dB (plain: -15.4 dB) | `npm test` |
| Filter at cutoff, one octave up, two octaves up | -3.0, -24.3, -49.0 dB | `npm test` |
| Four-note chord at default volume | -7.8 dBFS peak | `npm test` |
| Pattern step error at 120 BPM | 0 samples | `npm test` |

Aliasing is the energy outside the note's harmonics relative to the total, over the whole band.

Not measured yet: frame rate, audio delay and memory on real phones and laptops. The browser tests ran on a server that draws 3D in software, so their frame rate says nothing about real devices.

## Fixed-point study

`tools/fixed-point.ts` runs one saw voice through both filters, rounding every stored value and product. It compares the result with 64-bit floating point.

| Fractional bits: stored values | Coefficients | Worst signal to error ratio of five sounds |
|---|---|---|
| 15 | 15 | 35.7 dB |
| 17 | 17 | 48.0 dB |
| 23 | 17 | 53.9 dB |
| 23 | 24 | 90.1 dB |
| 26 | 24 | 98.1 dB |

Coefficient width is the limit. At low cutoffs the coefficients become very small, so 17 bits leave few useful digits. The study rounds but does not model overflow, and it covers neither the envelope nor the effects.

A voice needs roughly 20 multiplications per sample. At 100 MHz there are 2,083 clock cycles per sample at 48 kHz, so one time-shared multiplier has room for 12 voices (about 240 cycles) on paper. No HDL has been written.

## Limitations

- Saw and square aliasing is audible on the highest notes with the filter open.
- The reverb and delay do not change with tempo.
- All voices share one LFO.
- Mouse and touch notes have a fixed velocity. MIDI velocity works.
- MIDI was written to the Web MIDI specification but has not been tried with a physical keyboard.
- The visual test covers Chrome only. Safari and Firefox are untested.

## Tests

- `npm test`: 11 checks of the sound engine.
- `projects/sonora-01/test/browser.mjs`: plays the built page in Chrome. It clicks 3D keys, drags a knob, runs the pattern, saves a sound, takes the model apart and puts it back. `--mobile` uses a phone screen with touch.
