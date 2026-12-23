import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission,flightStep} from '../src/flight/mission.ts'
import {attitudeOf,drogueMass,hangAngle,hangStep,lineTo,openness,reachOf,rig,type Hang} from '../src/flight/hang.ts'
import {cloth,fullSpan,mainRadius,poleLength,spring} from '../src/flight/cluster.ts'
import {recoveryYaw,riserState,toePitch} from '../src/flight/flotation.ts'
import {DEG,G0,angle} from '../src/flight/math.ts'
import {returnPose} from '../src/world/reentry.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {World} from '../src/world/world.ts'
import {drogueArea,recoveryAir} from '../src/flight/entryMotion.ts'
import type {State} from '../src/flight/state.ts'

function scene(){
  if(!globalThis.GPUBufferUsage)Object.assign(globalThis,{GPUBufferUsage:{INDEX:16,VERTEX:32,COPY_DST:8}})
  const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})}
  return {world:new World(device as unknown as GPUDevice),frame:new Frame(new Map())}
}
const still={x:0,y:0,z:0} as Parameters<Mission["advance"]>[1]
const heavy=(h:Hang)=>h.chutes.map(c=>c.tension)
const gap=(h:Hang,i:number,j:number)=>{const a=h.chutes[i],b=h.chutes[j];return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)}
const opened=20 // s after the mains were fired: all three are full
const nearWater=2 // m, where the state before contact is kept
/** One descent at the flight's own step, from the drogues to the water. */
const flight=(()=>{
  const s=Mission.start('drogue','easy'),frames:{p:string,t:number,h:number,mass:number,hang:Hang}[]=[]
  let before!:State,mains!:State
  const phase=():string=>s.s.phase
  while((phase()==='drogue'||phase()==='mains')&&!s.s.failure){
    if(!mains&&s.s.heat.mains>=opened)mains=structuredClone(s.s)
    if(s.s.heat.nav.h<nearWater)before=structuredClone(s.s)
    s.step(flightStep(s.s))
    const e=s.s.heat
    if(phase()!=='splash')frames.push({p:s.s.phase,t:e.mains>=0?e.mains:e.drogue,h:e.nav.h,mass:e.mass,hang:structuredClone(e.hang!)})
  }
  return {frames,before,mains,end:s}
})()
const steady=flight.frames.filter(f=>f.p==='mains'&&f.t>40)
const mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length

