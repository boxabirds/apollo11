import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job,windSite} from '../src/flight/fieldwork.ts'
import {bulkSeconds} from '../src/flight/bulk.ts'
import {tableSpace} from '../src/flight/crewClearance.ts'
import {bulkLegs,gaitTrial,ladderSpot} from '../src/flight/errands.ts'
import {tvSite,tvAim,dayField} from '../src/flight/television.ts'
import {angle} from '../src/flight/math.ts'
import type {State} from '../src/flight/state.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const dt=1/30
const patience=4.5 // s, the longest a job may wait for him to come back
const legReach=4.75 // m from Eagle's centre: the table marks are at 4.8
const tripodSpace=1.5 // m from the television tripod
/** Whether a man standing here is in the television picture, by the
 * horizontal field of the lunar day lens. */
function onTelevision(x:number,z:number){
  const along=Math.atan2(tvAim.x-tvSite.x,tvAim.z-tvSite.z),to=Math.atan2(x-tvSite.x,z-tvSite.z)
  return Math.abs(angle(to-along))<dayField/2*Math.PI/180
}
/** Watch one step of the pilot: no slide of a standing boot, no leap of
 * his place, and room for everything around him. */
function watcher(s:State){
  const a=s.astronaut
  let was:undefined|{x:number,z:number,yaw:number,feet:{x:number,z:number,yaw:number,moving:boolean}[]}
  return ()=>{
    // Not while the cores and the rock are taken: his hand is on the table.
    const free=(!a.work||a.staging||a.work===job.bulk)&&a.done!==job.fetch&&a.done!==job.reflector&&(a.done<job.coreB||a.done>=job.seal)
    if(!a.partnerFeet||!free){was=undefined;return}
    const feet=a.partnerFeet.pads.map(p=>({x:p.sole.x,z:p.sole.z,yaw:p.sole.yaw,moving:p.moving}))
    const at='at '+s.age.toFixed(2)+' after '+a.done+' in '+a.work
    if(was){
      assert(Math.hypot(a.partnerX-was.x,a.partnerZ-was.z)<1.6*dt,'he jumps '+at)
      assert(Math.abs(angle(a.partnerAngle-was.yaw))<3*dt,'he spins '+at)
      if(!a.partnerJump)for(const [i,p] of feet.entries())if(!p.moving&&!was.feet[i].moving)
        assert(Math.hypot(p.x-was.feet[i].x,p.z-was.feet[i].z)<.002,'a standing boot slides '+at)
    }
    if(a.errand){
      assert(Math.hypot(a.partnerX-a.x,a.partnerZ-a.z)>tableSpace-.001,'too near the commander '+at)
      assert(Math.hypot(a.partnerX,a.partnerZ)>legReach,'under Eagle '+at)
      assert(Math.hypot(a.partnerX-windSite.x,a.partnerZ-windSite.z)>.45,'in the solar wind foil '+at)
      if(a.flag)assert(Math.hypot(a.partnerX-a.flagX,a.partnerZ-a.flagZ)>.5,'in the flag '+at)
      assert(Math.hypot(a.partnerX-tvSite.x,a.partnerZ-tvSite.z)>tripodSpace,'at the television tripod '+at)
    }
    was={x:a.partnerX,z:a.partnerZ,yaw:a.partnerAngle,feet}
  }
}

test('through the bulk sample the pilot walks, lopes, cuts, hops and is back beside the commander with the camera before it ends',()=>{
  const m=Mission.field('bulk','easy'),s=m.s,a=s.astronaut,watch=watcher(s)
  const legs=new Set<number>()
  let hops=0,air=0,top=0,lope=0,walked=0,x=a.partnerX,z=a.partnerZ,home=Infinity
  // Time in the gait trial in and out of the television picture.
  let shown=0,unseen=0,hopsShown=0
  for(let i=0;i<40000&&a.done<job.bulk;i++){
    if(s.hold)m.proceed();else if(!a.move&&!a.work&&i%15===0)m.act()
    m.step(dt);watch()
    if(a.work!==job.bulk||a.staging)continue
    if(a.errand&&!a.errand.spot)legs.add(a.errand.leg)
    const h=a.partnerJump?.h??0
    const trial=a.errand&&!a.errand.spot&&a.errand.leg<gaitTrial,seen=onTelevision(a.partnerX,a.partnerZ)
    if(trial)seen?shown+=dt:unseen+=dt
    if(h&&!air){hops++;if(seen)hopsShown++}
    air=h
    top=Math.max(top,h);lope=Math.max(lope,a.partnerFeet!.lope)
    walked+=Math.hypot(a.partnerX-x,a.partnerZ-z);x=a.partnerX;z=a.partnerZ
    // His last stop is at the commander's side, to hand the camera back
    // (errands.ts ladderSpot); before the camera he went back to his mark.
    if(home===Infinity&&legs.size===bulkLegs.length&&Math.hypot(x-ladderSpot.x,z-ladderSpot.z)<.2)home=a.workAt
  }
  assert.equal(legs.size,bulkLegs.length,'legs '+[...legs])
  assert(hops>=3&&top>.1&&top<.5,hops+' hops to '+top)
  assert(lope>.8,'he never lopes: '+lope)
  assert(walked>100,'walked '+walked)
  assert(home<bulkSeconds-5,'at the ladder at '+home+' of '+bulkSeconds)
  // He runs out of the picture first, as Aldrin did at 110:13:15, and
  // spends most of the trial in it. Every hop is seen.
  assert(unseen>3&&shown>2*unseen,'in the picture for '+shown.toFixed(1)+' s, out of it for '+unseen.toFixed(1)+' s')
  assert.equal(hopsShown,hops,'hops out of the picture')
})

