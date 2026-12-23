import test from 'node:test'
import assert from 'node:assert/strict'
import {visorTimes} from '../src/flight/tvTimes.ts'
import {readFileSync} from 'node:fs'
import glove from '../src/data/glove.json' with {type:'json'}
import {Mission} from '../src/flight/mission.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {DEG} from '../src/flight/math.ts'
import {setupCrew} from '../src/flight/operations.ts'
import {tvSite,tvSwitchBack,tvTurned} from '../src/flight/television.ts'
import {aimHeading,carryLength,deployingTv,offBay,onHead,pilotTv,tripodPlace,tv,tvClock,tvEnd,tvHold,tvPilotSpot,tvSeconds,tvSpot,tvStage,tvTime} from '../src/flight/tvDeploy.ts'
import type {State} from '../src/flight/state.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {origin,pos,type Actor} from '../src/world/fieldKit.ts'
import {jointAngles,shoulderLimit,stops} from '../src/world/handPose.ts'
import {cameraHeight,lastRig,type TvRig} from '../src/world/tvDeploy.ts'
import {television,televisionView} from '../src/world/television.ts'

// E07, E24, E49: the commander takes the television camera off the
// equipment bay, sets it on its tripod and carries it out on its cable,
// 109:53:40 to 110:02:53 (Lunar Surface Journal, "One Small Step").
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const dt=1/30
const meshes=new Proxy(new Map(),{get:(t,k)=>k==='get'?(id:string)=>({id}):Reflect.get(t,k)})
type Row={u:number,time:number,stage:ReturnType<typeof tvStage>,cdr:{x:number,z:number,h:number},lmp:{x:number,z:number},
  rig:TvRig,camera:number[],cable:ReturnType<typeof V>[],lead:Actor,buddy?:Actor,anchors:number[],pilotAnchors:number[],
  pads:{x:number,z:number,moving:boolean}[],elbow:number,body:ReturnType<typeof V>[]}
function anchorsOf(rig:Skeleton,actor:Actor){
  return rig.limbs.map((l,j)=>{
    const target=j?actor.pose.left:actor.pose.right,w=target?(j?actor.pose.reachLeft:actor.pose.reachRight)??1:0
    const offset=(l as {contactOffset?:ReturnType<typeof V>}).contactOffset
    return target&&w>=.9999?V(...glove.anchor).applyMatrix4(l.glove).distanceTo(offset?target.clone().add(offset):target)*1000:0
  })
}
function elbowOver(rig:Skeleton){
  let worst=0
  for(const l of rig.limbs){
    const sh=origin(l.arm.upper),el=origin(l.arm.lower)
    const hand=V(...glove.anchor).applyMatrix4(l.glove).y-sh.y
    worst=Math.max(worst,el.y-sh.y-.6*Math.max(0,hand))
  }
  return worst
}
function scene(){
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const f=new Frame(meshes as never)
  m.setAutoPlay(true)
  const rows:Row[]=[]
  const bad:string[]=[]
  let cdrRig:Skeleton|undefined,lmpRig:Skeleton|undefined,anchor:State|undefined,midCarry:State|undefined,after:TvRig|undefined
  let before:TvRig|undefined
  for(let i=0;i<400000&&a.done<job.station;i++){
    if(s.hold)m.proceed()
    if(!anchor&&a.work===job.station&&!a.staging)anchor=structuredClone(s)
    m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
    f.reset();f.clock=s.age
    const cdr=lead(s),lmp=assistant(s)
    equipment(s,f,cdr,lmp)
    if(!deployingTv(a)){
      if(!rows.length&&a.work===job.station)before=lastRig(s)
      if(rows.length&&!after)after=lastRig(s)
      continue
    }
    const rig=lastRig(s)!
    cdrRig=solvePose(cdr.frame,cdr.pose,s.age,cdrRig,dt) as Skeleton
    lmpRig=lmp?solvePose(lmp.frame,lmp.pose,s.age,lmpRig,dt) as Skeleton:undefined
    for(const [who,sk] of [['CDR',cdrRig],['LMP',lmpRig]] as const){
      if(!sk)continue
      for(const [j,l] of sk.limbs.entries()){
        const q=jointAngles(sk.chest,l)
        let excess=Math.max(q.elevation-Math.acos(shoulderLimit(Math.sin(q.forward))),-47*DEG-q.forward,-35*DEG-q.outward)
        for(const [name,[lo,hi]] of Object.entries(stops))excess=Math.max(excess,q[name as keyof typeof stops]-hi,lo-q[name as keyof typeof stops])
        if(excess>1e-6)bad.push(who+' '+(j?'left':'right')+' arm past its stop at '+tvTime(a).toFixed(2))
      }
    }
    const u=tvTime(a)
    if(!midCarry&&u>tv.carry[0]+12)midCarry=JSON.parse(JSON.stringify(s))
    rows.push({u,time:s.time,stage:tvStage(a),cdr:{x:a.x,z:a.z,h:a.heading},lmp:{x:a.partnerX,z:a.partnerZ},rig,
      camera:[...rig.camera.elements],cable:rig.cable.map(p=>p.clone()),lead:cdr,buddy:lmp,
      anchors:anchorsOf(cdrRig,cdr),pilotAnchors:lmpRig&&lmp?anchorsOf(lmpRig,lmp):[0,0],
      pads:(a.feet?.pads??[]).map(p=>({x:p.sole.x,z:p.sole.z,moving:p.moving})),
      body:[origin(cdrRig.helmet),origin(cdrRig.chest),...cdrRig.limbs.flatMap(l=>[origin(l.arm.lower),origin(l.glove)])],elbow:Math.max(elbowOver(cdrRig),lmpRig?elbowOver(lmpRig):0)})
  }
  return {rows,bad,anchor:anchor!,midCarry:midCarry!,before,after,s}
}
const run=scene()
const at=(u:number)=>run.rows.reduce((b,r)=>Math.abs(r.u-u)<Math.abs(b.u-u)?r:b)
const local=(p:{x:number,y:number,z:number})=>({x:p.x-run.s.descent.x,z:p.z-run.s.descent.z})

