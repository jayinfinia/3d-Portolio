/** What would run on the controller: sensor model, pitch estimator and balance loop. 1 kHz. It never sees the true pitch. */
import { G, RIG, type Deriv, type State } from './plant.ts';
export type Estimator = 'fused' | 'gyro' | 'accel';
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
/** Small seeded generator, so a run can be repeated exactly. */
export function rng(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export interface Imu { gyro: number; fx: number; fz: number }
export const IMU = { gyroNoise: .0012, gyroBias: .5 * Math.PI / 180, accNoise: .12 };
/** What a sensor on the machine would read: turn rate with a fixed error, and acceleration plus gravity, in the machine's own axes. */
export function readImu(s: State, d: Deriv, slope: number, r: () => number, clean = false): Imu {
  const h = RIG.imuHeight, c = Math.cos(s.th), n = Math.sin(s.th), ax = d.v * Math.cos(slope) + h * (d.thd * c - s.thd ** 2 * n), az = d.v * Math.sin(slope) + h * (-d.thd * n - s.thd ** 2 * c) + G + d.vs, k = clean ? 0 : 1;
  return { gyro: s.thd + k * (IMU.gyroBias + IMU.gyroNoise * gauss(r) * 5), fx: ax * c - az * n + k * IMU.accNoise * gauss(r), fz: ax * n + az * c + k * IMU.accNoise * gauss(r) };
}
export class PitchEstimator {
  pitch = 0; bias = 0; rate = 0; accelPitch = 0; /** The raw accelerometer angle, with nothing taken out. */ accelPitch0 = 0; private a = 0; private v0 = 0; private started = false; mode: Estimator = 'fused'; compensate = true;
  static readonly TC = 1.6; static readonly KI = .12;
  reset(pitch: number) { this.pitch = this.accelPitch = pitch; this.bias = IMU.gyroBias * .9; /* zeroed at power-on, not perfectly */ this.a = 0; this.started = false; }
  update(m: Imu, wheelSpeed: number, h: number) {
    if (!this.started) { this.v0 = wheelSpeed; this.started = true; }
    // Wheel speed tells the estimator how hard the machine is accelerating, so that part can be taken out of the accelerometer.
    this.a += ((wheelSpeed - this.v0) / h - this.a) * Math.min(1, h / .03); this.v0 = wheelSpeed;
    this.accelPitch = -Math.atan2(m.fx - (this.compensate ? this.a : 0), m.fz);
    this.accelPitch0 = -Math.atan2(m.fx, m.fz); if (this.mode === 'accel') { this.rate = m.gyro; this.pitch += (this.accelPitch0 - this.pitch) * Math.min(1, h / .02); return this.pitch; }
    const err = this.mode === 'fused' ? this.accelPitch - this.pitch : 0; if (this.mode === 'fused') this.bias -= PitchEstimator.KI * err * h; else this.bias = 0;
    this.rate = m.gyro - this.bias; this.pitch += this.rate * h + err * h / PitchEstimator.TC; return this.pitch;
  }
}
/** Torque per radian of pitch error, and per rad/s. See docs/engineering.md for how these follow from the plant. */
export const GAINS = { kp: 1000, kd: 155, parkScale: .16, tiltBackSpeed: 12.5, tiltBackGain: .035, tiltBackMax: .12 };
export class Balancer {
  setpoint = 0; tau = 0;
  update(pitch: number, rate: number, v: number, x: number, rider: boolean, h: number) {
    let target: number, k = 1;
    if (rider) target = -Math.min(GAINS.tiltBackMax, Math.max(0, GAINS.tiltBackGain * (v - GAINS.tiltBackSpeed))); // lift the nose to ask a fast rider to slow down
    else { k = GAINS.parkScale; target = -Math.max(-.14, Math.min(.14, .16 * v + .10 * x)); } // nobody on board: hold position
    this.setpoint += (target - this.setpoint) * Math.min(1, h / (rider ? .4 : .02)); this.tau = k * (GAINS.kp * (pitch - this.setpoint) + GAINS.kd * rate); return this.tau;
  }
}
