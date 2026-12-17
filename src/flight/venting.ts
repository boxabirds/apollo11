import {EARTH,coast,type Orbit} from './dynamics.ts'
import {G0,interpolate} from './math.ts'

// The S-IVB's continuous vent pushed the stack forward through the parking
// orbit and raised it (AFJ 002:08, mission report §7.2). AS-506 report §7.5:
// the regulator opened at 758.5 s and venting ended at 9320.4 s. Figure 7-3
// gives the acceleration in 1e-4 g. These points are read from that plot;
// where the valve chattered, the middle of the band is used.
export const ventOpen=758.5,ventClosed=9320.4
const times=[ventOpen,860,870,930,1000,1300,1600,2400,2450,2600,3100,3120,3900,3950,5300,5320,6600,6620,7900,7920,ventClosed]
const level=[0,0,2.3,1.5,.8,.95,1,1,.9,.8,.8,.6,.6,.43,.45,.6,.6,.95,.9,.6,.6]
// Unscaled, this brings the restart to 105.5 nmi (table 7-II: 105.8).
const unit=1e-4*G0

/** Forward acceleration of the parking orbit at GET t, m/s². */
export function ventAcceleration(t:number){
  return t<ventOpen||t>=ventClosed?0:unit*interpolate(t,times,level)
}

// Push at fixed instants of mission time, each with the impulse of the step
// before it. Exact Kepler arcs in between. The result does not depend on how
// a caller divides the coast, so saved and replayed flights agree.
const kick=10
function impulse(t:number){
  const n=8,h=kick/n
  let sum=0
  for(let i=0;i<n;i++)sum+=ventAcceleration(t-kick+(i+.5)*h)
  return sum*h
}
/** Coast in Earth parking orbit from t0 to t1 with the vent's push. */
export function ventedCoast(o:Orbit,t0:number,t1:number){
  let t=t0
  while(t<t1){
    const next=Math.min(t1,(Math.floor(t/kick)+1)*kick)
    coast(o,EARTH,next-t)
    t=next
    if(next%kick===0&&next>ventOpen&&next<=ventClosed+kick)o.v+=impulse(next)
  }
}
