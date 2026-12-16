import { DEG, G0, TAU, clamp, interpolate } from './math.ts'

export const EARTH = { radius: 6_371_000, mu: 3.986004418e14, omega: 7.292115e-5 }
export const MOON = { radius: 1_737_400, mu: 4.902800118e12, omega: TAU / (27.32166 * 86400) }
export const MOON_G = MOON.mu / MOON.radius ** 2
export const PAD_LAT = 28.608389 * DEG
// Projection of surface velocity on the launch azimuth from LC-39A.
export const ROT = EARTH.omega * Math.cos(PAD_LAT) * Math.sin(72.058 * DEG)
export const circularSpeed = (mu: number, r: number) => Math.sqrt(mu / r)

export type Body = typeof EARTH
/** Local-horizontal polar state (inertial velocities, downrange positive). */
export interface Orbit { r: number, u: number, v: number, theta: number }
export const padOrbit = (): Orbit => ({ r: EARTH.radius, u: 0, v: ROT * EARTH.radius, theta: 0 })
export const circle = (body: Body, h: number, theta = 0): Orbit => ({
  r: body.radius + h, u: 0, v: circularSpeed(body.mu, body.radius + h), theta,
})
export const speed = (s: Orbit) => Math.hypot(s.v, s.u)
export function elements(body: Body, p: Orbit) {
  const h = p.v * p.r
  const c3 = p.u*p.u + p.v*p.v - 2 * body.mu / p.r
  const a = -body.mu / c3
  const ecc = Math.sqrt(Math.max(0, 1 + c3 * (h/body.mu)**2))
  return { c3, ecc, a, peri: h*h / body.mu / (1 + ecc) - body.radius,
    apo: a > 0 ? a * (1 + ecc) - body.radius : Infinity,
    period: a > 0 ? TAU * Math.sqrt(a**3 / body.mu) : Infinity }
}

/** 1976 standard atmosphere. Hydrostatic integration through the lapse-rate layers
 * uses geopotential height. Log density interpolation in the lower thermosphere. */
const levels = [0, 11000, 20000, 32000, 47000, 51000, 71000, 84852]
const temp = [288.15, 216.65, 216.65, 228.65, 270.65, 270.65, 214.65, 186.946]
const pres = [101325, 22632.06, 5474.889, 868.019, 110.906, 66.9389, 3.9564, 0.3734]
const thermH = [86, 90, 95, 100, 105, 110, 115, 120, 130, 140, 150, 180, 200, 250, 400, 600, 1000]
const thermD = [6.958e-6,3.416e-6,1.393e-6,5.604e-7,2.22e-7,9.708e-8,4.85e-8,2.222e-8,
  8.15e-9,3.831e-9,2.076e-9,5.464e-10,2.789e-10,7.248e-11,3.725e-12,1.454e-13,3.019e-15].map(Math.log)
export function atmosphere(altitude: number) {
  const h = 6356766 * Math.max(altitude, 0) / (6356766 + Math.max(0, altitude))
  const R = 287.05287
  if (h >= 84852) {
    const rho = altitude > 1e6 ? 0 : Math.exp(interpolate(altitude / 1000, thermH, thermD))
    const t = 187 + 813 * (1 - Math.exp(-Math.max(0, altitude - 100e3) / 70e3))
    return { rho, p: rho * R * t, sound: Math.sqrt(1.4 * R * t), t }
  }
  let i = 0
  while (h >= levels[i + 1]) i++
  const L = (temp[i + 1] - temp[i]) / (levels[i+1] - levels[i])
  const dz = h - levels[i]
  const t = temp[i] + L*dz
  const p = pres[i] * (L === 0 ? Math.exp(-G0*dz/(t*R)) : (temp[i]/t)**(G0/(L*R)))
  return { rho: p / (R*t), p, sound: Math.sqrt(1.4 * R * t), t }
}

/** Second-order midpoint integration for powered flight. Accelerations ar,at
 * are external specific forces. Gravity and the turning local frame enter here. */
export function fly(s: Orbit, mu: number, dt: number, ar = 0, at = 0) {
  const half = 0.5 * dt
  const r = s.r + half*s.u
  const u = s.u + half * (ar + (s.v*s.v - mu/s.r)/s.r)
  const v = s.v + half * (at - s.u*s.v/s.r)
  s.r += dt * u
  s.u += dt * (ar + (v*v - mu/r)/r)
  s.v += dt * (at - u*v/r)
  s.theta += dt * v/r
}

/** Exact time-of-flight along a bound Kepler ellipse, even across many revolutions. */
export function coast(s: Orbit, body: Body, dt: number) {
  const { a, ecc, period } = elements(body, s)
  if (a <= 0) throw new Error('Kepler coast requires a bound orbit')
  const n = TAU / period
  if (ecc < 1e-8) {
    s.theta += n * dt
    return
  }
  const E0 = Math.atan2(s.r * s.u / Math.sqrt(a * body.mu), 1 - s.r/a)
  const M = E0 - ecc * Math.sin(E0) + n * dt
  let E = M
  for (let i = 0; i < 14; ++i) {
    const d = (E - ecc*Math.sin(E) - M) / (1 - ecc*Math.cos(E))
    E -= clamp(d, -1, 1)
    if (Math.abs(d) < 1e-12) break
  }
  const k = Math.sqrt(1 - ecc*ecc)
  const beta = ecc / (1 + k)
  const trueAnomaly = (x: number) => x + 2*Math.atan2(beta*Math.sin(x), 1-beta*Math.cos(x))
  s.theta += trueAnomaly(E) - trueAnomaly(E0)
  s.r = a * (1 - ecc*Math.cos(E))
  s.u = Math.sqrt(body.mu * a) * ecc * Math.sin(E) / s.r
  s.v = Math.sqrt(body.mu * a) * k / s.r
}

export const neededPropellant = (mass: number, dv: number, isp: number) =>
  mass * (1 - Math.exp(-Math.abs(dv)/(isp*G0)))
export const impulse = (mass: number, spent: number, isp: number) =>
  Math.log(mass / (mass - spent)) * G0 * isp
