import {MOON_G} from '../flight/dynamics.ts'
import {film} from '../flight/specimen.ts'
import type {Clod,Support} from './granular.ts'

// The same lower-frame mode as the documented sample bag. Large
// extensions draw out the remaining slack in the film. The scale for
// strain hardening, like the mode stiffness, is an engineering estimate.
const slack=.01
export const tension=(x:number)=>film.stiffness*x*(1+(x/slack)**2)
const stiffness=(x:number)=>film.stiffness*(1+3*(x/slack)**2)
export const staticDrop=(payload:number)=>{
  let x=0
  for(let i=0;i<8;i++)x-=(tension(x)-MOON_G*payload)/stiffness(x)
  return x
}

/** The unloaded length includes the lower hoop's own weight. Fully
 * settled material moves with that hoop and contributes inertia as well
 * as weight. Active material transfers momentum only through contacts. */
export class BagSupport implements Support {
  mass:number
  drop:number
  speed=0
  constructor(preload=0){
    this.mass=film.mass+preload
    this.drop=staticDrop(preload)
  }
  step(dt:number){
    const load=MOON_G*(this.mass-film.mass)
    let v=this.speed
    // Backward Euler on the light frame. Solve its one nonlinear
    // equation before collision impulses are exchanged at this tick.
    for(let i=0;i<4;i++){
      const x=this.drop+dt*v
      v-=(this.mass*(v-this.speed)+dt*(film.damping*v+tension(x)-load))/
        (this.mass+dt*(film.damping+dt*stiffness(x)))
    }
    this.drop+=dt*v
    this.speed=v
  }
  settle(p:Clod){
    // Inelastic capture. Preserve vertical momentum, then store the
    // resting centre in the moving frame for collisions during later pours.
    this.speed=(this.mass*this.speed-p.mass*p.v.y)/(this.mass+p.mass)
    this.mass+=p.mass
    p.p.y+=this.drop
  }
}

// Twice the kinetic energy per unit mass, measured relative to the support.
export function relativeSpeed2(p:Clod,s:Support){
  return p.v.x*p.v.x+(p.v.y+s.speed)**2+p.v.z*p.v.z+.4*p.r*p.r*p.spin.lengthSq()
}
