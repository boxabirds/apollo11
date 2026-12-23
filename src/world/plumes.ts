import type {Matrix4,Vector3} from 'three'
import {Frame,V,leastSprite} from '../gpu/geometry.ts'
import {clamp, mix, TAU, DEG, smooth, random, wrap} from '../flight/math.ts'
import {SEP1,SEP2} from '../flight/saturn.ts'
import {exhaust} from '../flight/launchExhaust.ts'
import {f1Exit,RELEASE} from '../flight/launchPropulsion.ts'
import {launchAir} from '../flight/launchAir.ts'
import {earlyClimb,thrustLevel,padFeed,trenchFeed,flameFlicker,trenchMouth,trenchNorth,padTop} from './launchCloud.ts'
const endRadius=Math.sqrt(f1Exit/Math.PI)
const flameLength=235
// Envelope of the merged column. At the pad it is hardly wider than the
// stage (S69-40640). KSC-69PC-413 shows it several stage diameters wide
// near 35 km. Both are fits to photographs, not a flow solution.
const seaSlope=.05,highSlope=.3,slopePower=2.5,seaSpread=4.2,spreadPower=.78
// Extra visible length in thin air, as a share of the sea-level flame.
const highReach=2.6
const bright=Math.log(launchAir(27000).p),grey=Math.log(launchAir(40000).p)
// AS-501..503 flight evaluation §4.1.1. The visible flame stays bright
// through 25–28 km and becomes grey by 40 km. Use the AS-506 pressure
// profile to interpolate these observations independently of thrust.
export function plumeLight(pressure:number){
  return smooth(grey,bright,Math.log(Math.max(1,pressure)))
}