test('the capsule hangs where its weight puts it, near the documented 27.5 degrees',()=>{
  const pitch=steady.map(f=>attitudeOf(f.hang).pitch)
  assert(Math.abs(mean(pitch)-hangAngle)<1*DEG,`${mean(pitch)/DEG}`)
  assert(Math.abs(hangAngle-toePitch)<1*DEG)
  for(const f of steady){
    const a=attitudeOf(f.hang)
    assert(Math.hypot(a.pitch-hangAngle,a.roll)<6*DEG,`${f.t} s: ${a.pitch/DEG}, ${a.roll/DEG}`)
  }
})
test('the lines carry the weight, and the pull of each is what its stretch gives',()=>{
  const pull=steady.map(f=>f.hang.chutes.reduce((s,_,i)=>{const l=lineTo(f.hang,i);return s+f.hang.chutes[i].tension*l.y/Math.hypot(l.x,l.y,l.z)},0)/((f.mass-3*cloth)*G0))
  // The hull's own drag holds up the small rest.
  assert(mean(pull)>.96&&mean(pull)<1.01,`${mean(pull)} of the weight`)
  for(const f of steady)for(const [i,c] of f.hang.chutes.entries()){
    const l=lineTo(f.hang,i),stretch=Math.hypot(l.x,l.y,l.z)-reachOf(true,1)+fullSpan-poleLength
    assert(stretch>0&&stretch<1.2,`line ${i} at ${f.t} s is ${stretch} m longer than slack`)
    assert(Math.abs(c.tension-spring*stretch)<.35*c.tension+500)
  }
})
test('the canopies press on each other, part and come back, and never cross',()=>{
  let nearest=Infinity,widest=0,touches=0,was=false
  for(const f of steady)for(const [i,j] of [[0,1],[1,2],[0,2]]){
    const d=gap(f.hang,i,j)
    nearest=Math.min(nearest,d);widest=Math.max(widest,d)
    if(i===0&&j===1){const on=d<2*mainRadius;if(on&&!was)touches++;was=on}
  }
  assert(nearest>1.5*mainRadius,`${nearest} m`)
  assert(widest>2*mainRadius&&widest<2.6*mainRadius,`${widest} m`)
  assert(touches>=5,`${touches} meetings`)
})
test('nothing jumps: every change of speed is one that the forces can make',()=>{
  const g=(p:string,t:number)=>p==='mains'&&t>8?6*G0:80*G0
  for(let k=1;k<flight.frames.length;k++){
    const a=flight.frames[k-1],b=flight.frames[k],dt=b.t-a.t
    if(b.p!==a.p||dt<=0||b.p==='mains'&&b.t<1.7||b.p==='drogue'&&b.t<.75)continue
    for(let i=0;i<b.hang.chutes.length;i++){
      const c=a.hang.chutes[i],d=b.hang.chutes[i]
      const v=Math.hypot(d.vx-c.vx,d.vy-c.vy,d.vz-c.vz)/dt
      assert(v<g(b.p,b.t),`canopy ${i} at ${b.p} ${b.t} s: ${v/G0} g`)
    }
    const turn=Math.hypot(...b.hang.w.map((w,i)=>w-a.hang.w[i]))/dt
    assert(turn<12,`the hull at ${b.p} ${b.t} s: ${turn} rad/s2`)
  }
})
test('the picture stays calm: no fast turning once the canopies are open',()=>{
  const fastest=(f:typeof flight.frames)=>Math.max(...f.map(x=>Math.hypot(...x.hang.w)))
  assert(fastest(steady)<6*DEG,`${fastest(steady)/DEG} degrees a second`)
  assert(fastest(flight.frames)<80*DEG,`${fastest(flight.frames)/DEG} degrees a second`)
})
test('the water takes over the attitude, the swing and the canopies without a jump',()=>{
  const last=flight.before,b=flight.end.s.sea,h=flight.frames.at(-1)!.hang
  assert.equal(flight.end.s.phase,'splash')
  const a=returnPose(last,0),c=returnPose(flight.end.s,0)
  for(let i=0;i<16;i++)if(i<12)assert(Math.abs(a.cm.elements[i]-c.cm.elements[i])<.01)
  assert(Math.hypot(a.x-c.x,a.z-c.z)<.3&&Math.abs(a.y-c.y)<.05)
  const now=attitudeOf(flight.end.s.heat.hang!)
  assert.deepEqual([b.pitch,b.roll,b.yaw,b.spin,b.rollRate],[now.pitch,now.roll,now.yaw,now.spin,now.rollRate])
  assert(Math.abs(b.pitch-toePitch)<6*DEG&&Math.abs(b.roll)<6*DEG)
  const {anchor}=riserState(b)
  for(const [i,p] of b.mains.entries()){
    const l=lineTo(h,i)
    assert(Math.hypot(p.x-anchor.x-l.x,p.y-anchor.y-l.y,p.z-anchor.z-l.z)<.2,`canopy ${i}`)
    assert(Math.abs(p.tension-heavy(h)[i])<900)
  }
})
test('a saved flight goes on exactly, and an old save without a swing hangs still',()=>{
  const saved=flight.mains.heat
  const one=structuredClone(saved),two=JSON.parse(JSON.stringify(saved)),old=structuredClone(saved)
  for(let i=0;i<120;i++){hangStep(one,1/60);hangStep(two,1/60)}
  assert.deepEqual(JSON.parse(JSON.stringify(one.hang)),two.hang)
  old.hang=undefined
  rig(old)
  for(let i=0;i<600;i++){
    hangStep(old,1/60)
    const a=attitudeOf(old.hang!)
    assert(Math.hypot(a.pitch-hangAngle,a.roll)<4*DEG,`${i}: ${a.pitch/DEG}`)
    assert(Math.hypot(...old.hang!.w)<5*DEG)
  }
})
test('fast time does not make the capsule flicker, and stays level when it ends',()=>{
  const pace=65,s=structuredClone(flight.mains.heat)
  let q=s.hang!.q.slice(),c=structuredClone(s.hang!.chutes)
  for(let frame=0;frame<240;frame++){
    // One picture of a sixtieth of a second at 65 times life, then back to life.
    const steps=frame<120?pace:1
    for(let i=0;i<steps;i++)hangStep(s,1/60,steps)
    const h=s.hang!,dot=Math.abs(h.q.reduce((x,y,i)=>x+y*q[i],0)),turn=2*Math.acos(Math.min(1,dot))
    assert(turn<.12*DEG,`picture ${frame} turned by ${turn/DEG} degrees`)
    h.chutes.forEach((p,i)=>assert(Math.hypot(p.x-c[i].x,p.y-c[i].y,p.z-c[i].z)<.1,`canopy ${i}, picture ${frame}`))
    q=h.q.slice();c=structuredClone(h.chutes)
  }
})
test('reefed canopies trail close together and spread as they open',()=>{
  const at=(t:number)=>flight.frames.find(f=>f.p==='mains'&&f.t>=t)!.hang
  const width=(h:Hang)=>(gap(h,0,1)+gap(h,1,2)+gap(h,0,2))/3
  assert(openness(true,5)<.4)
  assert(width(at(6))<width(at(10))&&width(at(10))<width(at(30)))
})
test('a flight saved before the capsule could swing still draws, in the air and in the water',()=>{
  const {world,frame}=scene(),draw=(s:State)=>{frame.reset();world.reset();world.draw(frame,s,1.78,s.age)}
  for(const saved of [flight.mains,flight.end.s]){
    const s=structuredClone(saved)
    s.heat.hang=undefined
    draw(s)
    // Old checkpoints from the water also know nothing of their canopies.
    if(s.phase==='splash'){s.heat.hang=undefined;s.sea.mains=[];draw(s)}
    assert(frame.names.length>0)
  }
})
test('at 60 and at 144 pictures a second the capsule moves evenly and ends alike',()=>{
  const ends:Hang[]=[]
  for(const rate of [60,144]){
    const m=new Mission('easy')
    m.s=structuredClone(flight.mains);m.s.running=true;m.rate=1
    let q=m.s.heat.hang!.q.slice(),most=0
    for(let k=0;k<rate*20;k++){
      m.advance(1/rate,still)
      const now=m.s.heat.hang!.q,dot=Math.abs(now.reduce((x,y,i)=>x+y*q[i],0))
      most=Math.max(most,2*Math.acos(Math.min(1,dot)));q=now.slice()
    }
    assert(most<.12*DEG,`${rate} Hz: ${most/DEG} degrees in one picture`)
    ends.push(m.s.heat.hang!)
  }
  const [a,b]=ends.map(attitudeOf)
  assert(Math.hypot(a.pitch-b.pitch,a.roll-b.roll,a.yaw-b.yaw)<.2*DEG)
})
test('reefed canopies trail side by side, less than half their own width apart',()=>{
  for(const f of flight.frames)if(f.p==='mains'&&f.t>5&&f.t<7){
    const wide=2*mainRadius*openness(true,f.t-.166)
    for(const [i,j] of [[0,1],[1,2],[0,2]])assert(gap(f.hang,i,j)<1.5*wide,`${f.t} s: ${gap(f.hang,i,j)} m for a width of ${wide}`)
  }
})

