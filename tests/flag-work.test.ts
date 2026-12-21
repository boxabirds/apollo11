import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {carrier,staff} from '../src/data/flagKit.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {flagDepth,kitGate} from '../src/flight/flagProgram.ts'
import {Frame,M,V,type Mesh} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {FlagWork,FlagHinge} from '../src/world/flagWork.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {CaseWork} from '../src/world/caseWork.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import {geometricContact,block,locate,tubeBetween} from '../src/world/contactGeometry.ts'
import {cameraHulls} from '../src/world/cameraContact.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
await ready()
const dt=1/15

test('a mast can strike the middle of the lens when neither endpoint touches it',()=>{
  const camera=locate(cameraHulls[2],M(0,1.2))
  const mast=locate(tubeBetween(V(.044,.35,.102),V(.044,1.52,.102),staff.radius))
  const box=locate(block(.044,.08,.055,M(0,1.2,.102)))
  for(const query of [rigidContact,geometricContact]){
    for(const part of [camera,box]){
      const hit=query(mast,part)
      assert(hit&&hit.depth>.006&&hit.normal.x>.98)
      const clear={...mast,center:mast.center.clone().addScaledVector(hit.normal,hit.depth+.001)}
      assert(!query(clear,part))
    }
  }
})

test('an unlocked crossbar falls back when released, a catch supports it after lifting',()=>{
  const hinge=new FlagHinge(-.51)
  hinge.folded=false
  for(let j=0;j<120;j++)hinge.advance(1/120,M())
  assert(hinge.angle< -1.12&&!hinge.latched)
  for(let j=0;j<=180;j++){
    const phi=-Math.PI*.5+(Math.PI*.5+.062)*j/180
    hinge.advance(1/120,M(),{point:V(.14*Math.cos(phi),.14*Math.sin(phi)),along:.14,weight:1})
  }
  assert(hinge.latched)
  hinge.advance(1,M())
  assert(Math.abs(hinge.angle)<.0001)
  hinge.advance(.25,M(),undefined,.072)
  assert.equal(hinge.travel,staff.play)
  hinge.advance(.5,M())
  assert(hinge.travel<.0001)
})

test('a closed hand has to take the weight at the rack, handoff, hinge, socket and ground',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const names=['flagWrap','flagPin','flagSpring','flagpole','flagTop','flagHinge','flagSlide']
  const f=new Frame(new Map(names.map(n=>[n,{} as Mesh])))
  const scene=new HandSpace(),work=new FlagWork()
  let prior:(Skeleton|undefined)[]=[]
  let miss:CaseWork|undefined,handed=false,raised=false,slid=false,seated=false,stopped=false
  let feed=0,maxSide=0
  const settled=V()
  for(let i=0;i<15000&&s.phase==='eva';i++){
    if(s.hold||i%8===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(dt)
    if(a.work===job.station&&a.workAt<kitGate-1.59||a.done<job.station&&!a.work)continue
    if(a.flag||a.work>job.flag)break
    const actors=[lead(s),assistant(s)]
    f.reset();f.clock=s.age
    const {flag:plan}=equipment(s,f,...actors)
    seismicStation(s,f,actors[1])
    const rigs=prior=actors.map((b,id)=>b&&solvePose(b.frame,b.pose,s.age,prior[id],dt))
    scene.begin(s.age,rigs,actors.map(b=>b?.pose),rigidContact)
    const p=plan.carrier
    // Same suit, same cue, but never close the fingers on the second pin.
    if(p.elapsed<11.3&&rigs[0]){
      miss??=new CaseWork(p)
      const rig=rigs[0]
      const open={...rig,guards:undefined,limbs:rig.limbs.map((hand,i)=>!i&&p.elapsed>1.4?{...hand,curl:.01}:hand)}
      miss.update({...p,drawn:-1},f,dt,open)
    }
    work.update(s,f,plan,rigs,scene)
    const flag=work.flag
    if(!flag)continue
    assert.equal(plan.draws.length,4)
    for(const [i,part] of [plan.lower,plan.upper,plan.arm,plan.slide].entries()){
      const drawn=M().fromArray(f.instances,plan.draws[i]*24)
      assert(origin(drawn).distanceTo(origin(part))<.00001)
    }
    if(flag.bottom.grips.length===2&&plan.clock===0)handed=true
    if(flag.hinge.latched&&flag.lift.holding)raised=true
    if(flag.pull.holding&&flag.hinge.travel>.0018)slid=true
    if(flag.seat>0){
      assert(flag.seat<=staff.seat)
      const rim=pos(plan.lower,0,staff.lower-flag.seat,0)
      assert(origin(plan.upper).distanceTo(rim)<.0001)
      seated||=flag.seat===staff.seat
    }
    if(flag.depth>.02){
      const at=pos(plan.lower,0,flag.depth,0)
      maxSide=Math.max(maxSide,Math.hypot(at.x-origin(plan.site).x,at.z-origin(plan.site).z))
    }
    if(flag.planted){
      if(stopped)assert(settled.distanceTo(origin(plan.pivot))<.00001)
      else settled.copy(origin(plan.pivot))
      stopped=true
      if(plan.clock>21.83)break
    }
    feed=Math.max(feed,flag.depth)
  }
  assert(miss&&miss.stroke[0]>=carrier.clearPin&&miss.stroke[1]===0)
  assert(!miss.ready&&!miss.free&&miss.opening===0)
  assert(work.kit?.free&&work.kit.ready)
  assert(handed&&raised&&slid&&seated&&stopped,JSON.stringify({handed,raised,slid,seated,stopped}))
  assert(Math.abs(feed-flagDepth)<.003)
  assert(maxSide<.018,`foot moved ${maxSide} m under load`)
})

test('a time link restores both occupied hands on the walk in, while feeding the tube and during insertion',()=>{
  const m=Mission.field('flag','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map())
  f.draw=(()=>{}) as never
  const scene=new HandSpace()
  const at=[0,.72,2.32,4.29,7.023,11.83,15.79,17.74]
  const cuts:FlagWork[]=[]
  let prior:(Skeleton|undefined)[]=[]
  for(let i=0;i<3400&&!a.flag;i++){
    if(s.hold||i%10===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(.05)
    if(a.work!==job.flag)continue
    const actors=[lead(s),assistant(s)]
    f.reset()
    f.clock=s.age
    const {flag:plan}=equipment(s,f,...actors)
    seismicStation(s,f,actors[1])
    const hands=prior=actors.map((b,id)=>b&&solvePose(b.frame,b.pose,s.age,prior[id],.05))
    scene.begin(s.age,hands,actors.map(b=>b?.pose),rigidContact)
    const next=at[cuts.length]
    if(next!=null&&plan.clock>=next)cuts.push(new FlagWork())
    for(const cut of cuts){
      const first=!cut.flag
      cut.update(s,f,{...plan,carrier:{...plan.carrier}},hands,scene)
      if(first&&plan.clock<2){
        assert.ok(cut.flag?.top.grips.some(g=>g.id===1))
        assert.ok(cut.flag?.bottom.grips.some(g=>g.id===2))
      }
    }
    if(plan.clock>22.41)break
  }
  assert.equal(cuts.length,at.length)
  cuts.forEach(({flag},i)=>{
    assert.equal(flag?.seat,staff.seat,'socket at '+at[i])
    assert.ok(flag.planted&&flag.hinge.latched&&Math.abs(flag.depth-flagDepth)<.003,'plant at '+at[i])
  })
})