const rng=random(56789)
const seeds=Array.from({length:512},()=>[rng(),rng(),rng(),rng(),rng()])
export function puff(f:Frame,point:Vector3,w:number,h:number,type:number,rgb:number[],opacity:number,seed:number,a=0,b=0){
  if(opacity<=leastSprite)return
  const c=f.cam
  if(point.clone().sub(c.eye).dot(c.forward)<-w)return
  f.effect(point,c.right.clone().multiplyScalar(w),c.up.clone().multiplyScalar(h),rgb,type,opacity,seed,a,b)
}
export function light(f:Frame,p:Vector3,width:number,color:number[],alpha:number){
  puff(f,p,width,width,7,color,alpha,0)
}
// World-space volumes. Each invocation describes a finite exhaust stream.
// There is deliberately no observer or projection in this representation.
export const kerosene=2,hydrogen=3,hypergolic=4,plasma=5,solid=7
const clearBurn=.3 // glow of a hypergolic engine on what is near it: the flame itself is clear, estimate
export function jet(f:Frame,exit:Vector3,direction:Vector3,radius:number,length:number,kind:number,throttle:number,seed:number,thin=0){
  if(throttle<.002||f.jetCount*16>=f.jets.length)return
  const axis=direction.clone().normalize()
  const side=V().crossVectors(axis,Math.abs(axis.z)<.95?V(0,0,1):V(0,1,0)).normalize()
  const power=clamp(throttle)
  const size=length*mix(.39,1,Math.sqrt(power))*(1+thin*.17)
  // Conservative outer slopes of the integration domains. All density
  // profiles go to zero before the bounding surface, including in vacuum.
  const spread=kind===kerosene?.19+.36*thin:kind===hydrogen?.38+.19*thin:kind===plasma?.26:kind===solid?.31:.675
  f.jets.set([exit.x,exit.y,exit.z,radius,axis.x,axis.y,axis.z,size,
    side.x,side.y,side.z,kind,power,seed,thin,spread],16*f.jetCount++)
  if(kind===hydrogen||kind===hypergolic&&radius>.36){
    const energy=radius*radius*Math.sqrt(power)*(kind===hydrogen?2.08:clearBurn)
    if(energy>Math.abs(f.fire)){
      f.fire=kind===hydrogen?-energy:energy
      f.source.copy(exit).addScaledVector(axis,radius*.92)
    }
  }
}
export function stageVfx(f:Frame,base:Matrix4,t:number,pressure:number){
  const first=t<SEP1, second=t<SEP2&&!first
  const n=first||second?5:1
  const y=first?0:second?44.32:68.81
  const r=first?4.26:2.79
  const dir=V(0,-1,0).transformDirection(base)
  const {power}=exhaust(t,pressure)
  const throttle=power.reduce((sum,level)=>sum+level,0)/n
  const thin=clamp(1-Math.pow(pressure/101325,.36))
  const initial=f.jetCount
  for(let i=n-1;i>=0;i--){
    if(power[i]<.002)continue
    const angle=(i-1)*TAU/4+TAU/8
    const p=V(i?r*Math.sin(angle):0,y,i?r*Math.cos(angle):0).applyMatrix4(base)
    jet(f,p,dir,first?endRadius:1.02,first?flameLength:38,first?kerosene:hydrogen,power[i],i+.46,thin)
    // Hot hydrogen-rich gas shows inside each J-2 bell even when the plume beyond is almost clear.
    if(!first)light(f,p.clone().addScaledVector(dir,-.35),2.3,[1.6,1.35,1.2],.7*power[i])
  }
  if(first&&f.jetCount>initial){
    f.source.set(0,-4.7,0).applyMatrix4(base)
    const visible=plumeLight(pressure)
    f.fire=(.006+.994*visible*visible)*throttle*flameFlicker(t)*352
    // The same five source strengths feed the bright near field and
    // the cooler entrained wake. Local +X points at engine 1, local -Y
    // at engine 2. Neither the source positions nor the wake face the eye.
    const origin=V().applyMatrix4(base)
    const spoke=V(Math.sin(TAU/8),0,Math.cos(TAU/8)).transformDirection(base)
    const entrained=smooth(-2.1,2.6,t)*Math.sqrt(clamp(pressure/101325))*smooth(0,.35,visible)
    const length=flameLength*mix(.39,1,Math.sqrt(throttle))*(1+thin*.17+highReach*thin**3)
    // The apparent cross section broadens with falling pressure.
    // Fit the envelope to VJSC 1425D instead of extending a cone to
    // arbitrarily large radii. Stop the free jet at the pad deflector.
    const width=seaSpread*Math.pow(101325/Math.max(50,pressure),spreadPower)
    const extent=f.altitude
    const cap=Math.min(length+96*entrained,Math.max(0,extent)+8.1)
    const cylinder=r+endRadius+Math.max(width,18*entrained)
    f.params.set([origin.x,origin.y,origin.z,r,spoke.x,spoke.y,spoke.z,power[0],
      power[1],power[2],power[3],power[4],endRadius,length,seaSlope+highSlope*thin**slopePower,entrained,
      visible,width,cap,cylinder],140)
  }
}

