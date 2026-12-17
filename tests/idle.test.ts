import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import glove from '../src/data/glove.json' with {type:'json'}
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {collectFoilTime} from '../src/flight/operations.ts'
import {neutral} from '../src/flight/state.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {origin} from '../src/world/fieldKit.ts'
import {standing} from '../src/world/idle.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const meshes=new Proxy(new Map(),{get:(t,k)=>k==='get'?(id:string)=>({id}):Reflect.get(t,k)})
// Points a viewer follows: gloves, elbows, the front of the helmet and
// chest, the hips and the knees.
const marks=(rig:Skeleton)=>[...rig.limbs.map(l=>V(...glove.anchor).applyMatrix4(l.glove)),...rig.limbs.map(l=>origin(l.arm.lower)),
  V(0,.3,.25).applyMatrix4(rig.helmet),V(0,.3,.3).applyMatrix4(rig.chest),origin(rig.pelvis),...rig.limbs.map(l=>origin(l.leg.lower))]
const visible=.08 // metres some point must cover
const within=4 // seconds
const patience=5.2 // "about 4 s": the window, and one fade of a second or so
const waitAtEachJob=180
const dt=1/20
const gentle=2.2 // m/s for a glove or an elbow, half of what the jobs ask of them
const steady=1 // m/s for the helmet, chest, hips and knees
// The jobs in which a script places him: getting the table ready as he
// comes down, the flag, the instruments, the cores and the climb.
const ownJobs=new Set<number>([job.station,job.flag,job.fetch,job.reflector,job.coreA,job.coreB,job.board])

