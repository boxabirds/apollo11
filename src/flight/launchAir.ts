import {atmosphere} from './dynamics.ts'
import {mix,smooth} from './math.ts'

// AS-506 Appendix A, table A-1 and fig. A-6. The chart is relative
// to PRA-63, the Patrick reference atmosphere (NASA TM-4511, table
// 3.10), not the U.S. Standard Atmosphere. Values read from the
// temperature trace, rounded near narrow or intersecting grid lines.
const z=[0,1,2,3,4,5,6,7,8,9,
  10,10.5,11,11.5,12,12.5,13,13.5,14,14.5,15,15.5,16,16.5,17,17.5,18,18.5,19,19.5,20,20.5,
  21,22,23,24,25,26,27,28,30,32,34,36,38,40,42,44,46,48,50,52,54,56]
const offset=[2,1.8,1.2,.8,.5,.4,.7,1.2,1.9,2,
  2.35,2.31,2.15,1.9,1.8,.91,.51,-.43,-.64,-.52,-.34,-.73,-.11,.81,1.25,1.51,.87,.78,.88,.85,.42,.31,
  -.11,0,-.53,.87,.78,2.15,2.5,2.22,.54,.47,1.22,2.02,2.08,2.55,2.15,.67,-1.28,-1.17,-.64,-.5,.54,.29]
const kinetic=[296.68,285.33,274.92,262.68,248.34,233.14,218.82,208.16,203.04,205.30,
  210.35,215.37,219.81,223.45,226.44,230.79,235.32,240.07,245.04,250.16,
  255.31,260.28,264.82,268.59,271.19,270.61,267.31,263.13,258.26]
const R=287.05287,referenceRadius=6356766
export const padPressure=102030
const padTemperature=302.6,dew=297-273.15
// Water vapour is lighter than an equal volume of dry air. Extend
// the measured dew point aloft using the tabulated PRA-63 decay in
// the virtual temperature increment through 6 km.
const vapour=611.2*Math.exp(17.67*dew/(dew+243.5))
const wet=padTemperature/(1-.378*vapour/padPressure)-padTemperature
const height=(h:number)=>referenceRadius*h/(referenceRadius+h)
const base=z.map((km,i)=>{
  const j=Math.min(kinetic.length-2,Math.floor(km/2))
  const t=i?mix(kinetic[j],kinetic[j+1],km/2-j)*(1+offset[i]/100):padTemperature
  const extra=km<6?mix([2.69,1.2,.39][j],[1.2,.39,.06][j],km/2-j):
    km<8?.06*(8-km)/2:0
  return {km,t,tv:t+wet*extra/2.69,h:height(1000*km),p:padPressure}
})
function hydro(i:number,dh:number){
  const b=base[i],next=base[i+1]
  const lapse=(next.tv-b.tv)/(next.h-b.h)
  const tv=b.tv+lapse*dh
  const log=Math.abs(lapse)<1e-12?dh/b.tv:Math.log1p(lapse*dh/b.tv)/lapse
  return {tv,p:b.p*Math.exp(-9.792*log/R)}
}
for(let i=1;i<base.length;i++)base[i].p=hydro(i-1,base[i].h-base[i-1].h).p

/** Geometric altitude in metres. Hydrostatic pressure through a
 * moist, variable-lapse-rate profile. Above the sounding we blend
 * into the shared standard atmosphere, fully restored by 80 km. */
export function launchAir(altitude:number){
  if(altitude>=80000)return atmosphere(altitude)
  const h=height(Math.max(0,altitude))
  let a=0,b=base.length-1
  while(a+1<b){
    const i=(a+b)>>1
    if(h<base[i].h)b=i
    else a=i
  }
  const dh=h-base[a].h
  let {p,tv}=hydro(a,dh)
  let t=mix(base[a].t,base[b].t,dh/(base[b].h-base[a].h))
  if(altitude>56000){
    const air=atmosphere(altitude),u=smooth(56000,80000,altitude)
    p=mix(p,air.p,u)
    tv=t=mix(t,air.t,u)
  }
  return {t,p,rho:p/(R*tv),sound:Math.sqrt(1.4*R*tv)}
}