const released=()=>flight.frames.filter(f=>f.p==='mains'&&f.hang.cut.length)
test('the released drogues start where they hung, and then fall by drag, weight and wind',()=>{
  const last=flight.frames.filter(f=>f.p==='drogue').at(-1)!.hang,first=released()[0].hang
  first.cut.forEach((d,i)=>{
    const c=last.chutes[i]
    assert(Math.hypot(d.top[0]-c.x,d.top[1]-c.y,d.top[2]-c.z)<.5,'no jump in place')
    const l=lineTo(last,i)
    assert(Math.hypot(d.top[0]-d.end[0]-l.x,d.top[1]-d.end[1]-l.y,d.top[2]-d.end[2]-l.z)<.5,'no jump in the line')
  })
  const at=(t:number)=>released().find(f=>f.t>=t)!
  // Drag stops them at once in the air that the capsule falls through at 63 m/s.
  assert(at(.5).hang.cut[0].topV[1]>30)
  // Their own weight then takes them down at the speed at which drag balances it.
  for(const t of [8,12]){
    const f=at(t),rho=recoveryAir(f.h).rho,sink=Math.sqrt(2*drogueMass*G0/(rho*drogueArea/2))
    for(const d of f.hang.cut){
      const fall=-(f.hang.air[1]+d.topV[1])
      assert(Math.abs(fall-sink)<.2*sink,`${t} s: falls at ${fall} m/s, balance at ${sink}`)
      // The wind has them: no more than its gusts is left between them and the air.
      assert(Math.hypot(f.hang.air[0]+d.topV[0],f.hang.air[2]+d.topV[2])<3)
    }
  }
})
test('the lines of the released drogues keep their length, and hang below them',()=>{
  const long=reachOf(false,1)
  for(const f of released())for(const d of f.hang.cut){
    const l=Math.hypot(...d.top.map((x,i)=>x-d.end[i]))
    assert(l<long+.6&&l>.5*long,`${f.t} s: ${l} m of ${long}`)
    if(f.t>6)assert(d.top[1]-d.end[1]>.9*l,'the riser hangs down')
  }
})