export function vents(f:Frame,base:Matrix4,time:number){
  const opacity=1-smooth(-2.2,.62,time)
  if(opacity<=0)return
  const clock=f.clock
  // Vapour is denser than the ambient at the vent mouth. It spills and
  // warms before drifting along the launch platform.
  const sources=[[-4.69,37.78,1.7,1.15],[-3.1,22.65,4.16,.65],[4.86,39.84,2.3,.68],[-3.25,82.36,1.11,.63],[-4.6,64.6,.7,.36]]
  for(let s=0;s<sources.length;s++){
    const [x,y,z,q]=sources[s]
    const num=s===0?32:16
    for(let j=num-1;j>=0;j--){
      const [a,b,c,d]=seeds[s*34+j]
      const age=wrap((j+b*.61)/num+clock/(5.1*q+1.36),1)
      const r=(.37+Math.sqrt(age)*5.77)*q
      const disp=.41+(age*6.9)*q
      const p=V(x+Math.sign(x)*(disp+(a-.37)*r),y-21*age**1.36*q+(b-.6)*r,z+age*4.1+(c-.46)*r).applyMatrix4(base)
      const light=(.78+.41*d)*(x>0?.73:1)
      puff(f,p,r,r*1.28,1,[light,light*1.007,light*1.055],opacity*(.69+.23*a)*Math.pow(1-age,1.16),j*7.1+s)
    }
  }
}
// Ice and frost shaken off the cold tanks, and the vapour that falls with
// it. KSC-69PC-442 shows a white curtain around the first-stage oxygen tank
// from the forward skirt down past the fins, a second one on the tower side
// and loose flakes a few metres out. Every piece is released from the stage
// at its own time and then falls in the site frame, so the shower trails
// below the vehicle as it climbs. Counts, speeds and sizes are estimates.
const iceStart=-3.2,iceEnd=11.5      // ignition shock to just past tower clear (T+9.5 s)
const iceCount=640
// Stations above the F-1 exit plane and radii, models/saturn.mjs.
const cold=[[16.4,37.8,5.03,.72],[45,66.5,5.03,.17],[70,82.5,3.3,.11]]
const ice=Array.from({length:iceCount},(_,i)=>{
  const u=rng(),zone=u<cold[0][3]?cold[0]:u<cold[0][3]+cold[1][3]?cold[1]:cold[2]
  const flake=i%4===0
  return {born:mix(iceStart,iceEnd,rng()),angle:rng()*TAU,station:mix(zone[0],zone[1],rng()),radius:zone[2],flake,
    fall:flake?13+9*rng():6+5*rng(),out:flake?.3+1.5*rng()*rng():.15+.5*rng(),size:flake?.09+.2*rng():2.6+2*rng(),seed:rng()}
})
const climbRate=(t:number)=>(earlyClimb(t+.05)-earlyClimb(t-.05))/.1
/** Number of sprites added. They belong after the launch cloud in the frame. */
export function iceShower(f:Frame,site:Matrix4,t:number){
  if(t<=iceStart||t>iceEnd+7)return 0
  const before=f.particles
  const lit=thrustLevel(t)
  for(const p of ice){
    const age=t-p.born
    if(age<=0||age>(p.flake?5:6.5))continue
    // Released at the stage's own speed, then slowed to a terminal fall.
    const relax=p.fall/9.81
    const y=earlyClimb(p.born)+p.station-p.fall*age+(climbRate(p.born)+p.fall)*relax*(1-Math.exp(-age/relax))
    if(y<-3)continue
    const r=p.radius+(p.flake?.3:.9)+p.out*age
    const at=V(r*Math.cos(p.angle),y,r*Math.sin(p.angle)).applyMatrix4(site)
    // The column below lights whatever falls towards it.
    const warm=lit*clamp(1-(y-earlyClimb(t)+12)/38)*.9
    const rgb=[.93+.5*warm,.94+.16*warm,.97-.3*warm]
    const shed=smooth(0,.18,age)*(1-smooth(iceEnd-2,iceEnd,p.born))*smooth(-3,1,y)
    if(p.flake)puff(f,at,p.size,p.size*(.5+p.seed),8,rgb,.95*shed*(1-smooth(3.5,5,age)),.3+p.seed*.6)
    else{
      const w=p.size+.45*age
      // Vapour that falls level with the engines is gone in the heat: the flame stays in view.
      const clear=smooth(-4,9,y-earlyClimb(t))
      puff(f,at,w,w*1.45,1,rgb,(.8+.2*p.seed)*shed*clear*(1-smooth(3.2,6.5,age)),p.seed*31+p.angle)
    }
  }
  return f.particles-before
}
// The fires at the two ends of the trench as lights on the launcher, the
// tower, the hardstand and the vehicle (exhaustGlow in surface.wgsl). Four
// numbers: the middle between them, and in the fourth their strength in
// steps of 1/250 times 8, plus the bearing of the trench.
const fireAbovePad=6,fireOut=22      // metres: the middle of the burning gas
export const trenchReach=(trenchNorth+trenchMouth)/2+fireOut
export function trenchLight(f:Frame,site:Matrix4,t:number){
  const level=clamp(trenchFeed(t)*flameFlicker(t+.37)*.8)
  const middle=V((trenchNorth-trenchMouth)/2,padTop+fireAbovePad,0).applyMatrix4(site)
  const north=V(1,0,0).transformDirection(site)
  f.params.set([middle.x,middle.y,middle.z,Math.round(level*250)*8+wrap(Math.atan2(north.z,north.x),TAU)],136)
}
// Glow of the column on the hazy air around it and in the lens. Film
// 255-S-4655 shows it several vehicle widths across from the moment the
// flame clears the deck. Widths and strengths are fitted to that film.
const glowKind=4                     // a soft additive disc, effects.wgsl
const halos=[[30,46,1.1],[80,92,.42]] // half width and height in metres, strength
const haloColour=[1.5,.84,.4],haloBelow=16,haloBehind=9
/** Number of sprites added. They belong after the launch cloud, which hides them. */
export function flameGlow(f:Frame){
  const p=f.params,level=(p[147]+p[148]+p[149]+p[150]+p[151])/5*p[156]
  // It grows with the length of flame in the open and is gone before the local view ends.
  const open=smooth(8,34,p[158])*(1-smooth(1500,2600,f.altitude))
  if(!(p[143]>0)||level*open<=0)return 0
  const before=f.particles
  const at=V(p[140],p[141]-haloBelow,p[142])
  // Behind the stack, so that the vehicle stands dark against it.
  at.addScaledVector(at.clone().sub(f.cam.eye).normalize(),haloBehind)
  for(const [w,h,strength] of halos)puff(f,at,w,h,glowKind,haloColour,strength*level*open,0)
  return f.particles-before
}
// Deck water: 50,000 gal/min over the launcher deck from liftoff (press kit
// p.171). Drawn as mist that boils off towards the flame hole.
const sprayStart=RELEASE,sprayEnd=14
export function deckSpray(f:Frame,site:Matrix4,t:number){
  if(t<=sprayStart||t>sprayEnd+6)return 0
  const before=f.particles
  // The plume sweeps the mist off the deck while it strikes there.
  const flow=smooth(sprayStart,sprayStart+1.2,t)*(1-smooth(sprayEnd,sprayEnd+6,t))*(1-.95*padFeed(t))
  for(let i=0;i<46;i++){
    const [a,b,c,d,e]=seeds[i+320]
    const age=wrap(a+t*(.2+.12*e),1)
    // Launcher deck: 160 ft by 135 ft, the 45 ft exhaust opening left clear.
    const x=mix(-13,35,b),z=mix(-19.5,19.5,c)
    if(Math.abs(x)<11&&Math.abs(z)<11)continue
    const size=2.4+3.6*age+1.5*d
    const at=V(x,.4+size*.45+5*age*age,z).applyMatrix4(site)
    puff(f,at,size,size*.8,1,[.9,.92,.95],flow*(.26+.24*d)*Math.sin(Math.PI*age),i*3.3+7)
  }
  return f.particles-before
}

