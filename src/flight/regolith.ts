import {MOON_G} from './dynamics.ts'
import {DEG,TAU,clamp,random} from './math.ts'
import {bootArea,depression,looseDepth,type BootContact} from './bootSoil.ts'
import {footprints,padHit,type Dish} from './footpads.ts'
import {plantedFeet} from './experimentSteps.ts'
import {ground} from './terrain.ts'
import {bootContact} from './bootContact.ts'
import {lunarSurface} from './rocks.ts'
import type {Print,State} from './state.ts'
import {job,pullAt,scoopTime,sweepCenters} from './fieldwork.ts'
import {pressStart} from './coring.ts'
import {bulkStroke,delivered,sweepProgress} from './bulk.ts'

// Basu et al. (2000), 10084, column for the 0.99 g dry sieve. Within
// the fine pan use the Sauter diameter estimated from the DSNE count
// distribution. See docs/audit/dust-evidence.md for bounds and units.
export const bins=[
  // representative diameter (um), mass fraction, quadrature samples
  [3.85,.142,180],[14.14,.119,34],[30,.199,24],[63.64,.198,16],
  [116.19,.121,10],[193.65,.081,6],[353.55,.077,4],[707.11,.063,4],
] as const
const dishes=new WeakMap<State['descent'],Dish[]>()
export const bulkDensity=1500,solidDensity=3100
const dispersed=.25
const opticalArea=(um:number,rho:number)=>1.5e6/(um*rho)
export const particles=[
  ...bins.map(([diameter,fraction,count])=>({diameter,fraction:fraction*dispersed,count,area:opticalArea(diameter,solidDensity)})),
  // The rest travels as porous aggregates. Fraction and diameter are assumptions.
  {diameter:500,fraction:1-dispersed,count:42,area:opticalArea(500,bulkDensity)}
]
export const areaPerKg=particles.reduce((sum,b)=>sum+b.area*b.fraction,0)
export const parcels=particles.reduce((sum,b)=>sum+b.count,0)
type Bed=(x:number,z:number)=>number
export type Parcel={x:number;y:number;z:number;vx:number;vy:number;vz:number;lag:number;mass:number;area:number;um:number}
type Fan={
  mark:Print; x:number;z:number;seed:number;start:number;kinetic:number;impulse:number
  mass:number;speed:number;available:number;gone:number[];remaining:number;queued:number;elapsed:number
}
type Dust={
  events:number;active:Fan[]
  // kg. All permanent deposits are carried across save/restore and
  // remain after the corresponding footprint leaves the limited atlas.
  emitted:number;settled:number;transferred:number
  boot:number[];leg:number[];glove:number[];tools:number[];pads:number[]
  cuts:number;bulk:number;cores:number;handled:boolean
  // First contact in EVA seconds, the same clock as Print.time. Saves
  // from before chronological overprinting may lack these records.
  scars?:Partial<Record<'ring'|'blade'|'core',Record<number,number>>>
  last:{mass:number;speed:number;work:number;impulse:number;area:number;time:number}|null
}
export function cleanSoil():Dust{
  return {events:0,active:[],emitted:0,settled:0,transferred:0,
    boot:[0,0,0,0],leg:[0,0,0,0],glove:[0,0,0,0],tools:[0,0,0,0,0],pads:[0,0,0,0],
    cuts:0,bulk:0,cores:0,handled:false,last:null}
}
export type Soil=Dust
export function inventory(s:Dust){
  const add=(m:number,n:number)=>m+n
  const air=s.active.reduce((sum,f)=>sum+f.remaining-f.queued,0)
  const queued=s.active.reduce((sum,f)=>sum+f.queued,0)
  const suit=s.boot.reduce(add,0)+s.leg.reduce(add,0)+s.glove.reduce(add,0)
  const equipment=s.tools.reduce(add,0)+s.pads.reduce(add,0)
  return {air,queued,suit,equipment,settled:s.settled,
    error:s.transferred+s.emitted-air-queued-suit-equipment-s.settled}
}

