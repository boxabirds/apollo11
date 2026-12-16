import {MOON,type Orbit} from './dynamics.ts'
import {DEG} from './math.ts'

// Murphy et al., GSFC X-552-70-289, tables 1–3. R2 coefficients are
// unnormalised. The history of the first reconstructed pericynthion
// defines the small plane inclination and ascending node for this arc.
export const reference=1_738_090
export const siteDatum=937.05*1852
// Received PDI PAD at GET 100:22:05, DEDA 231, in hundreds of feet.
export const localDatum=56919*100*.3048
const C20=-2.07108e-4,C22=.20716e-4,C30=.21e-4,C31=.34e-4
const inc=178.4394*DEG,ci=Math.cos(inc),si=Math.sin(inc)
const node=167.5323*DEG,epoch=293677.9036804
// Reference meridian at first cutoff, independent of pilot inputs.
const zero=(167.13-144.740408)*DEG
const phase=node-zero+MOON.omega*(epoch-273347.93)

// The inertial position angle increases westward. In the fixed orbital
// plane, evaluate the full R2 potential gradient, then project on radial
// and forward axes. Cross-track acceleration remains unmodelled.
export function lunarPerturbation(r:number,theta:number,t:number) {
  const a=node-MOON.omega*(t-epoch),u=theta+phase
  const ca=Math.cos(a),sa=Math.sin(a),cu=Math.cos(u),su=Math.sin(u)
  const x=ca*cu-sa*ci*su,y=sa*cu+ca*ci*su,z=si*su
  const dx=-ca*su-sa*ci*cu,dy=-sa*su+ca*ci*cu,dz=si*cu
  const b=reference/r,g=MOON.mu/(r*r)*b*b
  const f2=.5*C20*(3*z*z-1)+3*C22*(x*x-y*y)
  const f3=.5*C30*z*(5*z*z-3)+1.5*C31*(5*z*z-1)*x
  const d2=3*C20*z*dz+6*C22*(x*dx-y*dy)
  const d3=.5*C30*(15*z*z-3)*dz+1.5*C31*(10*z*dz*x+(5*z*z-1)*dx)
  return {radial:-g*(3*f2+4*b*f3),forward:g*(d2+b*d3)}
}
function slope(r:number,u:number,v:number,theta:number,t:number) {
  const {radial,forward}=lunarPerturbation(r,theta,t)
  return {r:u,u:(v*v-MOON.mu/r)/r+radial,v:forward-u*v/r,theta:v/r}
}
function offset(p:Orbit,d:Orbit,h:number,t:number){
  return slope(p.r+h*d.r,p.u+h*d.u,p.v+h*d.v,p.theta+h*d.theta,t+h)
}
// Fourth-order polar integration. Time is GET. Supports backward legs
// as well as ordinary playback and arbitrarily short interactive steps.
export function lunarCoast(p:Orbit,from:number,to:number,step=24){
  const n=Math.ceil(Math.abs(to-from)/step)
  if(!n)return
  const h=(to-from)/n
  for(let i=0;i<n;i++){
    const t=from+h*i
    const a=slope(p.r,p.u,p.v,p.theta,t)
    const b=offset(p,a,h*.5,t),c=offset(p,b,h*.5,t),d=offset(p,c,h,t)
    p.r+=h/6*(a.r+2*(b.r+c.r)+d.r)
    p.u+=h/6*(a.u+2*(b.u+c.u)+d.u)
    p.v+=h/6*(a.v+2*(b.v+c.v)+d.v)
    p.theta+=h/6*(a.theta+2*(b.theta+c.theta)+d.theta)
  }
}
