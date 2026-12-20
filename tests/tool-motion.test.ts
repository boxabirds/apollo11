import {meetingEnd,walkOut} from '../src/flight/firstMinutes.ts'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import type {Matrix4} from 'three'
import {carrier,staff} from '../src/data/flagKit.ts'
import {Mission} from '../src/flight/mission.ts'
import {kitGate,unpackDelay} from '../src/flight/flagProgram.ts'
import {job} from '../src/flight/fieldwork.ts'
import {tvSeconds} from '../src/flight/tvDeploy.ts'
import {advanceTool} from '../src/flight/toolMotion.ts'
import {angle,DEG} from '../src/flight/math.ts'
import {stance} from '../src/flight/steps.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame,M,V,Y,child} from '../src/gpu/geometry.ts'
import {pos,origin,type Actor} from '../src/world/fieldKit.ts'
import {toolGrip} from '../src/world/toolGrip.ts'
import {flagAssembly} from '../src/world/flagKit.ts'
import {bundleSide,carryY,receiveY,upperLoad as upper,lowerLoad as pilot} from '../src/world/flagCarrier.ts'
import {lead,assistant} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {staffSlide} from '../src/world/holding.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const standby=M(.37,1.11,.446)
const spin=(a:Matrix4,b:Matrix4)=>{
  const m=a.clone().invert().multiply(b).elements
  return Math.acos(Math.min(1,(m[0]+m[5]+m[10]-1)*.5))
}
const local=(actor:Actor,object:Matrix4)=>actor.frame.clone().invert().multiply(object)
function fixture(){
  const g=stance({x:0,z:0,yaw:0})
  const actor:Actor={frame:M(),pose:{stride:g,step:0,move:0,eva:true}}
  return {actor,g}
}

test('matched step responses settle, preserve the pivot and unwrap the heading on a saved turn',()=>{
  const {actor,g}=fixture()
  const grip=()=>toolGrip(actor,actor.frame.clone().multiply(standby),1,upper)
  assert(grip().equals(standby)) // pre-suspension save
  g.previous.yaw=Math.PI-.135
  actor.frame=Y(g.previous.yaw)
  const step=()=>{
    g.previous.yaw=angle(g.previous.yaw+.014)
    actor.frame=Y(g.previous.yaw)
    advanceTool(g,1/60)
  }
  advanceTool(g,1/60)
  const first=grip()
  let previous=first
  for(let i=0;i<29;i++){
    step()
    const current=grip()
    assert(origin(current).distanceTo(origin(previous))<.014)
    assert(spin(current,previous)<.023)
    previous=current
  }
  const saved=JSON.parse(JSON.stringify(g))
  actor.pose.stride=saved
  assert(grip().equals(previous))
  advanceTool(saved,0)
  assert(grip().equals(previous))
  actor.pose.stride=g
  const shaft=grip().multiply(M(-bundleSide,-carryY,0))
  assert(pos(shaft,bundleSide,carryY,0).distanceTo(origin(grip()))<1e-13)
  assert(spin(local(actor,grip()),standby)>.025)
  for(let i=0;i<180;i++)advanceTool(g,1/60)
  assert(origin(local(actor,grip())).distanceTo(origin(standby))<1e-7)
  assert(spin(local(actor,grip()),standby)<1e-6)
})

test('a hanging centre of mass reverses the tipping moment and both clocks respond to the actual supporting sole',()=>{
  const outputs=[60,120].map(hz=>{
    const {actor,g}=fixture()
    advanceTool(g,1/hz)
    for(let i=1;i<=hz;i++){
      g.previous.z=.65*(i/hz)**2
      actor.frame=M(0,0,g.previous.z)
      g.pads[0].sole.clearance=.05
      g.pads[0].sole.z=.38
      advanceTool(g,1/hz)
    }
    const base=child(actor.frame,.37,1.11,.446)
    const held=toolGrip(actor,base,1,upper)
    const trailing=toolGrip(actor,base,-1,pilot)
    // The sway of the hand now comes from the shoulder (withBody). Left to
    // itself a light load stays with the glove once the step has settled.
    assert(Math.abs(held.elements[12]-.37)<.01)
    assert(held.elements[14]>trailing.elements[14]+.024)
    const suspended=toolGrip(actor,base,1,{...upper,offset:-upper.offset})
    assert(held.elements[6]<suspended.elements[6]-.01)
    assert(toolGrip(actor,base,1,upper,0).equals(base))
    return held
  })
  assert(spin(outputs[0],outputs[1])<.001)
  assert(origin(outputs[0]).distanceTo(origin(outputs[1]))<.001)
})

test('the same pole passes through both gloves before the commander releases, and both sections follow the crossing',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),rest:Matrix4[]=[]
  const motion=[0,0],tip=[0,0],y=[0,0],turn=[0,0]
  let carried=0,shared=0,tab=0,peak=0,last:Skeleton|undefined
  // Include the first minutes outside and the television walk before the flag.
  for(let i=0;i<9000+(tvSeconds+walkOut+meetingEnd)*60;i++){
    if(s.hold||i%30===0&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.done===job.station&&a.work===job.flag&&!a.staging)break
    const elapsed=a.workAt-kitGate
    if(a.done!==job.station&&elapsed<6.09)continue
    const first=lead(s),second=assistant(s)
    assert(second)
    f.reset();f.clock=s.age
    const parts=flagAssembly(s,f,first,second)
    if(elapsed>=6.09&&elapsed<=11.35){
      const rig:Skeleton=solvePose(first.frame,first.pose,s.age,last,1/60)
      if(last)peak=Math.max(peak,spin(last.limbs[1].glove,rig.limbs[1].glove))
      last=rig;tab++
    }
    const handoff=elapsed-unpackDelay
    if(handoff>=13.262&&handoff<=13.35){
      assert(first.pose.right&&second.pose.right)
      assert.equal(first.pose.reachRight,1)
      assert.equal(second.pose.reachRight,1)
      assert(first.pose.right.distanceTo(pos(parts.lower,0,.47,0))<1e-7)
      assert(second.pose.right.distanceTo(pos(parts.lower,0,receiveY,0))<1e-7)
      shared++
    }
    if(a.done!==job.station)continue
    carried++
    for(const [j,object] of [parts.upper,parts.lower].entries()){
      const actor:Actor=j?second:first
      const grip=actor.pose[j?'right':'left']
      // Waiting, the pilot lets the staff slide down through his glove (holding.ts).
      const height:number=j?receiveY+staffSlide(second):carryY
      const side=j?0:bundleSide
      assert(grip&&grip.distanceTo(pos(object,side,height,0))<1e-8)
      const frame=local(actor,object),before=rest[j]??=frame
      const hand=pos(frame,side,height,0)
      const idle=pos(before,side,height,0)
      motion[j]=Math.max(motion[j],hand.distanceTo(idle))
      tip[j]=Math.max(tip[j],origin(frame).distanceTo(origin(before)))
      y[j]=Math.max(y[j],Math.abs(hand.y-idle.y))
      turn[j]=Math.max(turn[j],spin(frame,before))
    }
    assert(Math.abs(parts.carrier.opening-carrier.guide)<1e-8)
  }
  assert(tab>300&&shared>=5&&carried>390)
  assert(peak<14*DEG,'one-frame left wrist turn '+peak/DEG)
  for(let i=0;i<2;i++){
    // Measured in the ground frame. The grip now also rides the shoulder's bob.
    assert(motion[i]>.034&&motion[i]<.2,'motion '+motion)
    assert(y[i]>.009&&tip[i]>.035&&turn[i]>2.5*DEG,[y,tip,turn].join(' '))
  }
})