test('the scene plays in the recorded order, on the recorded clock',()=>{
  const {rows}=run
  assert(rows.length>tvSeconds/dt*.95,'the scene was not played: '+rows.length)
  // Each place comes once, in this order.
  const camera=rows.map(r=>r.stage.camera).filter((p,i,l)=>p!==l[i-1])
  assert.deepEqual(camera,['bay','hand','tripod'])
  const tripod=rows.map(r=>r.stage.tripod).filter((p,i,l)=>p!==l[i-1])
  assert.deepEqual(tripod,['stowed','hand','ground','hand','ground'])
  const when=(test:(r:Row)=>boolean)=>rows.find(test)!.time
  const near=(t:number,want:number,tol:number,what:string)=>assert(Math.abs(t-want)<=tol,what+' at '+(t-met(109,0,0)).toFixed(1)+' s after 109:00:00')
  // ALSJ: cable call 109:54:40; Parkes switch 109:55:19 to 109:55:25 as it comes
  // off and is turned over; "showing cold" 109:55:25 once it is on the tripod;
  // set down by 109:58:02; "That looks good there, Neil" 110:02:53.
  near(when(r=>r.u>=tv.cable),met(109,54,40),3,'cable call')
  const off=when(r=>r.stage.camera==='hand'),on=when(r=>r.stage.camera==='tripod')
  assert(off>met(109,55,2)&&off<met(109,55,19),'off the support')
  assert(on>met(109,55,19)&&on<=met(109,55,26),'on the tripod')
  assert(tvTurned(off)&&!tvTurned(on),'the stations turn the picture back while it is in his hands')
  near(when(r=>r.u>=tv.carry[0]),met(109,55,30),3,'carry begins')
  near(when(r=>r.u>=tv.crater[0]),met(109,56,51),3,'stop at the small crater')
  const down=when(r=>r.u>=56.8)
  assert(down>=met(109,57,55)&&down<=met(109,58,3),'set down')
  near(when(r=>r.u>=tv.final[1]),met(110,2,53),3,'final aim')
  // The clock never runs back, and the job carries on after it.
  for(let i=1;i<rows.length;i++)assert(rows[i].time>=rows[i-1].time)
  assert(run.s.time>tvEnd)
})