// Any amount escaping the bed must be available at the edge, and the
// required momentum and work must fit the actual contact's budgets.
export function scuff(c:BootContact){
  const v=Math.hypot(c.vx,c.vz),slip=Math.hypot(c.dx,c.dz)
  const press=c.kind==='launch'?c.normalImpulse*MOON_G/Math.max(1,c.load):c.down
  const dynamic=Math.max(0,c.sink-depression(c.load))
  // An ordinary step slips over the compacting bed. A deliberate
  // kick cuts with the toe through the loose top centimetre. Wedge
  // dimensions and lofted fraction from docs/audit/dust-evidence.md.
  const kicking=c.kind==='scuff'
  const layer=kicking?Math.min(.010,c.sink):Math.min(looseDepth,.32*c.sink)
  const width=kicking?.12:.10
  const wedge=.5*bulkDensity*width*layer*slip
  // No new cut from simply standing still. A landing/launch has an
  // escape perimeter instead of a second independent scraping wedge.
  const squeeze=bulkDensity*.81*.00155*.5*dynamic
  const spread=slip>.0001?clamp(v/(v+press+.0001)):0
  const available=.1*(wedge+(1-spread)*squeeze)
  // A hard toe scrape throws a coherent leading sheet. Use the
  // upper launch speed from dust-evidence.md, section 4.
  const speed=Math.min(kicking?1.56:1.68,Math.hypot(.807*v,.692*press))
  const impulse=.001*(c.shearImpulse+c.normalImpulse)
  const work=.001*c.work
  return {available,speed,impulse,work,spread}
}

// Fan in a moving sole's tangent plane. Its leading edge follows the
// scrape direction. Slower ejecta occupy the trailing sheet. No air
// drag, buoyant rise or lateral drift acts once the grains leave the bed.
function sample(f:Fan,bed:Bed){
  const rng=random(f.seed),c=f.mark.contact!,source=f.mark
  const {available,speed,spread,impulse,work}=scuff(c)
  const azimuth=Math.atan2(c.vx,c.vz)
  const s=Math.sin(source.yaw),co=Math.cos(source.yaw)
  const interval=clamp(source.time-c.touch,.008,.094)
  const initialX=f.x+.05*s,initialZ=f.z+.05*co
  const slopeX=(bed(initialX+.045,initialZ)-bed(initialX-.045,initialZ))/.09
  const slopeZ=(bed(initialX,initialZ+.045)-bed(initialX,initialZ-.045))/.09
  let momentum=0,energy=0
  const result:Parcel[]=[]
  for(const {diameter,fraction,count,area} of particles){
    for(let i=0;i<count;i++){
      const u=(i+rng())/count-.5
      const rim=rng()>=spread
      const kick=c.kind==='scuff'
      const direction=rim?source.yaw+TAU*u:azimuth+u*((kick?.97:1.63)+.31*rng())
      const ax=Math.sin(direction),az=Math.cos(direction)
      // Support function of the actual 13 x 6 inch stadium-shaped sole.
      // Along the arcs the source is at the toe or heel plus the radius.
      const projection=ax*s+az*co
      const shift=.0889*clamp(projection*6,-1,1)
      const slip=rng()
      const x=initialX-c.dx*(1-slip)+s*shift+.077*ax
      const z=initialZ-c.dz*(1-slip)+co*shift+.077*az
      const lag=interval*slip
      const y=bed(x,z)+.001
      const bank=Math.atan(slopeX*ax+slopeZ*az)
      const elevation=clamp((30+12*(rng()-.5)-12*u*u)*DEG+bank,.105,1.08)
      const head=rng()<.72
      // ALSJ following 110:21:08. The sides of a kick come down
      // before the centre. Its front is narrower than in a footfall.
      const v=kick&&!rim?speed*(1-.95*u*u)*(.96+.08*rng()):
        speed*(head?.954+.108*rng():.32+.59*rng())*(rim&&spread>.3?.61:1)
      const horizontal=v*Math.cos(elevation)
      const weight=fraction/count
      momentum+=v*weight
      energy+=.5*v*v*weight
      result.push({x,y,z,vx:horizontal*ax,vy:v*Math.sin(elevation),vz:horizontal*az,lag,
        mass:weight,area,um:diameter})
    }
  }
  const mass=momentum&&energy?Math.min(available,impulse/momentum,work/energy):0
  f.mass=mass;f.kinetic=mass*energy;f.impulse=mass*momentum
  f.speed=speed;f.available=available
  for(const p of result){p.mass*=mass;p.area*=p.mass}
  return result
}
// Only the event parameters and contact bits go in a checkpoint. Restoring
// the same emission regenerates exactly the same launch states.
const clouds=new WeakMap<Fan,Parcel[]>()
export function cloud(f:Fan,bed:Bed=ground){
  let points=clouds.get(f)
  if(!points){points=sample(f,bed);clouds.set(f,points)}
  return points
}
export function release(mark:Print,x:number,z:number,bed:Bed=ground):Fan|undefined{
  const c=mark.contact
  if(!c||c.work<=0||c.normalImpulse+c.shearImpulse<=0)return
  const seed=Math.imul(Math.round(c.touch*1e4),340573)+mark.foot*9767+mark.crew*781
  const f:Fan={mark,x:x+mark.x,z:z+mark.z,seed,start:c.touch,kinetic:0,impulse:0,
    mass:0,speed:0,available:0,gone:Array(Math.ceil(parcels/32)).fill(0),remaining:0,queued:0,elapsed:0}
  cloud(f,bed)
  if(f.mass<1e-11)return
  f.remaining=f.mass;f.queued=f.mass
  return f
}
export const landed=(f:Fan,i:number)=>(f.gone[i>>>5]&(1<<(i&31)))!==0
export const atHeight=(p:Parcel,t:number)=>p.y+t*(p.vy-.5*MOON_G*t)

