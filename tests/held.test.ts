import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Matrix4,Triangle} from 'three'
import glove from '../src/data/glove.json' with {type:'json'}
import {Mission} from '../src/flight/mission.ts'
import {setTerrain,ground} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {dataCamera,handOver} from '../src/flight/dataCamera.ts'
import {posing,onTrip,framingEagle} from '../src/flight/crater.ts'
import {bothAt,freeAt,offAt,rightAt} from '../src/flight/firstStep.ts'
import {neutral,type Input} from '../src/flight/state.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment,firstDescent,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {cameraFrame,chestMount,cameraGrip,leftGrip} from '../src/world/dataCamera.ts'
import {tiedownHook} from '../src/world/tether.ts'
import {bagAt,jettisonBag} from '../src/world/jettison.ts'
import {origin,pos,type Actor} from '../src/world/fieldKit.ts'
import {lowerStage,surfaceFrame} from '../src/world/lander.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const dt=1/60
// Record every draw, as the renderer would, without a GPU.
const meshes=new Proxy(new Map(),{get:(t,k)=>k==='get'?(id:string)=>({id}):Reflect.get(t,k)})
const frame=()=>new Frame(meshes as never)
const anchor=(arm:Skeleton['limbs'][number])=>V(...glove.anchor).applyMatrix4(arm.glove)
const sd=(x:number[])=>{
  const mean=x.reduce((p,q)=>p+q,0)/x.length
  return Math.sqrt(x.reduce((p,q)=>p+(q-mean)**2,0)/x.length)
}
const drawn=(f:Frame,name:string)=>{
  const list=[]
  for(let i=0;i<f.count;i++)if(f.names[i]===name)list.push(V(f.instances[i*24+12],f.instances[i*24+13],f.instances[i*24+14]))
  return list
}
const auto=(m:Mission,i:number)=>{
  const s=m.s,a=s.astronaut
  if(s.hold)m.proceed()
  else if(a.ladder>=1&&!a.move&&!a.work&&i%30===0)m.act()
  m.step(dt)
}

/** Heights of one glove and its shoulder above the ground frame while a
 * crew member walks with a load in that hand. */
function carry(start:'basalt'|'cores'|'station'|'science',pilot:boolean,when:(m:Mission)=>boolean,until:(m:Mission)=>boolean,relaxed=true){
  const m=Mission.field(start,'easy'),s=m.s,f=frame()
  let last:Skeleton|undefined
  const hands:number[][]=[[],[]],shoulders:number[][]=[[],[]]
  for(let i=0;i<20000&&!until(m);i++){
    auto(m,i)
    f.reset();f.clock=s.age
    const cdr=lead(s),lmp=assistant(s)
    equipment(s,f,cdr,lmp)
    if(start==='science'&&when(m))seismicStation(s,f,lmp) // it gives the pilot's left glove its handle
    const actor=pilot?lmp:cdr
    if(!actor){last=undefined;continue}
    const rig=last=solvePose(actor.frame,actor.pose,s.age,last,dt) as Skeleton
    if(!when(m)||relaxed&&(actor.pose.carrying??0)<.99||actor.pose.move<.4)continue
    const y=actor.frame.elements[13]
    for(const [j,arm] of rig.limbs.entries()){
      const goal:typeof actor.pose.left=j?actor.pose.left:actor.pose.right
      if(!goal||((j?actor.pose.reachLeft:actor.pose.reachRight)??1)<(relaxed?.9995:.9))continue
      // The solver backs a glove off a thick shaft until the fingers lie on
      // its surface instead of inside it: 8 to 11 mm on the furled flag
      // (25 mm radius), 4 to 5 mm on the lower staff. It reports that
      // offset, so the glove can be held to its true place within 1 mm.
      const off=('contactOffset' in arm?arm.contactOffset:undefined)??V()
      const radius:number=(j?actor.pose.radiusLeft:actor.pose.radiusRight)??0
      const miss=anchor(arm).distanceTo(goal.clone().add(off))
      assert(miss<.001,'the glove leaves its grip by '+miss+' at '+s.age)
      assert(off.length()<=(relaxed?.001:radius),'the glove stands '+off.length()+' off a shaft of radius '+radius+' at '+s.age)
      hands[j].push(goal.y-y)
      shoulders[j].push(arm.shoulder.y-y)
    }
  }
  return {hands,shoulders}
}
function rides({hands,shoulders}:ReturnType<typeof carry>,j:number,label:string,most=1.25,apart=.6){
  assert(hands[j].length>120,label+' was not carried for long enough: '+hands[j].length)
  const bob=sd(shoulders[j]),gap=sd(hands[j].map((h,i)=>h-shoulders[j][i]))
  // Before this the load kept its height while the shoulders bobbed, so
  // the gap varied as much as the shoulders did and the hand not at all.
  assert(bob>.012,label+': the walk has no bob to follow')
  assert(sd(hands[j])>.6*bob,label+' glides at a constant height: '+sd(hands[j])+' against '+bob)
  assert(gap<apart*bob,label+' moves apart from the shoulder: '+gap+' against '+bob)
  // Nothing swings further than the body that carries it, give or take.
  assert(sd(hands[j])<most*bob,label+' moves more than its carrier: '+sd(hands[j])+' against '+bob)
}