// Condensation around the stack near Mach 1. Humid air expands past each
// shoulder, cools below its dew point and clears again in the recompression
// (KSC-69PC-397 region; AS-506 passed Mach 1 at 66.3 s). Drawn as vapour
// that streams aft from the two shoulders. Mach limits are estimates.
const shoulders=[[69.2,3.9,1],[44.6,5.3,.75]]   // station, radius, strength
export const collarStrength=(mach:number,height:number)=>smooth(.9,.99,mach)*(1-smooth(1.1,1.3,mach))*(1-smooth(9000,13000,height))
export function machCollar(f:Frame,base:Matrix4,t:number,mach:number,height:number){
  const strength=collarStrength(mach,height)
  if(strength<=0)return
  for(let k=0;k<shoulders.length;k++){
    const [station,radius,share]=shoulders[k]
    for(let i=0;i<34;i++){
      const [a,b,c,d]=seeds[(i+k*40+400)%512]
      // Each puff forms at the shoulder and is swept aft in a quarter second.
      const age=wrap(a+t*(3.2+1.6*b),1)
      const angle=(i+c)*TAU/34
      const r=radius+1.6+3.4*age*(.6+d)
      const at=V(r*Math.cos(angle),station-1-11*age,r*Math.sin(angle)).applyMatrix4(base)
      const size=3.2+4.6*age
      puff(f,at,size,size*1.2,1,[.96,.97,1],strength*share*(.7+.3*d)*Math.sin(Math.PI*Math.sqrt(age)),i*5.7+k*13)
    }
  }
}
// Retrorockets. Eight in the first-stage engine fairings burn for 0.54 s
// at separation, four on the aft interstage that leaves with the second
// stage burn for 1.52 s (SA-507 flight manual §IV; AS-506 table 2-2).
// They fire forward and outward, so the spent stage falls back in a crown
// of solid-motor exhaust (S69-39957). Mounting positions are approximate.
const retros={
  first:{count:8,station:10.2,radius:5.9,cant:7.5,burn:.541,tail:.14,size:.9,reach:58},
  second:{count:4,station:68.3,radius:4.5,cant:12,burn:1.52,tail:.2,size:.6,reach:40}
}
export const retroLevel=(stage:keyof typeof retros,since:number)=>
  since<0?0:smooth(0,.05,since)*(1-smooth(retros[stage].burn,retros[stage].burn+retros[stage].tail,since))
