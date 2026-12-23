import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Matrix4} from 'three'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {bayElapsed} from '../src/flight/scienceSurvey.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {job,nextStop,tasks} from '../src/flight/fieldwork.ts'
import {migrateUnload} from '../src/flight/eva.ts'
import {fieldClock} from '../src/flight/operations.ts'
import {unloadTime,unloadClock,unloadSeconds,unloadStops,reflectorTip} from '../src/flight/science.ts'
import {bayMotion,palletMotion} from '../src/world/seq.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {lead,assistant} from '../src/world/moonwalk.ts'
import {instruments,seismicStation} from '../src/world/instruments.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const near=(a:number,b:number,e=1e-7)=>assert(Math.abs(a-b)<e,[a,b].join(' vs '))

test('science package holds and legacy saves preserve mission time on both rails',()=>{
  const s=Mission.field('science','easy').s,a=s.astronaut
  Object.assign(a,{done:job.inspection,work:job.fetch,staging:false})
  assert.equal(unloadSeconds,tasks[job.fetch-1].seconds)
  let prior=0
  for(let i=0;i<=3072;i++){
    const old=i/100
    a.workAt=unloadTime(old)
    near(unloadClock(a.workAt),old)
    const get=fieldClock(s)
    assert(get>=prior)
    prior=get
  }
  for(const [old,minute,second] of [[2.835,52,57],[5.62,53,38],[9.07,54,4],[13.19,55,42],
    [17.93,56,30],[24.62,57,39],[30.72,57,53]]){
    Object.assign(a,{workAt:old,unloadVersion:0})
    migrateUnload(s)
    near(fieldClock(s),110*3600+60*minute+second)
    migrateUnload(s)
    near(a.workAt,unloadTime(old))
  }
  Object.assign(a,{workAt:16.68,unloadVersion:0})
  migrateUnload(s)
  near(a.workAt,unloadStops[2])
  near(nextStop(s),23.302)
  const jam=palletMotion(nextStop(s),false)
  near(jam.failed,1)
  near(jam.out,0)
  near(jam.lift,0)
  near(jam.shift,.087)
})

test('hinge, pin and traveller stops constrain both channels through unloading and closing',()=>{
  const last=[0,0]
  for(let i=0;i<=Math.floor(240*unloadSeconds);i++){
    const t=i/240,{side,unlock,door,clock}=bayMotion(t)
    // He opened the narrow door first (ALSJ 110:53:14).
    if(unlock>0&&clock<20||door>0)near(side,1)
    if(door>0)near(unlock,1)
    for(const pse of [false,true]){
      const {shift,lift,unhook,out,pivot,lower}=palletMotion(t,pse)
      if(shift>last[+pse])near(door,1)
      assert(shift>=last[+pse]&&shift-last[+pse]<.004)
      last[+pse]=shift
      if(out>0)near(unhook,1)
      if(lift>0)assert(out>=.087)
      if(shift>.087)near(lift,1)
      if(pivot>0)near(shift,.785)
      if(clock>23.8)near(lower,1)
    }
  }
  for(const value of last)near(value,.785)
})