test('tongs and weigh bag ride on the commander’s shoulders on the walk to the rock',()=>{
  const walk=carry('basalt',false,m=>m.s.astronaut.done===job.tools&&(!m.s.astronaut.work||m.s.astronaut.staging),
    m=>m.s.astronaut.work===job.basalt&&!m.s.astronaut.staging)
  rides(walk,0,'tongs')
  rides(walk,1,'weigh bag')
})
test('core tube and hammer ride on the pilot’s shoulders in the lope to the core site',()=>{
  const walk=carry('cores',true,m=>m.s.astronaut.work===job.coreA&&m.s.astronaut.workAt<6.3,m=>m.s.astronaut.workAt>6.4||m.s.astronaut.done>=job.coreA)
  rides(walk,1,'core tube')
  rides(walk,0,'hammer')
})

test('both experiment packages ride on the pilot’s shoulders across to the site',()=>{
  const walk=carry('science',true,m=>m.s.astronaut.done===job.fetch&&!m.s.astronaut.work&&m.s.astronaut.carryTime>2,
    m=>m.s.astronaut.done>=job.reflector||m.s.astronaut.work===job.reflector&&!m.s.astronaut.staging,false)
  // A guard also lifts each case clear of the ground and of the passing
  // boot, a slow drift on top of the bob. So test the share of the
  // shoulder's own rise and fall that each handle takes up.
  for(const [j,label] of ['reflector','seismometer'].entries()){
    const h=walk.hands[j],sh=walk.shoulders[j]
    assert(h.length>120,label+' was not carried for long enough: '+h.length)
    const mean=(x:number[])=>x.reduce((p,q)=>p+q,0)/x.length,a=mean(h),b=mean(sh)
    const share=h.reduce((p,q,i)=>p+(q-a)*(sh[i]-b),0)/sh.reduce((p,q)=>p+(q-b)**2,0)
    assert(share>.7&&share<1.2,label+' takes up '+share+' of the shoulder’s bob')
  }
})
test('the two halves of the flag staff ride on the shoulders on the way to the flag site',()=>{
  const walk=carry('station',false,m=>m.s.astronaut.done===job.station&&!m.s.astronaut.work,m=>m.s.astronaut.done>=job.flag,false)
  rides(walk,1,'upper staff')
  const pilot=carry('station',true,m=>m.s.astronaut.done===job.station&&!m.s.astronaut.work,m=>m.s.astronaut.done>=job.flag,false)
  rides(pilot,0,'lower staff')
})

/** Drive the commander, box in both hands, through `legs` under player
 * control. For each leg after its first half second: the standard
 * deviation of the shoulders' height and the share of it the box takes. */