function trap(d:Dust,zone:number[],id:number,mass:number){
  d.transferred+=mass
  zone[id]+=mass
}
const index=(crew:number,k:number)=>2*crew+Number(k>0)
function disturb(s:State,d:Dust,mark:Print){
  mark.impression=++d.events
  const c=mark.contact
  if(!c)return // earlier saves lack the incoming velocity. Do not fabricate it.
  if(c.kind!=='launch'&&c.load>0){
    // Only a fraction of the top micron transfers from the tread. Dust
    // already on the boot can also rub off. Both rates are uncertain.
    const k=index(mark.crew,mark.foot)
    const lost=.002*d.boot[k]
    // A bending gaiter transfers embedded soil onto the lower garment.
    // The remainder of the dislodged layer returns to the ground.
    const cuff=lost*.29*clamp(Math.hypot(c.vx,c.vz))
    d.leg[k]+=cuff;d.settled+=lost-cuff;d.boot[k]-=lost
    trap(d,d.boot,k,bootArea*bulkDensity*.36e-6*clamp(c.sink/.008,.25,1.5))
  }
  const f=release(mark,s.descent.x,s.descent.z)
  if(!f)return
  d.emitted+=f.mass
  d.active.push(f)
  d.last={mass:f.mass,speed:f.speed,work:f.kinetic,impulse:f.impulse,area:f.mass*areaPerKg,time:f.start}
}

function stamp(d:Dust,type:'ring'|'blade'|'core',index:number,age:number){
  const scars=d.scars??={}
  const group=scars[type]??={}
  group[index]??=age
}

function tools(s:State,d:Dust){
  const a=s.astronaut
  if(a.staging)return
  // kg retained on contact. A 5 micrometre layer over 100 cm² is
  // 75 mg at the assumed packing density. Exposed areas are estimates.
  if(a.work===job.contingency){
    const t=scoopTime(a.workAt)
    while(d.cuts<sweepCenters.length&&t>sweepCenters[d.cuts]-.387){
      stamp(d,'ring',d.cuts,s.age)
      if(t<sweepCenters[d.cuts])break
      trap(d,d.tools,0,.000075)
      d.cuts++
    }
    if(!d.handled&&t>=17.83){
      const picked=d.tools[0]*.27
      d.tools[0]-=picked;d.glove[1]+=picked
      d.handled=true
    }
  }else if(a.work===job.bulk){
    const i=bulkStroke(a.workAt)
    if(sweepProgress(a.workAt,i)>0)stamp(d,'blade',i,s.age)
    const n=delivered(a.workAt)
    while(d.bulk<n){
      trap(d,d.tools,1,.00011)
      const carry=d.tools[1]*.07
      d.tools[1]-=carry
      d.glove[0]+=carry*.56;d.glove[1]+=carry*.24;d.tools[2]+=carry*.20
      d.bulk++
    }
  }else if(a.work===job.coreA||a.work===job.coreB){
    if(a.workAt>pressStart)stamp(d,'core',+(a.work===job.coreB),s.age)
    if(a.workAt<pullAt)return
    const bit=a.work===job.coreA?1:2
    if(!(d.cores&bit)){
      const tool=2+bit
      trap(d,d.tools,tool,.00023)
      const carry=d.tools[tool]*.14
      d.tools[tool]-=carry;d.glove[2]+=carry*.61;d.glove[3]+=carry*.39
      d.cores|=bit
    }
  }
}
function boundaries(s:State){
  const a=s.astronaut,d=s.descent
  const boots=[]
  for(let j=0;j<2;j++){
    const g=j?a.partnerFeet:a.feet
    if(j&&(a.pilotAt<0||s.age<a.pilotAt))continue
    const planned=plantedFeet(a,j===1,true)
    for(let i=0;i<2;i++){
      const foot=planned?.[i]??g?.pads[i].sole
      if(!foot)continue
      const x=foot.x+d.x,z=foot.z+d.z
      const y=bootContact(s,foot,i,planned?undefined:g??undefined,j?0:a.h).elements[13]
      boots.push({id:2*j+i,x,y,z,cos:Math.cos(foot.yaw),sin:Math.sin(foot.yaw)})
    }
  }
  return boots
}

