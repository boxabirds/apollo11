import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {advanceStep,stance} from '../src/flight/steps.ts'
import {neutral,type Print} from '../src/flight/state.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {EVA_LOPE} from '../src/flight/locomotion.ts'
import {job,buddyReturn} from '../src/flight/fieldwork.ts'
import {tableSpace} from '../src/flight/crewClearance.ts'
import {lead,assistant} from '../src/world/moonwalk.ts'
import {supportedBox} from '../src/world/carried.ts'
import {V} from '../src/gpu/geometry.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
function traverse(vx:number,vz:number,spin=0,hz=60,bound=0){
  const state=stance({x:0,z:0,yaw:0}),prints:Print[]=[]
  state.bound=bound
  let double=0,flight=0,slip=0,widest=0,narrowest=1,peak=0
  for(let tick=1;tick<=20*hz;tick++){
    const t=tick/hz
    const c={x:t*vx,z:t*vz,yaw:t*spin}
    const before=state.pads.map(b=>b.moving?null:{...b.sole})
    advanceStep(state,c,1/hz,t,0,p=>prints.push(p))
    if(t<=4)continue
    const [p,q]=state.pads
    if(!p.moving&&!q.moving)double++
    if(p.moving&&q.moving)flight++
    const w=(q.sole.x-p.sole.x)*Math.cos(c.yaw)-(q.sole.z-p.sole.z)*Math.sin(c.yaw)
    widest=Math.max(widest,w);narrowest=Math.min(narrowest,w)
    for(const [i,b] of state.pads.entries()){
      const v=b.sole,a=before[i]
      if(a&&!b.moving)slip=Math.max(slip,Math.hypot(a.x-v.x,a.z-v.z,a.yaw-v.yaw))
      peak=Math.max(peak,Math.hypot(v.x-c.x,v.z-c.z))
    }
  }
  const settled=prints.filter(p=>p.time>=4)
  const first=settled[0],last=settled.at(-1)!
  return {slip,widest,narrowest,peak,double:double/(16*hz),flight:flight/(16*hz),first,last,
    length:Math.abs(last.z-first.z)/(settled.length-1),width:Math.abs(last.x-first.x)}
}
test('short working steps match the film sample at 0.42 m/s',()=>{
  for(const rate of [60,120]){
    const s=traverse(0,.42,0,rate)
    assert.equal(s.slip,0)
    assert(Math.abs(s.length-.39116)<.018)
    assert(Math.abs(s.double-.4)<.033)
    assert.equal(s.flight,0)
    assert(s.narrowest>.35&&s.narrowest<.38)
  }
})
test('left and right shuffles, backing, pivot and lope plant in the frame of the ground',()=>{
  for(const sign of [-1,1]){
    const side=traverse(.48*sign,0)
    assert.equal(side.slip,0)
    assert.equal(side.length,0)
    assert(sign*(side.last.x-side.first.x)>6)
    assert(side.narrowest>.2&&side.widest<.7)
    const spin=traverse(0,0,2.1*sign)
    assert(spin.peak<.246&&spin.slip===0)
  }
  const back=traverse(0,-.58)
  assert(back.last.z<back.first.z&&back.slip===0&&back.flight===0)
  // At Apollo 11's top speed a lope needs the intent to bound, as in play.
  const run=traverse(0,EVA_LOPE,0,60,1)
  assert(run.flight>.22&&run.flight<.5&&run.slip===0)
})
test('a lope is a slow, floating bound and not an Earth jog',()=>{
  // Apollo 16 time and motion study, p. 9 and p. 57: 35 to 52 strides a
  // minute, so each step lasts 0.57 to 0.86 s. An Earth jog takes 0.35 to 0.4.
  for(const hz of [30,60,120]){
    const s=traverse(0,EVA_LOPE,0,hz,1),step=s.length/EVA_LOPE
    const label=[hz,'step',step,'length',s.length,'airborne',s.flight,'reach',s.peak].join(' ')
    assert(step>.57&&step<.86,label)
    assert(s.flight>.35,label)
    assert.equal(s.double,0,label)
    assert.equal(s.slip,0,label)
    assert(s.peak<.75,label)
  }
})
test('a lope builds up from short hops and takes two to four paces to stop',()=>{
  for(const hz of [30,60,120]){
    const m=Mission.field('science','hard'),s=m.s,a=s.astronaut
    // Open ground west of Eagle, without a barrier in the way.
    a.x=20;a.z=0;a.heading=Math.PI/2;a.feet=null
    const go=(seconds:number,z:number)=>{
      let landings=0,rise=0,was=[false,false]
      for(let i=0;i<seconds*hz;i++){
        m.step(1/hz,{...neutral(),z,yaw:a.heading-Math.PI,run:true})
        const moving=a.feet!.pads.map(p=>p.moving)
        moving.forEach((up,k)=>{if(was[k]&&!up&&Math.hypot(a.dx,a.dz)>.03)landings++})
        was=moving;rise=Math.max(rise,a.feet!.rise)
      }
      return {landings,rise,speed:Math.hypot(a.dx,a.dz)}
    }
    const start=go(1.2,-1)
    assert(start.speed>.4&&start.speed<EVA_LOPE*.85,hz+' start '+JSON.stringify(start))
    const full=go(5,-1)
    assert(Math.abs(full.speed-EVA_LOPE)<.05,hz+' full '+JSON.stringify(full))
    // Free flight between footfalls, high enough to see.
    assert(full.rise>.012&&full.rise<.06,hz+' rise '+full.rise)
    const x=a.x,z=a.z,stop=go(4,0)
    assert(stop.landings>=2&&stop.landings<=4,hz+' stop '+JSON.stringify(stop))
    assert(stop.speed<.02)
    assert(Math.hypot(a.x-x,a.z-z)<2.2)
  }
})
test('both actors keep their space through the assisted EVA, including the final walk with the box',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  const z=new Set<number>(),x=new Set<number>(),yaw=new Set<number>()
  let closest=100,wait=8*60,rest=0,footSpeed=0
  let commander=Infinity,buddy=Infinity,handover=Infinity
  const last:(ReturnType<typeof V>[]|undefined)[]=[]
  // 84000: the plaque and the salute and call at the flag add 90 s (17 December);
  // the television camera's setting up another 113 s (tvDeploy.ts).
  for(let j=0;j<84000+113*60&&s.phase==='eva';j++){
    const pause=a.done===job.seal&&wait>0
    if(pause){
      // He may take a short walk of his own (errands.ts), but on his
      // mark he does not creep.
      if(--wait<180&&!a.errand&&Math.hypot(a.partnerX-buddyReturn.x,a.partnerZ-buddyReturn.z)<.002)rest=Math.max(a.partnerSpeed,rest)
    }else if(s.hold||a.ladder>=1&&!a.move&&!a.work)m.act()
    const beforeX=a.partnerX,beforeZ=a.partnerZ
    m.step(1/60)
    if(s.phase!=='eva')break
    const pilot=assistant(s)
    if(!pilot)continue
    const actor=lead(s)
    if(a.done===job.reflector){
      // The shortest route back to MESA runs through the landing
      // leg. The pilot and the footpad are independent obstacles.
      const gap=(x:number,z:number)=>Math.max(x-4.81,Math.abs(z)-.54)
      // The run to the crater crosses the same line far to the east.
      if(a.z>-6.3&&a.z<1.37&&a.x>-4.81)commander=Math.min(commander,gap(a.x,a.z))
      if(a.partnerZ> -6.3&&a.partnerZ<1.37)buddy=Math.min(buddy,gap(a.partnerX,a.partnerZ))
      if(a.work===job.coreA&&!a.staging&&a.workAt<.017){
        handover=Math.hypot(a.partnerX-beforeX,a.partnerZ-beforeZ)
      }
    }
    if(!a.work||a.staging||a.work!==job.board){
      const c=actor.frame.elements,p=pilot.frame.elements
      closest=Math.min(closest,Math.hypot(c[12]-p[12],c[14]-p[14]))
    }
    for(const [id,person] of [actor,pilot].entries()){
      const soles=person.pose.treads?.map(m=>V().setFromMatrixPosition(m))
      const was=last[id]
      if(soles&&was&&!person.pose.climb&&a.work!==job.board)for(let i=0;i<2;i++)footSpeed=Math.max(footSpeed,soles[i].distanceTo(was[i])*60)
      last[id]=soles
    }
    if(!pause&&a.done===job.seal&&!a.work){
      const e=actor.frame.clone().invert().multiply(supportedBox(actor)).elements
      x.add(Math.round(e[12]*1000));z.add(Math.round(e[13]*1000));yaw.add(Math.round(e[8]*100))
    }
  }
  assert.equal(s.phase,'return')
  assert(closest>tableSpace-.001,'closest suited centres '+closest)
  assert.equal(rest,0)
  // The commander returns from the crater and need not pass the leg.
  assert(commander>.12&&buddy>.1&&buddy<2,[commander,buddy].join())
  assert(handover<.001,'pilot jumped '+handover+' m at the start of coring')
  assert(x.size>12&&z.size>15&&yaw.size>5,'box follows the moving load')
  assert(footSpeed<7.7,'peak sole speed '+footSpeed)
})
test('walk and restart retain the planted soles and elastic response',()=>{
  const a=Mission.field('basalt','easy')
  const input={...neutral(),x:-1,yaw:.482}
  for(let i=0;i<67;i++)a.step(1/60,input)
  const b=Mission.field('basalt','easy')
  b.s=JSON.parse(JSON.stringify(a.s))
  for(let i=0;i<300;i++){
    const command={...input,x:i<48?-1:1}
    for(const m of [a,b])m.step(1/60,command)
  }
  assert.deepEqual(a.s.astronaut.feet,b.s.astronaut.feet)
  assert.deepEqual(a.s.astronaut.prints,b.s.astronaut.prints)
})