function boxLegs(m:Mission,legs:[string,number,Partial<Input>][]){
  const s=m.s,a=s.astronaut,f=frame()
  let last:Skeleton|undefined
  const result:{label:string,bob:number,share:number,box:number}[]=[]
  for(const [label,seconds,input] of legs){
    const box:number[]=[],shoulders:number[]=[]
    for(let i=0;i<seconds/dt;i++){
      m.step(dt,{...neutral(),...input})
      assert(a.done===job.seal&&!a.work,'the box was put down')
      f.reset();f.clock=s.age
      const cdr=lead(s)
      const field=equipment(s,f,cdr,assistant(s))
      const rig=last=solvePose(cdr.frame,cdr.pose,s.age,last,dt) as Skeleton
      for(const arm of rig.limbs){
        const goal=arm.k>0?cdr.pose.left:cdr.pose.right
        assert(goal&&anchor(arm).distanceTo(goal)<.001,'a glove leaves its handle at '+s.age)
      }
      if(i<30)continue // the first half second is the change of pace
      const y=cdr.frame.elements[13]
      box.push(origin(field.station.bulkBox).y-y)
      shoulders.push((rig.limbs[0].shoulder.y+rig.limbs[1].shoulder.y)/2-y)
    }
    const mean=(x:number[])=>x.reduce((p,q)=>p+q,0)/x.length,b=mean(box),c=mean(shoulders)
    const share=box.reduce((p,q,i)=>p+(q-b)*(shoulders[i]-c),0)/shoulders.reduce((p,q)=>p+(q-c)**2,0)
    result.push({label,bob:sd(shoulders),share,box:sd(box)})
  }
  return result
}
function ridesWithShoulders({label,bob,share,box}:ReturnType<typeof boxLegs>[number],when=''){
  if(label==='stop')return
  assert(bob>.01,label+when+': no bob to follow, '+bob)
  // It floated at 0.6 to 0.8, with a spring near the pace of a stride
  // and a trunk that leaned away from the box on every step.
  assert(share>.8&&share<1.1,label+when+': the box takes up '+share+' of the shoulders’ bob')
  assert(box<1.15*bob,label+when+': the box moves more than its carrier')
}
const boxWalk:[string,number,Partial<Input>][]=[['walk',6,{z:-1}],['turning walk',2,{z:-1,turn:1}],['walk on',4,{z:-1}],['stop',2,{}],
  ['lope',7,{z:-1,run:true}],['turning lope',2.5,{z:-1,run:true,turn:-1}],['lope on',5,{z:-1,run:true}],['stop',3,{}],['backwards',3,{z:1}],['sideways',3,{x:1}]]

test('the sample box in both hands rises and falls with the shoulders, at a walk and in the lope, under player control',()=>{
  for(const leg of boxLegs(Mission.field('boarding','easy'),boxWalk))ridesWithShoulders(leg)
})

test('the sample box follows the shoulders whatever the commander was doing when the walk began',()=>{
  // Arrival states differ with whatever came before: still settling,
  // standing a while, mid-stride at a walk or a lope, turning, stepping
  // back or sideways. The walk's bob and the carry must not depend on it.
  const m=Mission.field('boarding','easy')
  const before:[string,number,Partial<Input>][]=[['still braking',0,{}],['after standing',1,{}],['after a long stand',1.7,{}],
    ['mid-stride',.5,{z:-1}],['a stride later',1.3,{z:-1}],['two strides later',2.1,{z:-1}],['from a lope',1,{z:-1,run:true}],
    ['from a step back',1,{z:1}],['from a side step',1,{x:1}],['from a turn on the spot',1,{turn:1}]]
  const faults:string[]=[]
  for(const [when,seconds,input] of before){
    m.retry()
    for(let i=0;i<seconds/dt;i++)m.step(dt,{...neutral(),...input})
    for(const leg of boxLegs(m,boxWalk.slice(0,7)))try{ridesWithShoulders(leg,' '+when)}catch(e){faults.push((e as Error).message)}
  }
  assert.deepEqual(faults,[])
})

