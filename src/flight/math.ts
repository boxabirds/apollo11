// Internal units are seconds, metres, kilograms, radians, newtons and watts.
export const DEG = Math.PI / 180
export const TAU = Math.PI * 2
export const G0 = 9.80665
/** Gravity at the pad, m/s². */
export const EARTH_G = 9.807
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (x: number, y: number, t: number) => x + (y - x) * t
export function smooth(lo: number, hi: number, x: number) {
  const t = clamp((x - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}
// Quintic easing. Both velocity and acceleration vanish at either end.
export function smoother(lo: number, hi: number, x: number) {
  const t = clamp((x - lo) / (hi - lo))
  return t * t * t * (10 + t * (-15 + 6 * t))
}
export const approach = (x: number, y: number, step: number) => x + clamp(y - x, -step, step)
export const wrap = (x: number, size: number) => ((x % size) + size) % size
export const angle = (x: number) => wrap(x + Math.PI, TAU) - Math.PI
export function interpolate(x: number, xs: readonly number[], ys: readonly number[]) {
  if (x <= xs[0]) return ys[0]
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) return mix(ys[i-1], ys[i], (x - xs[i-1]) / (xs[i] - xs[i-1]))
  }
  return ys[ys.length-1]
}
export function random(seed: number) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}
