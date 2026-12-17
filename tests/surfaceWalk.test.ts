import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {lunarSurface,rockField,type Stone} from '../src/flight/rocks.ts'
import {suitRadius,landingRise,barrier} from '../src/flight/surfaceWalk.ts'
import {discContact,sweepDisc} from '../src/flight/surfaceSweep.ts'
import {walk,objective} from '../src/flight/eva.ts'
import {stance} from '../src/flight/steps.ts'
import {freshGame,neutral,type State} from '../src/flight/state.ts'
import {packSave,unpackSave} from '../src/flight/snapshot.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {lead,assistant} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {footing,supportLimit} from '../src/flight/soleSupport.ts'
import {tasks,job} from '../src/flight/fieldwork.ts'
import {hull,SightMesh} from './sight-line.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const boot=hull(SightMesh.read('boot'))
const meshes=new Map(['basalt','breccia','scoria'].map(k=>[k,SightMesh.read(k)]))
// The nearest stones of the right build: a 50 cm face to stop at, a broad
// crest about 35 cm up to stand on, and a split boulder to walk round.
const stone=(low:number,high:number,radius:number)=>rockField().filter(s=>s.top-s.bed>=low&&s.top-s.bed<high&&s.radius>radius)
  .sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0]
const outcrop=stone(.46,.6,.5)
const crest=stone(.32,.36,.6)
const split=stone(.39,.46,.2)
const near=(a:number,b:number,e=.000002)=>assert(Math.abs(a-b)<e,a+' vs '+b)
const run={...neutral(),z:-1,turn:0,run:true}
function start(x:number,z:number,heading=0){
  const s=freshGame('easy','us'),a=s.astronaut
  Object.assign(s,{age:420,phase:'eva',running:true})
  Object.assign(s.descent,{x:0,z:0})
  Object.assign(a,{x,z,heading,ladder:1})
  a.feet=stance({x,z,yaw:heading})
  return s
}
function tick(s:State,dt:number,i=neutral()){
  s.age+=dt
  walk(s,i,dt,()=>{})
}
// Start on a normal to a real face. No hard-coded contact point.
function approach(b:Stone,distance:number,angle=.2){
  const u=2*Math.sin(angle),v=2*Math.cos(angle)
  const d=sweepDisc(lunarSurface(),b.x+u,b.z+v,-u,-v,suitRadius,q=>q===b,false)
  const x=b.x+u+d.x,z=b.z+v+d.z
  const {nx,nz}=discContact(b,x,z,suitRadius)
  return start(x+nx*distance,z+nz*distance,Math.atan2(-nx,-nz))
}

function clear(s:State,b:Stone,pilot=false){
  const p=pilot?assistant(s)!:lead(s)
  const rig=solvePose(p.frame,p.pose,s.age)
  for(const {sole,ankle,leg} of rig.limbs){
    near(ankle.distanceTo(leg.end),0,.0001)
    assert(sole.elements[13]>=supportLimit(sole)-1e-9)
    boot.clear(meshes.get(b.kind)!,sole.clone().invert().multiply(b.matrix))
  }
}

test('a running commander stops at the face without jitter and can back away at 30, 60 and 120 Hz',()=>{
  for(const hz of [30,60,120]){
    const s=approach(outcrop,1.21),a=s.astronaut
    for(let i=0;i<4*hz;i++){
      tick(s,1/hz,run)
      const gap=discContact(outcrop,a.x,a.z,suitRadius).gap
      assert(gap>=-1e-8)
      if(i>2*hz){near(gap,0);near(Math.hypot(a.dx,a.dz),0)}
      if(i%3===0)clear(s,outcrop)
    }
    assert(a.feet?.pads.every(p=>!p.moving))
    for(let i=0;i<hz;i++)tick(s,1/hz,{...run,z:1})
    assert(discContact(outcrop,a.x,a.z,suitRadius).gap>.3)
  }
})

test('both automatic routes take a clear detour around the same real face',()=>{
  const b=outcrop,t=tasks[0],h=Math.atan2(b.x-t.x,b.z-t.z)
  const s=start(b.x+2.42*Math.sin(h),b.z+2.42*Math.cos(h),h+Math.PI),a=s.astronaut
  a.move=true
  for(let i=0;i<75*60&&a.move;i++){
    tick(s,1/60)
    assert(discContact(b,a.x,a.z,suitRadius).gap>0)
  }
  assert(objective(s).ready)
  const buddy=start(b.x+2.78-2.02,b.z+1.25),p=buddy.astronaut
  Object.assign(p,{done:job.station,pilotAt:20,partnerX:b.x-2.6,partnerZ:b.z,partnerAngle:Math.PI/2})
  for(let i=0;i<15*60;i++){
    const x=p.partnerX,z=p.partnerZ
    tick(buddy,1/60)
    assert(discContact(b,p.partnerX,p.partnerZ,suitRadius).gap>0)
    assert(Math.hypot(x-p.partnerX,z-p.partnerZ)*60<1.36)
    if(i%12===0)clear(buddy,b,true)
  }
  assert(Math.hypot(p.partnerX-b.x-2.78,p.partnerZ-b.z)<.15)
})