// How the capsule may meet the water, from the record:
// - The mains "held the command module at 27.5 degrees" (Smithsonian, A19700201000), and
//   NASA TN D-7081, figure 5, takes 30 degrees as the nominal pitch at the water.
// - Under two mains the swing was about 5 degrees either way (NASA TN D-7437). Three swing less.
// - Apollo 11 overturned. By the same figure 5, 18 knots (30.4 ft/s; mission report, 4.20) does
//   that when the toe points downwind, up to 75 degrees either way.
const swing=5*DEG,nominal=[27.5*DEG,30*DEG],overturns=75*DEG
// Splashdown 195:18:35, upright 7 min 40 s later (mission report 4.20). Three bags
// took "approximately 5 minutes" and at most 12 with a bag or a pump lost (TN D-7081, p. 7, 22).
const righted=460,rightedWithin=45
test('at any speed of play the capsule meets the water as the record allows, overturns and is righted',()=>{
  for(const [name,rate,fast,hz] of [['steps',0,false,0],['1x',1,false,60],['automatic',0,false,60],['fast',0,true,60],['144 Hz',0,false,144]] as const){
    const m=new Mission('easy')
    m.s=structuredClone(flight.mains);m.s.running=true;m.rate=rate;m.fast=fast
    const go=()=>hz?m.advance(1/hz,still):m.step(flightStep(m.s))
    while(m.s.phase==='mains')go()
    const b=m.s.sea
    assert(b.pitch>nominal[0]-swing&&b.pitch<nominal[1]+swing,`${name}: pitch ${b.pitch/DEG}`)
    assert(Math.abs(b.roll)<swing,`${name}: roll ${b.roll/DEG}`)
    assert(Math.abs(angle(b.yaw-recoveryYaw))<overturns,`${name}: yaw ${b.yaw/DEG}`)
    let over=false
    for(let i=0;i<1e6&&b.stableAt<0;i++){m.step(flightStep(m.s));over||=b.pitch>120*DEG}
    assert(over,name+': stable II')
    assert(Math.abs(b.stableTime-righted)<rightedWithin,`${name}: righted after ${b.stableTime} s`)
  }
})