test('the camera is at exactly one place, and never in two men’s hands',()=>{
  for(const r of run.rows){
    const c=V(r.camera[12],r.camera[13],r.camera[14])
    const head=pos(r.rig.tripod,0,cameraHeight,0)
    if(r.stage.camera==='tripod')assert(c.distanceTo(head)<1e-6,'off the tripod head at '+r.u.toFixed(2))
    else assert(c.distanceTo(head)>.05||r.u>tv.mount[0],'on the head too early at '+r.u.toFixed(2))
    // The pilot's gloves are never on it, nor on the tripod.
    const buddy=r.buddy?.pose
    for(const g of [buddy?.right,buddy?.left])if(g){
      assert(g.distanceTo(c)>.3,'the pilot holds the camera at '+r.u.toFixed(2))
      assert(g.distanceTo(origin(r.rig.tripod))>.3||r.stage.tripod==='stowed','the pilot holds the tripod at '+r.u.toFixed(2))
    }
  }
  // In his hands both gloves are on its two ends.
  for(const u of [(offBay+tv.over[0])/2,(tv.over[0]+tv.over[1])/2,(tv.toTripod[0]+tv.toTripod[1])/2]){
    const r=at(u)
    assert(r.lead.pose.right&&r.lead.pose.left,'no gloves on the camera at '+u)
    assert(r.anchors[0]<=1&&r.anchors[1]<=1,'gloves '+r.anchors.map(x=>x.toFixed(2))+' mm from the camera at '+u)
  }
  // Before and after: in the bay, then standing at the recorded place, aimed at the bay.
  assert.equal(tvStage({done:1,work:job.station,workAt:4,staging:false,tvAt:0}).camera,'bay')
  assert.equal(tvStage({done:job.bulk,work:0,workAt:0,staging:false,tvAt:0}).camera,'tripod')
  const end=tripodPlace(tvSeconds)
  assert(Math.hypot(end.x-tvSite.x,end.z-tvSite.z)<1e-9&&end.lift===0)
  assert(Math.abs(end.yaw-aimHeading-2*Math.PI*Math.round((end.yaw-aimHeading)/(2*Math.PI)))<1e-9)
  // The rig drawn after the scene is the one the scene ended with.
  const last=run.rows.at(-1)!.rig
  assert(run.after&&origin(run.after.tripod).distanceTo(origin(last.tripod))<.002,'the tripod jumps at the end')
  assert(origin(run.after.camera).distanceTo(origin(last.camera))<.002,'the camera jumps at the end')
})

test('he carries it at a walk, gloves on the mast, and turns away from the Sun',()=>{
  const carry=run.rows.filter(r=>r.u>tv.pickUp[1]&&r.u<tv.around[1])
  let top=0
  for(let i=1;i<run.rows.length;i++){
    const a=run.rows[i-1],b=run.rows[i]
    top=Math.max(top,Math.hypot(b.cdr.x-a.cdr.x,b.cdr.z-a.cdr.z)/dt)
  }
  // Apollo 11's walking pace (eva.ts): never above 1.04 m/s, here or going back.
  assert(top<=1.04,'top speed '+top.toFixed(3))
  // Nor the pilot, and the two never come closer than a suit's width.
  let pilotTop=0,apart=Infinity
  for(let i=1;i<run.rows.length;i++){
    const a=run.rows[i-1],b=run.rows[i]
    pilotTop=Math.max(pilotTop,Math.hypot(b.lmp.x-a.lmp.x,b.lmp.z-a.lmp.z)/dt)
    apart=Math.min(apart,Math.hypot(b.lmp.x-b.cdr.x,b.lmp.z-b.cdr.z))
  }
  assert(pilotTop<=1.04,'pilot top speed '+pilotTop.toFixed(3))
  assert(apart>=.8,'the two come within '+apart.toFixed(3)+' m')
  for(const r of carry){
    // The right hand goes to his visor and comes back meanwhile (visor.test.ts). The left one stays.
    const away=r.u>visorTimes.reach[0]&&r.u<visorTimes.back[1]
    assert((away||r.anchors[0]<=1)&&r.anchors[1]<=1,'gloves '+r.anchors.map(x=>x.toFixed(2))+' mm from the mast at '+r.u.toFixed(2))
    assert.equal(r.stage.tripod,'hand')
  }
  // Phase-locked stride: a boot that is down does not move.
  for(let i=1;i<carry.length;i++)for(let k=0;k<2;k++){
    const a=carry[i-1].pads[k],b=carry[i].pads[k]
    if(a&&b&&!a.moving&&!b.moving)assert(Math.hypot(a.x-b.x,a.z-b.z)<1e-9,'a planted boot slid at '+carry[i].u.toFixed(2))
  }
  assert(carryLength>17&&carryLength<21,'carry '+carryLength)
  // Round to his left, through south: the lens never sweeps the east, where
  // the Sun stands 15 degrees up. Its 35-degree field keeps well clear of it.
  const east=Math.atan2(-Math.cos(.231),-Math.sin(.231))
  for(const r of run.rows.filter(r=>r.u>=tv.carry[0])){
    const lens=Math.atan2(r.camera[8],r.camera[10])
    assert(Math.abs(Math.atan2(Math.sin(lens-east),Math.cos(lens-east)))>40*DEG,'the lens looks towards the Sun at '+r.u.toFixed(2))
  }
})