test('the data camera is worn on the chest, set on the table for the bulk sample and taken back from the pilot',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=frame()
  const seen=new Set<string>()
  let last:Skeleton|undefined,worn=0,carried=0,free=0
  for(let i=0;i<400000&&a.done<job.board;i++){
    auto(m,i)
    const plan=dataCamera(s)
    const stage=a.ladder<1?'ladder':a.work&&!a.staging?'job'+a.work:'after'+a.done
    seen.add(stage+':'+plan.to+(plan.u<1?'*':''))
    const moving=plan.u>0&&plan.u<1&&plan.to!=='line'
    const running=onTrip(s)&&a.tripTime>0
    if(!moving&&!running){last=undefined;continue}
    f.reset();f.clock=s.age
    const cdr=lead(s),lmp=assistant(s)
    equipment(s,f,cdr,lmp)
    const rig=last=solvePose(cdr.frame,cdr.pose,s.age,last,dt) as Skeleton
    const camera=cdr.pose.camera
    // From the pilot: his until the commander's glove is on it (pilot-camera.test.ts).
    if(!camera&&plan.from==='pilot'&&plan.u<handOver.commander[0]){assert(lmp?.pose.camera,'nobody has the camera at '+stage);last=undefined;continue}
    assert(camera,'no camera on the commander at '+stage)
    assert(!lmp?.pose.camera,'the pilot has it too at '+stage)
    const body=cameraFrame(camera,rig.chest,rig.limbs)
    assert.equal(drawn(f,'filmBody').length,0,'a second camera is drawn at '+stage)
    if(running){
      // The Hasselblad rides on its bracket except for the return
      // photograph. The left glove now carries the stereo camera.
      if(camera.held){
        assert(framingEagle(a)&&camera.hand<0&&cdr.pose.right)
        // Grip and mount share the load as he raises the camera.
        if(camera.mount===0)assert(pos(body,...cameraGrip).distanceTo(anchor(rig.limbs[0]))<.001)
      }else assert(origin(body).distanceTo(origin(chestMount(rig.chest)))<1e-9)
      if(!posing(s)){
        if(!framingEagle(a)){assert(!cdr.pose.right);free++}
        if(a.gold){
          assert(cdr.pose.left&&anchor(rig.limbs[1]).distanceTo(cdr.pose.left)<.012)
          assert.equal(drawn(f,'closeupCamera').length,1)
        }else assert(!cdr.pose.left)
      }
      worn++
    }else if(camera.held===1&&camera.mount===0){
      // The left glove takes it from the pilot by its other side.
      const left=camera.hand>0,grip=pos(body,...left?leftGrip:cameraGrip),hand=anchor(rig.limbs[left?1:0])
      assert(grip.distanceTo(hand)<.001,'the camera leaves the glove at '+stage+' by '+grip.distanceTo(hand))
      carried++
    }
  }
  for(const key of ['ladder:cabin','job1:chest','job2:chest','job3:chest','job4:table*','job4:table','job4:pilot','job5:chest*','job5:table*','job5:pilot','job6:chest','job7:chest','job11:chest','job12:table*','job12:table'])
    assert(seen.has(key),'missing '+key+' in '+[...seen].join(' '))
  assert(worn>1500&&free>1000&&carried>60,[worn,free,carried].join())
})

test('first step: one glove off, square to Eagle, both gloves on the rails for the knee bends, tethered throughout',()=>{
  const s=Mission.start('eva','easy').s,f=frame()
  let bends=0,dipped=false,hooked=0
  for(let j=0;j<offAt*30;j++){
    const t=j/30,q=firstDescent(s,t),{pose}=q
    if(t>freeAt&&t<bothAt-.72)assert(!(pose.reachRight??0),'right glove still on the rail at '+t)
    if(t>rightAt&&t<freeAt-.5)assert.equal(pose.reachRight,1)
    if(t>bothAt+.05&&t<offAt-1.3){
      assert.equal(pose.reachRight,1,'right glove at '+t)
      assert.equal(pose.reachLeft,1,'left glove at '+t)
      assert(Math.abs(pose.trunkYaw??0)<.01,'still turned away at '+t)
      const rig=solvePose(q.frame,pose,t) as Skeleton
      for(const arm of rig.limbs)assert(anchor(arm).distanceTo(arm.k>0?pose.left!:pose.right!)<.001,'cannot reach the rail at '+t)
      const low=(pose.crouch??0)>.2
      if(low&&!dipped)bends++
      dipped=low
    }
    // The strap runs from the hatch to the hook on his chest.
    s.astronaut.exitTime=t;s.astronaut.ladder=t/offAt
    f.reset()
    const actor:Actor={frame:q.frame,pose}
    equipment(s,f,actor)
    const line=drawn(f,'cable')
    if(line.length){
      const chest=(solvePose(q.frame,pose,0) as Skeleton).chest
      const hook=drawn(f,'lecHook')[0]
      assert(hook&&hook.distanceTo(tiedownHook(chest))<.16,'the strap misses the chest at '+t)
      hooked++
    }
  }
  assert.equal(bends,2)
  assert(hooked>offAt*30*.95,'tethered for only '+hooked+' samples')
})

