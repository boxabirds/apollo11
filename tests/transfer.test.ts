import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {angle,DEG} from '../src/flight/math.ts'
import {neutral,type State,type Phase} from '../src/flight/state.ts'
import {GET,LB,toOrbit,relative,transfer,propagate,type VectorState} from '../src/flight/transfer.ts'
import {moonAt,sunAt,magnitude,dot,velocity,type XYZ} from '../src/flight/ephemeris.ts'
import {ejection} from '../src/flight/guidance.ts'
import {migrateTransfer} from '../src/flight/transferSave.ts'
import {greenwich,earthFix,lunarFix,earthTarget,lunarTarget} from '../src/flight/transferFrame.ts'
import {MOON,speed} from '../src/flight/dynamics.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Quaternion} from 'three'
import {transferView} from '../src/world/celestial.ts'
import {earthPhotoAt} from '../src/flight/journey.ts'
import {ships,serviceAttitude} from '../src/world/vehicles.ts'

const raw=readFileSync('public/assets/world/tranquility.bin')
setTerrain(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer)
const near=(x:number,y:number,eps:number)=>assert(Math.abs(x-y)<=eps,`${x} vs ${y} ± ${eps}`)
const snapshots=new Map<Phase,State>()
function flight(p:Phase){
  if(!snapshots.has(p))snapshots.set(p,Mission.start(p,'easy','nz').s)
  const m=new Mission('easy')
  m.s=structuredClone(snapshots.get(p)!)
  return m
}
const xyz=['x','y','z'] as const
const ft=.3048

test('both Horizons ephemerides retain geometric range, speed and the derivative at each knot',()=>{
  // Unrotated JPL ecliptic J2000 rows, 16 July 1969 12:00 UT, km and km/s.
  for(const [ephemeris,pos,vel] of [
    [moonAt,[-285620.6485454423,284916.7574215768,22064.83777373137],[-.6750140055758271,-.7017073024965705,-.06915725664193859]],
    [sunAt,[-62313846.03577258,138696039.9638574,9304.091419130564],[-26.69503327786716,-12.10671710150841,-.001793594615327798]]
  ] as const){
    const p=ephemeris(-5520)
    near(magnitude(p),1000*Math.hypot(...pos),.001)
    near(magnitude(velocity(p)),1000*Math.hypot(...vel),1e-8)
    for(let t=5280;t<GET.entry;t+=10800){
      const before=ephemeris(t-1),after=ephemeris(t+1),v=velocity(ephemeris(t))
      for(const k of xyz)near((after[k]-before[k])/2,v[k],.00005)
    }
  }
  const moon=moonAt(GET.loi)
  near(magnitude(moon)/1000,394473.74,.01)
  near(moon.z/1000,16269.31,.01)
  assert(moonAt(0).z>130e6&&moonAt(GET.entry).z<0)
})

// Derive gravity from the gradient of a scalar potential, independently
// of the Cartesian equations in the flight integrator.
function potential(p:XYZ,t:number){
  const r=magnitude(p),P2=(3*(p.z/r)**2-1)/2
  let phi=-3.986004418e14/r*(1-.00108262668*(6378137/r)**2*P2)
  for(const [q,mu] of [[moonAt(t),4.902800118e12],[sunAt(t),1.32712440018e20]] as const){
    const distance=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)
    phi+=mu*(dot(q,p)/magnitude(q)**3-1/distance)
  }
  return phi
}
test('three-axis ECI acceleration agrees with J₂ and both differential gravity potentials',()=>{
  for(const [x,y,z,t] of [[-4e6,4.9e6,2e6,11000],[12e7,-12e7,7e7,134000],[-20e7,17e7,-9e7,600000]]){
    const a={x,y,z,vx:0,vy:0,vz:0},b={...a}
    transfer(a,t,.01)
    transfer(b,t,-.01)
    const accel=velocity(relative(a,b))
    for(const k of xyz){
      const h=1200
      const u=(step:number)=>potential({x,y,z,[k]:({x,y,z})[k]+step*h},t)
      near(accel[k]/.02,(u(2)-8*u(1)+8*u(-1)-u(-2))/(12*h),1e-9)
    }
  }
})
test('ejection, clearance, outbound correction and lunar capture spend the fitted fuel once',()=>{
  const m=flight('extract'),s=m.s
  m.expedite()
  const before={...s.path!}
  m.act()
  const spring=relative(s.path!,before)
  near(magnitude(spring),0,1e-8)
  near(magnitude(velocity(spring))/ft,.7,1e-8)
  for(const k of xyz)near(velocity(spring)[k],ejection[k],1e-9)
  near(s.telemetry.mass/LB,96719.9,.05)
  m.proceed()
  m.step(GET.clearance-s.time)
  const sps=s.sps
  const clear=s.path!.pulse!
  near(magnitude(clear)/ft,19.7,.001)
  near(clear.span,2.9,1e-6)
  m.step(clear.span/2)
  assert(s.telemetry.thrust>0)
  near((sps-s.sps)/LB,101.23,.03)
  m.step(clear.span/2)
  assert(!s.path!.pulse)
  near(s.telemetry.mass/LB,96517.56,.05)
  m.expedite()
  near(s.telemetry.mass/LB,96418.2,.05)
  near(s.time,GET.outboundFix,.0001)
  near(s.mcc/ft,20.9,.005)
  near(s.path!.pulse!.span,3.1,.001)
  m.step(s.path!.pulse!.span)
  near(s.telemetry.mass/LB,96204.2,.05)
  m.expedite()
  near(s.telemetry.mass/LB,96061.6,.05)
  near((s.orbit.r-MOON.radius)/1852,86.7,.05)
  near(speed(s.orbit)/ft,8250,1)
  m.proceed()
  near(s.burn!.duration,357.53,.005)
  m.expedite()
  near(s.telemetry.mass/LB,72037.6,.05)
  m.proceed()
  m.expedite()
  near(s.telemetry.mass/LB,72019.9,.05)
  near(s.burn!.duration,16.88,.005)
  m.expedite()
  near(s.telemetry.mass/LB,70905.9,.05)
})

