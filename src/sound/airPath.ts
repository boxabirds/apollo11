import {atmosphere} from '../flight/dynamics.ts'
import {clamp} from '../flight/math.ts'

const seaLevelDensity=1.225 // kg/m³, standard atmosphere
// Fraction of the engine roar that still reaches the cabin through the structure in vacuum.
export const cabinRumble=.25

/** Sound needs air between the engine and the listener. An outside view in vacuum has none,
 * so the engine fades with the square root of the density (a game choice, not a measurement).
 * Inside, the structure still carries a low rumble. Altitude in metres, undefined over the Moon. */
export function engineAirPath(inside:boolean,altitude?:number){
  const air=altitude===undefined?0:clamp(Math.sqrt(atmosphere(Math.max(0,altitude)).rho/seaLevelDensity))
  return inside?cabinRumble+(1-cabinRumble)*air:air
}