test('the jettison bag falls from the porch and stays beside the descent stage',()=>{
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,f=frame(),d=s.descent
  const heights:number[]=[]
  let before=0
  for(let i=0;i<6000&&a.ladder<1;i++){
    auto(m,i)
    f.reset()
    const bag=jettisonBag(s,f)
    assert(bag)
    const height=pos(bag,0,.225,0).y
    if(a.exitTime<bagAt){assert(height>d.floor+3,'supported until release');before++;continue}
    heights.push(height)
  }
  assert(before>100&&heights.length>600)
  assert(heights[0]>d.floor+3,'it starts at the porch')
  for(let i=1;i<200;i++)assert(heights[i]<=heights[i-1]+1e-9||heights[i-1]<heights[0]-2.5,'it only falls until it lands')
  f.reset()
  const p=pos(jettisonBag(s,f)!,0,.225,0)
  const x=p.x-d.x,z=p.z-d.z
  // AS11-40-5850: on the commander's side, clear of the stage and the pad.
  assert(z<-1.8&&z>-3&&x>2.4&&x<4,'rest at '+x+','+z)
  assert(Math.abs(p.y-.225-ground(p.x,p.z))<.05)
})

test('the sampler ring is flicked from the north side to rest under the south side of Eagle',()=>{
  const m=Mission.field('contingency','easy'),s=m.s,a=s.astronaut,f=frame(),d=s.descent
  let thrown:ReturnType<typeof origin>|undefined,ring=V()
  // Eagle's legs as drawn, triangle by triangle. They do not move.
  const gear=frame(),legs:Triangle[]=[]
  lowerStage(gear,surfaceFrame(d.x,d.floor,d.z),2,0,true,d.impact)
  for(let i=0;i<gear.count;i++)if(['strut','truss','strutPair','stair','piston','shoe'].includes(gear.names[i])){
    const at=new Matrix4().fromArray(gear.instances,i*24)
    const b=gunzipSync(readFileSync('public/assets/models/'+gear.names[i]+'.mesh')),n=b.readUInt32LE(4),base=16+24*n
    const p=(j:number)=>V(b.readFloatLE(16+24*j),b.readFloatLE(20+24*j),b.readFloatLE(24+24*j)).applyMatrix4(at)
    for(let j=0;j<b.readUInt32LE(8);j+=3)legs.push(new Triangle(p(b.readUInt32LE(base+4*j)),p(b.readUInt32LE(base+4*j+4)),p(b.readUInt32LE(base+4*j+8))))
  }
  let clear=Infinity
  const nearest=V()
  for(let i=0;i<9000&&a.done<job.contingency;i++){
    auto(m,i)
    f.reset();f.clock=s.age
    const field=equipment(s,f,lead(s),assistant(s))
    const p=origin(field.early.ring)
    if(thrown)for(const t of legs)clear=Math.min(clear,t.closestPointToPoint(p,nearest).distanceTo(p))
    // It leaves the glove at a few metres a second.
    if(!thrown&&i&&p.distanceTo(ring)/dt>2.5)thrown=ring
    ring=p
  }
  for(let i=0;i<400;i++){
    auto(m,i+1)
    f.reset();f.clock=s.age
    ring=origin(equipment(s,f,lead(s),assistant(s)).early.ring)
  }
  assert(thrown)
  const from={x:thrown.x-d.x,z:thrown.z-d.z},to={x:ring.x-d.x,z:ring.z-d.z}
  const flown=Math.hypot(to.x-from.x,to.z-from.z)
  assert(from.z>2&&from.z<3.4,'thrown from '+from.z)
  // Journal 109:36:07: about 5.5 m, north to south, to a point a little
  // nearer the centreline than the secondary struts, 2.76 m out.
  assert(to.z<-1.2&&to.z>-2.76,'rest '+to.x+','+to.z)
  assert(Math.abs(to.x)<2.9,'not under the spacecraft: '+to.x)
  assert(flown>5&&flown<6,'flew '+flown)
  assert(ring.y-ground(ring.x,ring.z)<.08)
  // It flew through the front leg's secondary strut, 2 mm from its
  // centre line. The hoop is 50 mm in radius.
  const hoopRadius=.05
  assert(legs.length>1000&&clear>hoopRadius+.1,'the ring passes '+clear+' m from a leg')
})