for(const phase of ['outward','inward'] as const){
  const out=phase==='outward'
  test(phase+' trajectory and integrated pulse converge at the three-dimensional target',()=>{
    const m=flight(phase),s=m.s
    m.proceed()
    m.expedite()
    const t=out?GET.loi:GET.entry
    const replay=(step:number)=>propagate({...s.path!},s.time,t,step)
    const goal=out?lunarTarget:earthTarget,p=replay(240),ref=replay(6)
    assert(!p.pulse)
    near(Math.hypot(p.x-goal.x,p.y-goal.y,p.z-goal.z),0,.0001)
    near(magnitude(relative(p,ref)),0,.025)
    near(magnitude(velocity(relative(p,ref))),0,.00005)
    if(out){
      const {lon,lat}=lunarFix(p,t)
      near(lon/DEG,-169.58,.001)
      near(lat/DEG,-1.57,.001)
    }else{
      const {lon,lat,hdg,h}=earthFix(p,t)
      near(lon/DEG,171.96,.005)
      near(lat/DEG,-3.19,.005)
      near(hdg/DEG,50.18,.005)
      near(h,121920,.01)
    }
    const o=toOrbit(p)
    near(speed(o),magnitude(velocity(p)),1e-8)
  })

  test(phase+' firing axis follows the real command, including the out-of-plane component',()=>{
    const m=flight(phase),s=m.s
    m.proceed()
    for(const instant of out?[GET.clearance,GET.outboundFix]:[GET.inboundFix]){
      m.step(instant-s.time)
      const v=s.path!.pulse!
      m.step(v.span*.5)
      const {lat,lon,hdg}=earthFix(s.path!,s.time)
      const a=angle(lon+greenwich(s.time))
      const east=V(-Math.sin(a),Math.cos(a),0)
      const up=V(Math.cos(a)*Math.cos(lat),Math.sin(a)*Math.cos(lat),Math.sin(lat))
      const north=up.clone().cross(east)
      const along=north.multiplyScalar(Math.cos(hdg)).addScaledVector(east,Math.sin(hdg))
      const right=along.clone().cross(up)
      const c=V(v.x,v.y,v.z).normalize()
      const command=V(c.dot(along),c.dot(up),c.dot(right))
      near(command.angleTo(V(0,out?1:-1,0).transformDirection(ships(s).cm)),0,1e-7)
      assert(s.telemetry.thrust>0&&s.telemetry.count===(out?1:4))
    }
  })

  test(phase+' manual pitch changes the required correction without retiming the target',()=>{
    const solve=(x:number)=>{
      const p=out?'tli':'depart'
      const m=flight(p),s=m.s
      while(s.phase===p&&!s.failure)m.step(1/60,{...neutral(),x})
      for(let k=0;k<14&&s.phase!==phase&&!s.failure;k++){
        if(s.hold||!s.running)m.act()
        else m.expedite()
      }
      assert.equal(s.phase,phase)
      if(x>0)m.step(m.pending-10)
      m.proceed();m.expedite();m.expedite()
      assert.equal(s.failure,'')
      near(s.time,out?GET.loi:GET.sm,.001)
      return s.mcc
    }
    const a=solve(-.6),b=solve(.6)
    assert(Math.abs(a-b)>1)
  })
}