function capture(){
  const f=new Frame(new Map()),parts=new Map<string,Matrix4[]>()
  f.draw=(name,m)=>{
    const id=String(name),list=parts.get(id)??[]
    list.push(m);parts.set(id,list)
  }
  const get=(id:string,index=0)=>{
    const m=parts.get(id)?.[index]
    assert(m,id+' missing')
    return m
  }
  return {f,parts,get}
}
const mesh=(id:string)=>{
  const b=gunzipSync(readFileSync('public/assets/models/'+id+'.mesh'))
  return Array.from({length:b.readUInt32LE(4)},(_,i)=>{
    const j=16+i*24
    return V(b.readFloatLE(j),b.readFloatLE(j+4),b.readFloatLE(j+8))
  })
}
test('both stowed Sculta packages fit the rear wall, divider, jambs and closed doors',()=>{
  const s=Mission.field('science','easy').s
  s.astronaut.work=job.fetch
  const {f,parts}=capture(),chamber=instruments(s,f)!
  seismicStation(s,f)
  const inverse=chamber.bay.clone().invert()
  let minimumDoor=Infinity,front=-Infinity,count=0
  for(const [id,poses] of parts){
    const door=['seqSide','seqUpper','seqLower'].includes(id)
    if(id.startsWith('seq')&&!door&&id!=='seqCarrier')continue
    const points=mesh(id)
    for(const pose of poses){
      const relative=inverse.clone().multiply(pose)
      for(const p of points){
        const {x,y,z}=p.clone().applyMatrix4(relative)
        if(door){minimumDoor=Math.min(minimumDoor,z);continue}
        count++
        assert(Math.abs(x)<.748&&Math.abs(x)>.0135&&z>2.137&&y>1.316&&y<2.288,id)
        front=Math.max(front,z)
      }
    }
  }
  assert(count>10000&&Number.isFinite(minimumDoor)&&minimumDoor-front>.018)
})
test('both loads stay attached through release and every spring, strap and pin remains visible',()=>{
  const m=Mission.field('science','easy'),s=m.s,a=s.astronaut
  const {f,parts,get}=capture()
  let actions=0,fallSamples=0
  const foil:{t:number,y:number}[]=[]
  let rest:Matrix4|undefined
  const fall:{t:number,y:number}[]=[]
  for(let i=0;i<6300&&a.done<job.fetch;i++){
    if(s.hold||!(i%30)&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.fetch||a.staging)continue
    const pilot=assistant(s)!
    parts.clear()
    const field=instruments(s,f,lead(s),pilot)!
    seismicStation(s,f,pilot)
    for(const id of ['seqTraveller','seqPin','seqHook','seqClip','seqCarrier','seqStop','seqRail']){
      assert.equal(parts.get(id)?.length,2,id)
    }
    assert.equal(parts.get('seqLoop')?.length,4)
    assert.equal(parts.get('seqDoorLoop')?.length,1)
    // Both runs remain joined to the stitched ends, even while the
    // lanyard unrolls, changes hands or falls back against the leg.
    const spans=parts.get('seqStripe')!.length
    assert(spans>=12,'enough links to hang as a tape')
    for(const k of [-1,1]){
      const id=k<0?'seqStripe':'seqTape'
      let tip=pos(field.tape,.084*k,0,0)
      for(let j=0;j<spans;j++){
        const strip=get(id,j)
        near(origin(strip).distanceTo(tip),0)
        tip=pos(strip,0,1,0)
      }
      near(tip.distanceTo(pos(field.bay,.874+k*.014,2.267,3.114)),0,.00011)
    }
    const cover=get('seqBlanket',0)
    // The latches have their own travel. Falls run in elapsed seconds.
    const age=bayElapsed(a.workAt)-bayElapsed(2.78)
    // The grip rotates about the centre after release. Track the
    // centre until after first contact with the uneven bed.
    if(age>0&&age<1.42)foil.push({t:age,y:pos(cover,-.0965,0,.028).y})
    if(age>1.9){
      if(rest)assert.deepEqual(cover.elements,rest.elements)
      else rest=cover.clone()
      for(const x of [-.193,0])for(const y of [-.1715,.1715]){
        const p=pos(cover,x,y,.028)
        assert(p.y-ground(p.x,p.z)>.0097)
      }
    }
    const drop=bayElapsed(a.workAt)-bayElapsed(unloadTime(24.775))
    if(drop>0&&drop<.97){
      fall.push({t:drop,y:origin(field.tape).y})
      if(fall.length===3){
        const [p,q,r]=fall
        const speed1=(q.y-p.y)/(q.t-p.t),speed2=(r.y-q.y)/(r.t-q.t)
        near(2*(speed2-speed1)/(r.t-p.t),-1.622,.004)
        fall.shift()
        fallSamples++
      }
    }
    for(const [j,rig] of [field.freight,field.seism].entries()){
      const {age,u,out,crack,lift}=rig.motion
      if(!lift){
        const bearing=pos(get('seqCarrier',j),0,.161,0)
        near(origin(rig.pin).distanceTo(bearing),out)
        if(crack>0)near(origin(rig.carriage).distanceTo(bearing),.207)
      }
      if(age>.036&&u<13.109){
        near(pilot.pose.reachLeft!,1)
        const centre=pos(get(j?'seismic':'reflector'),-.083,.146,.415)
        near(pilot.pose.left!.distanceTo(centre),0)
        actions++
      }
      if(age>.65&&age<1.103)near(pilot.pose.right!.distanceTo(origin(rig.ring)),0)
      if(age>2.023&&age<2.543)near(pilot.pose.right!.distanceTo(origin(rig.pull)),0)
      if(!j&&age>3.482&&age<3.977)near(pilot.pose.right!.distanceTo(origin(rig.thumb)),0)
    }
  }
  assert.equal(a.done,job.fetch)
  assert(actions>1000&&fallSamples>50&&foil.length>80&&rest)
  const bed=pos(rest,-.0965,0,.028).y
  const drop=(t:number)=>.405*t+.5*MOON_G*t*t
  const initial=foil[0].y+drop(foil[0].t)
  assert(initial-bed>.85)
  for(const p of foil)near(p.y,Math.max(bed,initial-drop(p.t)))
  near(foil.at(-1)!.y,bed)
})
test('the two outside solar panels complete their sweep above the terrain on each side',()=>{
  const s=Mission.field('science','easy').s
  Object.assign(s.astronaut,{work:job.reflector,done:job.fetch,staging:false})
  const {f,parts}=capture()
  let min=Infinity
  for(let i=0;i<=6*120;i++){
    s.astronaut.workAt=25+i/120
    parts.clear()
    seismicStation(s,f)
    const poses=parts.get('solarWing')!
    assert.equal(poses.length,6)
    for(const wing of poses)for(const x of [-.0105,.0135])for(const z of [-.312,0,.312]){
      const p=pos(wing,x,-.1655,z)
      min=Math.min(min,p.y-ground(p.x,p.z))
    }
  }
  assert(Number.isFinite(min)&&min>.005,'wing clearance '+min)
})