test('arms stay inside the suit’s limits, and no elbow above the shoulder',()=>{
  assert.deepEqual(run.bad,[])
  const worst=run.rows.reduce((b,r)=>r.elbow>b.elbow?r:b)
  assert(worst.elbow<=.08,'elbow '+(worst.elbow*100).toFixed(1)+' cm above the shoulder at '+worst.u.toFixed(2))
})

test('the pilot pays the cable out from the bay, and it lies on the soil without jumping',()=>{
  const {rows,s}=run
  const pulls=rows.filter(r=>r.u>pilotTv.pull[0]+1&&r.u<pilotTv.pull[1]-1)
  assert(pulls.some(r=>r.buddy?.pose.right&&r.pilotAnchors[0]<=1),'the pilot never has hold of the cable')
  for(const r of rows.filter(r=>r.u>pilotTv.pull[0]+1.3)){
    const c=r.cable
    // From the stowage to the camera's back.
    assert(c[0].distanceTo(c.at(-1)!)>.2)
    assert(c.at(-1)!.distanceTo(pos(r.rig.camera,0,0,-.15))<.01,'not at the camera at '+r.u.toFixed(2))
    // The slack and the track lie on the soil: no point hangs in the air
    // between the pilot's gloves, high up, and the camera at the end.
    for(const p of c.slice(1,-1)){
      const h=p.y-ground(p.x,p.z)
      assert(h<.02||h>.3,'a point '+h.toFixed(2)+' m off the soil at '+r.u.toFixed(2))
    }
  }
  // It never jumps: each point of the last frame's cable is near this frame's.
  const gap=(p:ReturnType<typeof V>,line:ReturnType<typeof V>[])=>{
    let best=Infinity
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],ab=b.clone().sub(a),t=Math.max(0,Math.min(1,p.clone().sub(a).dot(ab)/Math.max(1e-12,ab.lengthSq())))
      best=Math.min(best,a.clone().addScaledVector(ab,t).distanceTo(p))
    }
    return best
  }
  let worst={d:0,u:0}
  for(let i=1;i<rows.length;i++){
    if(rows[i].u<pilotTv.pull[0])continue
    for(const p of rows[i-1].cable){const d=gap(p,rows[i].cable);if(d>worst.d)worst={d,u:rows[i].u}}
  }
  assert(worst.d<.1,'the cable jumps '+worst.d.toFixed(3)+' m at '+worst.u.toFixed(2))
  // After the scene the same cable, out to the tripod at its place.
  const end=run.after!.cable
  for(const p of rows.at(-1)!.cable)assert(gap(p,end)<.01,'the cable changes when the scene ends')
  const far=local(end.at(-2)!)
  assert(Math.hypot(far.x-tvSite.x,far.z-tvSite.z)<.6)
  let length=0
  for(let i=1;i<end.length;i++)length+=end[i].distanceTo(end[i-1])
  assert(length<30,'cable '+length.toFixed(1)+' m')
  void s
})

test('the television picture follows the camera: bay, hands, tripod, no cut',()=>{
  const {rows}=run
  let jump=0
  for(let i=1;i<rows.length;i++){
    const a=V(rows[i-1].camera[12],rows[i-1].camera[13],rows[i-1].camera[14]),b=V(rows[i].camera[12],rows[i].camera[13],rows[i].camera[14])
    jump=Math.max(jump,a.distanceTo(b))
  }
  // At most a walking step's worth per frame, even as it leaves the support.
  assert(jump<.06,'the camera jumps '+jump.toFixed(3)+' m in a frame')
  // Upside down in the bay, upright on the tripod.
  const bay=at(1),stand=at(tv.aim[0]+1)
  assert(V(0,1,0).transformDirection({elements:bay.camera} as never).y<-.9)
  assert(V(0,1,0).transformDirection({elements:stand.camera} as never).y>.99)
  assert(tvTurned(bay.time)&&!tvTurned(stand.time))
  // Standing behind it to aim and turn it, he is never in his own picture.
  for(const r of run.rows.filter(r=>r.u>=tv.aim[0]&&r.u<=tv.final[1])){
    const m={elements:r.camera} as never,eye=pos(m,0,0,.19),ahead=pos(m,0,0,1.19).sub(eye)
    for(const p of r.body){
      const d=p.clone().sub(eye)
      assert(d.angleTo(ahead)>40*DEG,'the commander in the picture at '+r.u.toFixed(2))
    }
  }
  assert.equal(tvSwitchBack,met(109,55,19))
})