test('the pilot is never motionless for long, through the whole walk and a three minute wait at every job',()=>{
  const m=Mission.field('contingency','easy'),s=m.s,a=s.astronaut,f=new Frame(meshes as never)
  const span=Math.round(within/dt),past:number[][][]=[]
  let last:Skeleton|undefined,bare:Skeleton|undefined,before:ReturnType<typeof marks>|undefined
  const snaps:string[]=[],stops:string[]=[]
  let waited=0,done=-1,still=0,held=0,worst={seconds:0,work:0,done:0,at:0},frames=0,alive=0
  const exempt=new Map<string,number>()
  for(let i=0;i<600000&&a.done<job.board+1&&s.phase==='eva';i++){
    if(done!==a.done){done=a.done;waited=0}
    const waiting=a.ladder>=1&&!a.move&&!a.work
    if(s.hold)m.proceed()
    else if(waiting&&i%10===0&&waited>=waitAtEachJob)m.act()
    if(waiting)waited+=dt
    m.step(dt)
    // Once he starts up the ladder he is on the rungs, then inside Eagle.
    const aboard=a.work===job.board&&!a.staging
    // The same frame without his own business, to see what it adds.
    standing.alive=false
    f.reset();f.clock=s.age
    const plain=assistant(s)
    equipment(s,f,lead(s),plain);seismicStation(s,f,plain)
    standing.alive=true
    f.reset();f.clock=s.age
    const cdr=lead(s),lmp=assistant(s)
    equipment(s,f,cdr,lmp);seismicStation(s,f,lmp)
    if(!lmp||!plain||aboard){last=bare=before=undefined;past.length=0;still=0;continue}
    const rig=last=solvePose(lmp.frame,lmp.pose,s.age,last,dt) as Skeleton
    const base=marks(bare=solvePose(plain.frame,plain.pose,s.age,bare,dt) as Skeleton)
    const now=marks(rig),life=lmp.pose.life??0
    frames++
    if(life>.5||a.errand&&a.partnerSpeed>.05)alive++
    // What it adds is unhurried and never snaps, in or out, whatever the
    // job is doing with him at that moment.
    const added=now.map((p,j)=>p.clone().sub(base[j]))
    if(before){
      const rate=added.map((p,j)=>p.distanceTo(before![j])/dt)
      if(Math.max(...rate.slice(0,4))>=gentle||Math.max(...rate.slice(4))>=steady)
        snaps.push('at '+s.age.toFixed(2)+' in job '+a.work+' (after '+a.done+') at '+a.workAt.toFixed(2)+': '+rate.map(v=>v.toFixed(2)))
    }
    before=added
    past.push(now.map(p=>p.toArray()))
    if(past.length>span)past.shift()
    if(past.length<span)continue
    let range=0
    // Across all three axes together, so that a sway at an angle to the
    // grid counts for as much as one along it.
    for(let j=0;j<now.length;j++){
      const span=[0,1,2].map(c=>{
        let lo=Infinity,hi=-Infinity
        for(const h of past){if(h[j][c]<lo)lo=h[j][c];if(h[j][c]>hi)hi=h[j][c]}
        return hi-lo
      })
      range=Math.max(range,Math.hypot(...span))
    }
    // Where he may stand still, each for its reason. All three need arm
    // and hand movement, which waits for the trial of recorded movement
    // (owner's decision of 17 December). Anywhere else he moves.
    const hand=!lmp.pose.carrying&&!!(lmp.pose.left&&(lmp.pose.reachLeft??1)>.3||lmp.pose.right&&(lmp.pose.reachRight??1)>.3)
    const reason=
      // His own jobs and winding in the foil: a script moves him.
      ownJobs.has(a.work)&&!a.staging||a.done>=job.coreB&&a.foilTime<collectFoilTime?'inside his own job':
      // From setting up the table until the flag is planted.
      hand&&(a.done===job.station||a.work===job.flag)?'holding the flag staff':
      // From the second core until the box is sealed.
      hand&&a.done>=job.coreB&&a.done<job.seal?'hand on the table':''
    const holding=!!reason
    if(holding){held+=dt;exempt.set(reason,(exempt.get(reason)??0)+dt)}
    still=range<visible&&!holding?still+dt:0
    if(within+still>patience&&within+still<=patience+dt+1e-6)stops.push('at '+s.age.toFixed(1)+' in job '+a.work+' (after '+a.done+')')
    if(within+still>worst.seconds)worst={seconds:within+still,work:a.work,done:a.done,at:a.workAt}
  }
  assert.equal(a.done,job.board,'the walk was not finished')
  assert(alive>frames*.3,'he stood or walked little on his own account: '+alive+' of '+frames)
  assert.deepEqual(snaps,[],'his own business snaps')
  assert.deepEqual(stops,[],'he stops for long; exempt for '+held.toFixed(0)+' s in all: '+[...exempt].map(([k,v])=>k+' '+v.toFixed(0)+' s'))
  assert(worst.seconds<patience,'the pilot stood still for '+worst.seconds.toFixed(1)+' s in job '+worst.work+' (after '+worst.done+') at '+worst.at.toFixed(1))
})

test('the commander has a little life when left standing, and none once the player moves him',()=>{
  const m=Mission.field('contingency','easy'),s=m.s,f=new Frame(meshes as never)
  const twist:number[]=[]
  for(let i=0;i<23*30;i++){
    m.step(1/30)
    f.reset();f.clock=s.age
    const cdr=lead(s)
    equipment(s,f,cdr,assistant(s))
    // Any of it counts: a turn of the trunk, a shift of the hips, a bend.
    twist.push((cdr.pose.trunkYaw??0)+3*(cdr.pose.shift??0)+.5*(cdr.pose.crouch??0)+.5*(cdr.pose.reach??0))
    if(i>3*30)assert((cdr.pose.life??0)>.9,'he is not free at '+i)
  }
  assert(Math.max(...twist)-Math.min(...twist)>.05,'he does not stir')
  assert(Math.max(...twist.map(Math.abs))<.2,'more than a little')
  let gone=-1
  for(let i=0;i<30;i++){
    m.step(1/30,{...neutral(),z:-1})
    f.reset();f.clock=s.age
    const cdr=lead(s)
    equipment(s,f,cdr,assistant(s))
    if(gone<0&&!cdr.pose.life&&!cdr.pose.trunkYaw)gone=i
  }
  assert(gone>=0&&gone<8,'it lasted '+gone+' frames into the walk')
})
