import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {CoastCrew,unbelted} from '../src/world/coastCrew.ts'
// 28:00 GET: a coast hour in which the record gives none of the three a task or sleep.
const awake=100800
import {Mission} from '../src/flight/mission.ts'
import {GET} from '../src/flight/transfer.ts'
import {entrySeatChange} from '../src/flight/clothing.ts'
import {solvePose,type Pose} from '../src/world/body.ts'
import {body as B} from '../src/flight/locomotion.ts'
import {M,V} from '../src/gpu/geometry.ts'
import type {Matrix4} from 'three'
import type {State} from '../src/flight/state.ts'

const state=(time:number,phase:State['phase'])=>({...new Mission('easy').s,time,phase})
const spot=(m:Matrix4)=>V().setFromMatrixPosition(m)
const couches=[-.61,0,.61]
test('belts come off in the long coasts and are fastened for every burn, docking and the entry',()=>{
  for(const t of [30000,60000,150000,250000])assert(unbelted(state(t,'outward')),String(t))
  // In lunar orbit too, away from the two insertion burns (cabinActivity.ts).
  for(const t of [GET.loi2+3600,GET.loi2+18000])assert(unbelted(state(t,'orbit')),String(t))
  for(const dt of [-1700,-60,0])assert(!unbelted(state(GET.loi2+dt,'orbit')))
  for(const t of [500000,600000,690000])assert(unbelted(state(t,'inward')),String(t))
  for(const at of [GET.outboundFix,GET.loi])for(const dt of [-1700,-60,0])assert(!unbelted(state(at+dt,'outward')))
  for(const at of [GET.inboundFix,GET.sm])for(const dt of [-1700,-60,0])assert(!unbelted(state(at+dt,'inward')))
  assert(!unbelted(state(17000,'outward')),'suited after the extraction')
  for(const p of ['sic','tli','transpose','loi','dock','depart','service','entry','mains'] as const)assert(!unbelted(state(60000,p)),p)
})
const pose=(crew:CoastCrew,seat:number,t:number)=>solvePose(M(couches[seat],0,0),
  {step:0,eva:false,move:0,seated:true,centerSeat:seat===1,drift:crew.drift(seat)} as Pose,t)
const marks=(p:ReturnType<typeof pose>)=>[p.pelvis,p.chest,p.helmet,...p.limbs.flatMap(v=>[v.glove,v.sole])].map(spot)
test('every change of place is a movement, with bones of constant length',()=>{
  const crew=new CoastCrew(),step=1/60
  const s=state(awake,'park')
  // Unbelt, drift, belt up, then trade couches for the entry.
  const stages:[number,State['phase'],number][]=[[awake,'park',1],[awake,'outward',16],[GET.loi-900,'outward',12],[entrySeatChange+10,'inward',14]]
  let last:ReturnType<typeof marks>[]|undefined,clock=10,widest=0
  for(const [time,phase,seconds] of stages){
    s.time=time;s.phase=phase
    for(let t=0;t<seconds;t+=step){
      clock+=step
      crew.update(s,clock)
      const now=[0,1,2].map(i=>{
        const p=pose(crew,i,clock)
        for(const {leg,arm,hip,shoulder} of p.limbs){
          assert(Math.abs(hip.distanceTo(spot(leg.lower))-B.thigh)<1e-6)
          assert(Math.abs(shoulder.distanceTo(spot(arm.lower))-B.humerus)<1e-6)
        }
        return marks(p)
      })
      if(last)now.forEach((list,i)=>list.forEach((p,j)=>{
        const speed=p.distanceTo(last![i][j])/step
        assert(speed<1.5,['seat',i,'mark',j,'speed',speed,phase,t].join(' '))
      }))
      if(phase==='outward')widest=Math.max(widest,now[1][0].distanceTo(V(0,.727,-.03)))
      last=now
    }
    if(phase==='outward'&&time===awake)assert.equal(crew.belts(),0)
  }
  assert(widest>.25,'the middle man floats clear of his couch')
  assert.deepEqual(crew.roles,[2,1,0])
  assert(crew.belts()===1&&[0,1,2].every(i=>!crew.drift(i)))
})
test('men trade couches only when strapped in, where the middle man hides the one on the right',()=>{
  const crew=new CoastCrew(),s=state(awake,'outward')
  crew.update(s,0)
  s.phase='inward';s.time=entrySeatChange+1
  let clock=0
  // Each man first returns to his couch from where he floats, at a human pace.
  while(crew.roles[0]===0&&clock<25)crew.update(s,clock+=.1)
  assert(clock<25,'the exchange happens')
  for(const i of [0,1,2])assert.equal(crew.belts(i),1,'all three strapped in at the exchange')
  // Your own hands change colour by degrees.
  const before=crew.variant(0)
  crew.update(s,clock+=.1)
  assert(Math.abs(crew.variant(0)-before)<.01&&crew.variant(0)>before)
  const eye=V(-.61,.861,.713),man=(i:number)=>pose(crew,i,3)
  const head=(i:number)=>V(0,.174,.02).applyMatrix4(man(i).helmet)
  const ray=head(2).sub(eye).normalize(),to=head(1).sub(eye)
  assert(to.cross(ray).length()<.1,'his head lies behind the middle head')
})
test('the crew keep moving slowly while adrift, and stay inside the cabin',()=>{
  const crew=new CoastCrew(),s=state(awake,'outward')
  crew.update(s,0)
  const seen=[0,1,2].map(()=>({lo:V(9,9,9),hi:V(-9,-9,-9)}))
  for(let t=0;t<240;t+=.5)for(const i of [0,1,2]){
    const p=pose(crew,i,t),head=V(0,.174,.02).applyMatrix4(p.helmet)
    seen[i].lo.min(head);seen[i].hi.max(head)
    // The cone of the pressure shell narrows from 1.79 m at y=.26 to .64 m at y=2.54.
    for(const at of [head,...marks(p)])assert(Math.hypot(at.x,at.z)<1.79-.505*(at.y-.26)-.05,[i,...at.toArray()].join(' '))
  }
  for(const {lo,hi} of seen){
    const span=hi.distanceTo(lo)
    assert(span>.012&&span<.3,String(span))
  }
})
test('after time out of sight, or in a new chapter, the crew are already in place',()=>{
  const crew=new CoastCrew()
  crew.update(state(awake,'outward'),5)
  assert.equal(crew.belts(),0)
  crew.update(state(3000,'park'),5.02)
  assert.equal(crew.belts(),1)
  const s=state(awake,'park')
  crew.update(s,6);s.phase='outward'
  crew.update(s,6.1)
  assert(crew.belts()>.9)
  crew.update(s,12)
  assert.equal(crew.belts(),0)
})