function intercept(d:Dust,boots:ReturnType<typeof boundaries>,pads:Dish[],
    f:Fan,p:Parcel,t:number,x:number,y:number,z:number){
  // Capture a fraction of a representative parcel on the actual moving
  // boot or the front of the shin. Unretained material falls at its foot.
  for(const b of boots){
    const h=y-b.y
    if(h<0||h>.63||t<.09&&index(f.mark.crew,f.mark.foot)===b.id)continue
    const dx=x-b.x,dz=z-b.z
    const u=b.cos*dx-b.sin*dz
    const v=b.sin*dx+b.cos*dz
    if(h<=.216?u*u+Math.max(0,Math.abs(v-.05)-.0889)**2<.0762**2:u*u+v*v<.104**2){
      const zone=h<=.216?d.boot:d.leg
      const sticking=p.um<90?.51:.11
      zone[b.id]+=p.mass*sticking
      d.settled+=p.mass*(1-sticking)
      return true
    }
  }
  // Catch grains against the four low dishes using the footpad profile.
  for(let k=0;k<pads.length;k++)if(padHit(pads[k],x,y,z)){
    const stuck=p.mass*(p.um<90?.58:.16)
    d.pads[k]+=stuck;d.settled+=p.mass-stuck
    return true
  }
  return false
}
/** Called from the fixed physics step even during replay. Camera position,
 * picture resolution and refresh rate do not participate in deposition. */
export function advanceSoil(s:State){
  const a=s.astronaut,d=a.soil??=cleanSoil()
  let j=a.prints.length
  while(j&&a.prints[j-1].impression===undefined)j--
  for(;j<a.prints.length;j++)disturb(s,d,a.prints[j])
  tools(s,d)
  if(!d.active.length)return
  const boots=boundaries(s),surface=lunarSurface()
  let pads=dishes.get(s.descent)
  if(!pads){pads=footprints(s.descent);dishes.set(s.descent,pads)}
  for(let k=d.active.length-1;k>=0;k--){
    const f=d.active[k],points=cloud(f)
    f.queued=0
    for(let i=0;i<points.length;i++){
      if(landed(f,i))continue
      const p=points[i],t=s.age-f.start-p.lag
      if(t<=0){f.queued+=p.mass;continue}
      // Some gaits know the final contact a few ticks after the toe
      // touches. Subdivide the first interval as well as time skips.
      const from=Math.max(0,Math.min(t,f.elapsed-p.lag))
      const steps=Math.max(1,Math.ceil((t-from)*120-1e-7))
      for(let n=1;n<=steps;n++){
        const u=from+(t-from)*n/steps
        const x=p.x+u*p.vx,z=p.z+u*p.vz,y=atHeight(p,u)
        if(y<=surface.height(x,z))d.settled+=p.mass
        else if(!intercept(d,boots,pads,f,p,u,x,y,z))continue
        f.remaining-=p.mass
        f.gone[i>>>5]|=1<<(i&31)
        break
      }
    }
    f.elapsed=Math.max(0,s.age-f.start)
    if(f.remaining<1e-13)d.active.splice(k,1)
  }
}