test('seek and scrub land in the same state as playing, and a save mid-carry resumes',()=>{
  const archive=new FlightArchive([structuredClone(run.anchor)])
  const go=(time:number)=>{
    const g=archive.seek(time,'easy','us',Infinity)
    let r=g.next()
    while(!r.done)r=g.next()
    return r.value
  }
  const check=(s:State)=>{
    const a=s.astronaut,u=tvTime(a)
    // The mission clock is exactly the scene's clock.
    assert(Math.abs(tvClock(u)-s.time)<1e-3||!deployingTv(a),'clock '+s.time+' against '+tvClock(u))
    const p=tvSpot(u)
    if(deployingTv(a))assert(Math.hypot(p.x-a.x,p.z-a.z)<1e-9,'commander off his place at '+u)
    return {u,stage:tvStage(a)}
  }
  for(const time of [met(109,54,20),met(109,55,15),met(109,56,10),met(109,57,58),met(110,1,0)]){
    const s=go(time)
    assert.equal(s.time,time)
    const {u,stage}=check(s)
    const row=at(u)
    assert.deepEqual(stage,{...row.stage,u})
    // Drawn from the seek, the camera is where playing put it.
    const f=new Frame(meshes as never);f.clock=s.age
    equipment(s,f,lead(s),assistant(s))
    const view=televisionView(s,4/3)
    assert(view.eye.distanceTo(pos({elements:row.camera} as never,0,0,.19))<.5,'the picture is from elsewhere at '+u)
  }
  // Back and forth: the same state at the same time.
  const there=go(met(109,56,30)),back=go(met(109,55,5)),again=go(met(109,56,30))
  assert.deepEqual(again.astronaut,there.astronaut)
  assert.notDeepEqual(back.astronaut.tvAt,there.astronaut.tvAt)
  // A save part way through the carry plays on exactly as the run did.
  const saved=JSON.parse(JSON.stringify(run.midCarry)) as State
  const m=new Mission('easy');m.s=saved;m.setAutoPlay(true)
  const u0=tvTime(saved.astronaut)
  assert(tvStage(saved.astronaut).carried&&u0>tv.carry[0])
  for(let i=0;i<90;i++)m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
  const r=at(tvTime(m.s.astronaut))
  assert(Math.abs(r.u-tvTime(m.s.astronaut))<1e-6)
  assert(Math.hypot(r.cdr.x-m.s.astronaut.x,r.cdr.z-m.s.astronaut.z)<1e-6)
  assert.equal(m.s.time,r.time)
})

test('the equipment job waits at its hold, and goes on from where it was',()=>{
  assert.equal(tvHold,4.21)
  // He ends where the job had him, and the pilot is back beside the bay.
  const end=tvSpot(tvSeconds),job8=setupCrew(false,tvHold)
  const pilot=tvPilotSpot(tvSeconds),wait=setupCrew(true,tvHold)
  assert(Math.hypot(pilot.x-wait.x,pilot.z-wait.z)<1e-9&&Math.abs(Math.sin(pilot.heading-wait.heading))<1e-9)
  assert(Math.hypot(end.x-job8.x,end.z-job8.z)<1e-9&&Math.abs(Math.sin(end.heading-job8.heading))<1e-9&&Math.cos(end.heading-job8.heading)>0)
  assert(onHead>offBay)
})

test('the frame draws the camera, the tripod with its three legs, and the cable',()=>{
  const drawn:string[]=[]
  const f=new Frame(meshes as never)
  // Recorded on the frame itself, so that a draw called without it fails.
  const draw=f.draw
  f.draw=function(this:Frame,...args:Parameters<Frame['draw']>){drawn.push(String(args[0]));return draw.apply(this,args)} as typeof f.draw
  f.clock=run.s.age
  equipment(run.s,f,lead(run.s),assistant(run.s))
  drawn.length=0
  television(f,run.s)
  const count=(id:string)=>drawn.filter(d=>d===id).length
  assert.equal(count('tvCamera'),1)
  assert.equal(count('tvTripod'),1)
  assert.equal(count('tvTripodLeg'),3)
  assert(count('cable')>40,'cable segments '+count('cable'))
})
