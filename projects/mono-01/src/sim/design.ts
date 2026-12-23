/** Hand calculations that back the numbers in parts.json. */
/** Fundamental winding factor of a single-tooth winding, from the star of slots. */
export function windingFactor(slots: number, poles: number) {
  const pp = poles / 2, TAU = 2 * Math.PI; let best = 0; const e = Array.from({ length: slots }, (_, k) => { const a = TAU * pp * k / slots % TAU; return a; });
  // Give each coil to the phase and direction it lines up with best, then add the coil voltages of one phase.
  let x = 0, y = 0, n = 0; e.forEach(a => { const s = Math.floor(((a + Math.PI / 6) % TAU) / (Math.PI / 3)) % 6; if (s % 3 === 0) { const g = s === 0 ? 1 : -1; x += g * Math.cos(a); y += g * Math.sin(a); n++; } }); best = Math.hypot(x, y) / n;
  return best * Math.sin(Math.PI * pp / slots); // distribution × pitch
}
/** Stiffness of a steel coil spring, N/mm. */
export const springRate = (wire: number, mean: number, active: number, shear = 79e3) => shear * wire ** 4 / (8 * mean ** 3 * active);