test('the reflector lever bottoms at its detents and the seismic grip locks at working height',()=>{
  const s=Mission.start('eva','easy').s
  Object.assign(s.astronaut,{work:job.reflector,done:job.fetch,staging:false})
  const {f,parts,get}=capture()
  function handle(t:number,pse=false){
    s.astronaut.workAt=t
    parts.clear()
    if(pse)seismicStation(s,f)
    else instruments(s,f)
    const pivot=get('sciencePivot'),grip=get('scienceLever')
    const a=origin(pivot),b=origin(grip)
    if(pse)assert(!parts.has('laserTrigger'))
    else{
      const trigger=origin(get('laserTrigger')).applyMatrix4(grip.clone().invert())
      // Pressed from the Earth side as he takes the handle, through the stroke
      // and the tip (science.ts reflectorTip).
      if(t<16.15||t>reflectorTip.to+.35)near(trigger.y,-.031)
      if(t>=16.4&&t<=reflectorTip.to)near(trigger.y,-.023)
    }
    const stem=b.clone().sub(a).normalize()
    const cross=V(1).transformDirection(pivot).projectOnPlane(stem).normalize()
    const bar=V(1).transformDirection(grip)
    near(bar.dot(stem),0)
    // Working height above the seated pallet's underside. The ground under
    // the socket alone varies with where the turned package stands.
    const base=origin(get(pse?'seismic':'reflector'))
    return {length:a.distanceTo(b),roll:cross.dot(bar),height:b.y-base.y}
  }
  const inch=.0254
  const stowed=handle(6.23),first=handle(7.36),extended=handle(reflectorTip.to+.05)
  near(first.length-stowed.length,6*inch)
  near(handle(13.51).length,first.length)
  near(handle(16.15).length,first.length)
  near(extended.length-first.length,27*inch)
  near(handle(17.41,true).roll,0)
  const upright=handle(21.45,true)
  near(upright.roll,1)
  near(upright.height,30*inch,.006)
  for(const pse of [false,true]){
    let previous=0
    for(let i=0;i<=120*6;i++){
      const length=handle((pse?16.48:12.57)+i/120,pse).length
      assert(length>previous-1e-8)
      previous=length
    }
  }
})