/** stage: pose of the falling stage. since: seconds after separation. */
export function retroRockets(f:Frame,stage:Matrix4,which:keyof typeof retros,since:number){
  const level=retroLevel(which,since)
  if(level<=.002)return
  const r=retros[which]
  for(let i=0;i<r.count;i++){
    // Pairs straddle each fairing on the first stage, one per quadrant above.
    const angle=which==='first'?TAU/8+Math.floor(i/2)*TAU/4+(i%2?.2:-.2):TAU/8+i*TAU/4
    const out=V(Math.sin(angle),0,Math.cos(angle))
    const exit=out.clone().multiplyScalar(r.radius).setY(r.station).applyMatrix4(stage)
    const axis=V(0,1,0).addScaledVector(out,Math.tan(r.cant*DEG)).transformDirection(stage)
    jet(f,exit,axis,r.size,r.reach,solid,level,i+9.3,1)
    light(f,exit.addScaledVector(axis,2.5),7,[3.4,2.4,1.3],.7*level)
  }
}
// At first separation, near 67 km, the spent motors leave a sunlit cloud
// that keeps expanding in the thin air for a few seconds (S69-39957,
// S69-39958). Its growth is an estimate. Second separation is in vacuum,
// where nothing holds the exhaust together: it gets the jets alone.
const retroCloud=4.2
export function retroSmoke(f:Frame,stage:Matrix4,since:number){
  const r=retros.first
  if(since<=0||since>=r.burn+retroCloud)return
  // Against the black sky a tenth of the smoke still shows a third as bright as all of it, so it has to
  // thin ever more slowly towards the end to be seen thinning at all.
  const left=clamp((r.burn+retroCloud-since)/retroCloud)
  const fade=smooth(0,.12,since)*smooth(0,1,left)*left
  for(let i=0;i<r.count*3;i++){
    const [a,b,c]=seeds[(i+470)%512]
    const angle=TAU/8+i*TAU/(r.count*3)+a
    const reach=(14+26*b)*Math.sqrt(since)+r.radius
    const at=V(reach*Math.sin(angle),r.station+(18+34*c)*Math.sqrt(since),reach*Math.cos(angle)).applyMatrix4(stage)
    const size=5+(16+12*b)*Math.sqrt(since)
    puff(f,at,size,size,1,[1.25,1.24,1.2],.1*fade,i*3.1+2)
  }
}
// Above about 20 km the plume is wider than the stage and hot gas turns
// back into the base region, which glows between the engines (AS-501..503
// evaluation §4.1.1 reports base heating from this flow). Light only.
export function baseGlow(f:Frame,base:Matrix4,pressure:number,level:number){
  const thin=clamp(1-Math.pow(pressure/101325,.36))
  const glow=smooth(.55,.85,thin)*plumeLight(pressure)*level
  if(glow<=.01)return
  light(f,V(0,-1.5,0).applyMatrix4(base),13,[2.6,.9,.16],.5*glow)
  for(let i=0;i<4;i++){
    const a=i*TAU/4
    light(f,V(5.2*Math.sin(a),1.2,5.2*Math.cos(a)).applyMatrix4(base),6.5,[2.2,.7,.12],.32*glow*(.8+.2*Math.sin(f.clock*23+i*2)))
  }
}