test('in a long wait he goes for short walks, and comes back without keeping the player',()=>{
  const m=Mission.field('contingency','easy'),s=m.s,a=s.astronaut,watch=watcher(s)
  const out=new Map<number,number>(),late:string[]=[]
  let waited=0,done=-1,staging=0,still=false
  for(let i=0;i<400000&&(a.work!==job.board||a.staging);i++){
    if(done!==a.done){done=a.done;waited=0}
    const waiting=a.ladder>=1&&!a.move&&!a.work
    if(s.hold)m.proceed()
    else if(waiting&&i%15===0&&waited>=60)m.act()
    if(waiting&&done===job.contingency){
      // The pilot waits in the cabin until the commander can photograph the exit.
      assert.equal(a.pilotAt,-1)
      assert.equal(a.errand,undefined)
    }
    if(waiting)waited+=dt
    const was=a.errand
    m.step(dt);watch()
    if(a.errand&&a.errand!==was&&!a.work)out.set(a.done,(out.get(a.done)??0)+1)
    // Time from the commander standing ready to the job beginning.
    still=a.staging&&Math.hypot(a.dx,a.dz)<.032&&Math.hypot(a.stanceX-a.x,a.stanceZ-a.z)<.02
    if(still)staging+=dt
    else{
      if(staging>patience&&a.work!==job.flag)late.push('job '+a.work+' kept waiting '+staging.toFixed(1)+' s')
      staging=0
    }
  }
  assert.equal(a.work,job.board)
  assert(!out.has(job.contingency))
  // After station he is holding the lower flag staff.
  assert(!out.has(job.station))
  for(const id of [job.flag,job.bulk,job.reflector,job.coreA,job.seal])
    assert((out.get(id)??0)>=3,'after job '+id+' he went out '+out.get(id)+' times')
  assert.deepEqual(late,[])
})

test('a pilot already leaving the cabin in an earlier save can still take walks before the blanket',()=>{
  const m=Mission.field('contingency','easy'),s=m.s,a=s.astronaut
  for(let i=0;i<9000&&a.done<job.contingency;i++){
    if(s.hold)m.proceed()
    else if(!a.move&&!a.work&&i%15===0)m.act()
    m.step(dt)
  }
  assert.equal(a.done,job.contingency)
  a.pilotAt=s.age
  const watch=watcher(s)
  let out=0
  for(let i=0;i<60/dt;i++){
    const was=a.errand
    m.step(dt);watch()
    if(a.errand&&a.errand!==was)out++
  }
  assert(out>=2)
  assert.equal(a.joined,false)
})

test('a save in the middle of a hop resumes exactly, and one from before errands loads',()=>{
  const m=Mission.field('bulk','easy'),s=m.s
  for(let i=0;i<9000&&!(s.astronaut.partnerJump?.h);i++){
    if(s.hold)m.proceed();else if(!s.astronaut.work&&i%15===0)m.act()
    m.step(dt)
  }
  assert(s.astronaut.partnerJump?.h)
  const copy=Mission.field('bulk','easy')
  copy.s=JSON.parse(JSON.stringify(s))
  const old=Mission.field('bulk','easy')
  old.s=JSON.parse(JSON.stringify(s))
  for(const key of ['errand','partnerJump','pilotIdle','outings','sampled','pilotRest','leadRest'] as const)delete (old.s.astronaut as Partial<State['astronaut']>)[key]
  for(let i=0;i<60*30;i++)for(const q of [m,copy,old]){
    if(q.s.hold)q.proceed()
    q.step(dt)
  }
  const place=(q:Mission)=>[q.s.astronaut.partnerX,q.s.astronaut.partnerZ,q.s.astronaut.partnerAngle,q.s.astronaut.errand]
  assert.deepEqual(place(copy),place(m))
  assert(!old.s.failure&&old.s.astronaut.errand,'the old save picks up the walk')
})