test('a jump onto the 35 cm crest stays ballistic in world Y, reloads exactly and stamps no buried tracks',()=>{
  const b=crest
  for(const hz of [30,60,120]){
    // A longer run-up, since a lope takes a few hops to gather speed. The
    // survey under this stone turned with the site frame, so the run-up
    // that lands on the crown moved from 3.02 m to the middle of 3.1–3.3 m.
    // The lope now tops out at Apollo 11's 1.04 m/s, not 1.4, so the jump
    // carries less far: the crown is reached from 2.3–2.45 m.
    const s=approach(b,2.35),a=s.astronaut,dt=1/hz
    let descending=false,landed=false,first=false,contacts=0
    let resume:State|undefined
    for(let i=0;i<6*hz;i++){
      const h=ground(a.x,a.z)+(a.feet?.relief??0)+a.h
      const vy=a.dy
      const input={...run,z:descending?0:-1,jump:i===Math.round(hz*1.75)}
      tick(s,dt,input)
      if(resume)tick(resume,dt,input)
      if(a.dy<0)descending=true
      if(a.h&&vy){
        near(ground(a.x,a.z)+(a.feet?.relief??0)+a.h,h+vy*dt-.5*MOON_G*dt*dt,1e-8)
        near(a.dy,vy-MOON_G*dt,1e-8)
      }
      if(descending&&a.h&&(a.feet?.relief??0)>.01&&!resume)
        resume=unpackSave(JSON.parse(JSON.stringify(packSave({s,checkpoint:s})))).s
      if(descending&&!a.h&&!landed){
        const actual=landingRise(s.descent,{x:a.x,z:a.z,yaw:a.heading})
        near(a.feet!.relief??0,actual)
        assert(actual>.22)
        assert(!a.prints.some(p=>p.contact?.kind==='landing'))
        landed=true
      }
      if(a.h)first=true
      if(!a.h&&first&&(a.feet?.relief??0)>.08)contacts++
      if(i%4===0)clear(s,b)
    }
    assert(landed&&contacts>hz*.21&&resume)
    assert.equal(JSON.stringify(resume.astronaut),JSON.stringify(a))
    for(const p of a.prints)assert.equal(footing(s.descent,p).solidRise,0)
  }
})

test('the same ballistic arc cannot pass through the taller face',()=>{
  const s=approach(outcrop,1.961),a=s.astronaut
  for(let i=0;i<250;i++){
    tick(s,1/60,{...run,jump:i===47})
    assert(discContact(outcrop,a.x,a.z,suitRadius).gap>=-1e-8)
    if(i%3===0)clear(s,outcrop)
  }
  assert.equal(a.jumps,1)
  assert.equal(a.h,0)
})


test('the assisted route commits to the side of a cluster through the entire turn',()=>{
  const b=split,t=tasks[0]
  const theta=Math.atan2(b.x-t.x,b.z-t.z)
  const x=b.x+(b.radius+2.15)*Math.sin(theta),z=b.z+(b.radius+2.15)*Math.cos(theta)
  const s=start(x,z,theta+Math.PI),a=s.astronaut
  a.move=true
  for(let i=0;i<32*30&&a.move;i++){
    tick(s,1/30)
    for(const o of lunarSurface().nearby(a.x,a.z)){
      if(barrier(o))assert(discContact(o,a.x,a.z,suitRadius).gap>=-1e-7)
    }
  }
  assert(objective(s).ready)
})

test('standing on a hard crest and jumping straight up never produces phantom regolith impressions',()=>{
  const b=crest,s=start(b.x,b.z),a=s.astronaut
  for(let i=0;i<100;i++)tick(s,1/60)
  const y=ground(b.x,b.z)+(a.feet?.relief??0)
  assert(y-b.bed>.27)
  let peak=-1
  for(let i=0;i<194;i++){
    tick(s,1/60,{...neutral(),jump:i===1})
    const elevation=ground(b.x,b.z)+(a.feet?.relief??0)+a.h
    peak=Math.max(peak,elevation-y)
    if(i%7===0)clear(s,b)
  }
  near(peak,1.23**2/(2*MOON_G),.0002)
  near(ground(b.x,b.z)+(a.feet?.relief??0),y)
  assert.equal(a.prints.length,0)
})

