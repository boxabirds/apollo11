import {EARTH,ROT,atmosphere,fly,padOrbit,type Orbit} from './dynamics.ts'
import {clamp,DEG,interpolate} from './math.ts'
import {ascent,launchAir,pitchProgram,SECO,SEP1,SEP2,stack} from './saturn.ts'
import type {State} from './state.ts'

/** Only old saves on the pad or in the first three burns use this
 * compatibility path. Transport the departure from nominal, preserving
 * any trim the player flew, their clock, orders and the retry point. */
export function migrateLaunch(s:State){
  if(!['arm','hatch','ready','count','sic','sii','sivb'].includes(s.phase))return
  if(![2075383,436270,103455].includes(s.telemetry.capacity))return
  if(s.time>0&&s.time<=699.54){
    const old=padOrbit(),now=padOrbit()
    let t=0
    while(t<s.time-1e-8){
      const dt=Math.min(s.time-t,1/60)
      priorOrbit(old,t+.5*dt,dt)
      ascent(now,t,dt)
      t+=dt
    }
    for(const k of ['r','theta','u','v'] as const)s.orbit[k]+=now[k]-old[k]
  }
  if(s.phase==='sivb'){
    s.target=SECO
    if(s.time<SECO)s.hold=false
  }
  const t=s.hold&&s.time===s.target?s.time-.00001:s.time
  const p=launchAir(s.orbit.r-EARTH.radius).p
  Object.assign(s.telemetry,stack(t,p),{pitch:pitchProgram(t)+s.trim})
}

// Frozen, untrimmed equations for the old v1 launch only. Reading the
// nominal orbit from time retains the full precision of the saved path
// without shipping a second ephemeris or resetting lateral velocity.
function priorOrbit(o:Orbit,t:number,dt:number){
  if(t<.3)return
  const z=(o.r-EARTH.radius)*.001,air=atmosphere(z*1000)
  const rho=air.rho*interpolate(z,[0,5,8,11,13.6,16,18,22,30,45,60],[.965,.98,.99,1.012,1.108,1.14,1.08,1.02,1.045,1.09,1])
  const p=air.p*interpolate(z,[0,6,11,14,18,26,44,60],[1.002,1.03,1.075,1.09,1.035,1.02,1.09,1])
  const wind=interpolate(z,[0,4,7,11.18,13.6,16,20],[0,-2,2,7.6,0,-2,0])
  const vx=o.v-ROT*o.r-wind,speed=Math.hypot(vx,o.u)
  const mach=speed/Math.sqrt(1.4*p/rho)
  const cd=interpolate(mach,[0,.7,.95,1.15,1.5,2,3,5,9],[.32,.34,.48,.57,.48,.4,.31,.24,.21])
  const angle=DEG*interpolate(t,[13.2,30,48,66,83,100,120,135.2,160,195,250,330,410,460,505,549,600,650,699],
    [90,87.4722058,78.2347692,64.6285133,52.2519308,41.8647293,33.0229533,27.7463523,22.4645055,27.0890224,
      28.4094612,23.9372201,17.5184729,14.0279312,11.5217007,9.8777624,8.128676,4.3485445,-.2666587])
  function burn(start:number,full:number,stop:number,end:number){
    const area=(end+stop-full-start)/2
    if(t<=start)return [0,0]
    if(t<full)return [(t-start)**2/(2*(full-start)*area),(t-start)/((full-start)*area)]
    if(t<=stop)return [(t-(start+full)/2)/area,1/area]
    if(t<end)return [1-(end-t)**2/(2*(end-stop)*area),(end-t)/((end-stop)*area)]
    return [1,0]
  }
  let mass:number,force:number
  if(t<SEP1){
    const b=.006985,adjust=(x:number)=>x*(1+b*(x-1))
    const [a,v]=burn(-.001,.001,135.2,135.88),[c,w]=burn(-.001,.001,161.63,SEP1)
    const m=2075383*135.54/(135.54+4*161.965),n=2075383-m
    mass=2899008-m*adjust(a)-n*adjust(c)
    force=(m*v*(1+b*(2*a-1))+n*w*(1+b*(2*c-1)))*(3001.112512-p*10.48/2648)
  }else if(t<SEP2){
    const [a,v]=burn(164,166.2,460.6,461),[c,w]=burn(164,166.2,548.22,548.62)
    const rate=436270/(295.7+4*383.32-4*.21*50.42)
    mass=658055-611*clamp((t-SEP1)/3.8)-(t>=192.3?3982:0)-(t>=197.9?4042:0)
      -rate*(295.7*a+4*383.32*c-4*.21*clamp((t-498)/50.42)*50.42)
    force=rate*(295.7*v+4*383.32*w*(t>=498?.79:1))*(4170.8014899+(t>498?36:0))
  }else{
    const [used,rate]=burn(552.2,554.7,699.34,699.54)
    mass=166751-31469*used-180*clamp((t-SEP2)/12)
    force=31469*rate*4205.8328912
  }
  const k=.5*rho*speed*cd*.9857571*79.46/mass
  fly(o,EARTH.mu,dt,force/mass*Math.sin(angle)-k*o.u,force/mass*Math.cos(angle)-k*vx)
}