test('legacy planar checkpoints restore guidance without losing the flag, previous work or docking controls',()=>{
  for(const phase of ['tli','separate','transpose','extract','outward','loi','capture','depart','inward','service','orient'] as const){
    const m=flight(phase),s=m.s
    if(phase==='outward'||phase==='inward'){
      m.proceed();m.expedite();m.step(1.5)
    }else if(phase==='tli'||phase==='capture'||phase==='depart'){
      for(let n=0;n<180;n++)m.step(1/60)
    }
    const active=structuredClone(s)
    migrateTransfer(active,()=>{throw Error('current checkpoint replayed')})
    assert.deepEqual(active,s)
    const legacy=structuredClone(s)
    if(legacy.path){
      const path=legacy.path as Partial<VectorState>
      delete path.z;delete path.vz;delete path.pulse
      path.x=0
    }else if(phase==='tli')legacy.target=10203.27
    else if(phase==='loi')legacy.orbit.r=MOON.radius+159892
    else if(legacy.burn)delete legacy.burn.yaw
    legacy.docking.x=.091
    legacy.flags.push('performed')
    migrateTransfer(legacy,p=>flight(p))
    assert.equal(legacy.phase,phase)
    assert.equal(legacy.flag,'nz')
    assert.equal(legacy.docking.x,.091)
    assert(legacy.flags.includes('performed'))
    near(legacy.time,s.time,.001)
    near(legacy.orbit.r,s.orbit.r,.02)
    if(legacy.path&&s.path){
      near(magnitude(relative(legacy.path,s.path)),0,.03)
      near(magnitude(velocity(relative(legacy.path,s.path))),0,.0001)
      assert.equal(Boolean(legacy.path.pulse),Boolean(s.path.pulse))
    }
    if(phase==='outward'||phase==='inward'){
      const restored=new Mission('easy')
      restored.s=legacy
      restored.expedite()
      m.expedite()
      near(legacy.sps,s.sps,.001)
      near(legacy.smRcs,s.smRcs,.001)
      near(legacy.orbit.r,s.orbit.r,.01)
      assert.equal(legacy.phase,s.phase)
    }
  }
})

for(const phase of ['outward','inward'] as const){
  const out=phase==='outward'
  test(phase+' stabilises the side window, then rolls around the ecliptic pole',()=>{
    const m=flight(phase),s=m.s,f=new Frame(new Map())
    m.proceed()
    const start=out?5*3600+360:136*3600+17*60,end=out?10*3600+43*60:137*3600+4*60
    const pose=(t:number)=>{
      m.step(t-s.time)
      f.reset();transferView(f,s)
      const b=f.basis!,g=greenwich(s.time)
      // Recover inertial y from the rendered Earth, using daily rotation.
      const y=V().fromArray(b).multiplyScalar(Math.sin(g)).addScaledVector(V().fromArray(b,3),Math.cos(g))
      const z=V().fromArray(b,6),eps=23.44326*DEG
      const axis=z.clone().multiplyScalar(Math.cos(eps)).addScaledVector(y,-Math.sin(eps))
      const {cm}=ships(s)
      near(axis.dot(V(0,1,0).transformDirection(cm)),out?1:-1,1e-9)
      const right=V(1,0,0).transformDirection(cm)
      const ray=(out?f.earth:f.moon).clone().transformDirection(cm.clone().invert())
      return {ray,reference:V(right.dot(y.clone().cross(z)),right.dot(y),right.dot(z))}
    }
    const first=pose(start)
    for(let i=1;i<=16;i++){
      const {ray,reference}=pose(start+(end-start)*i/16)
      assert(ray.x<-.98,phase+' side port at '+s.time)
      near(reference.angleTo(first.reference),0,5e-8)
    }
    const roll=out?earthPhotoAt:139*3600
    const moving=pose(roll)
    if(out)assert(moving.ray.x<-.999,'The photo must fit through the side window')
    near(moving.reference.angleTo(pose(roll+60).reference)/DEG,18,.12)
  })

  test(phase+' roll and coast slews stay continuous across commands and frame changes',()=>{
    const m=flight(phase),s=m.s
    m.proceed()
    let prev=new Quaternion().setFromRotationMatrix(ships(s).cm)
    while(s.phase===phase&&!s.failure){
      m.step(4)
      const q=new Quaternion().setFromRotationMatrix(m.s.phase==='service'?serviceAttitude(s):ships(s).cm)
      assert(q.angleTo(prev)/DEG<4*.36,'attitude jump at '+s.time)
      prev=q
    }
    assert.equal(s.failure,'')
  })
}
