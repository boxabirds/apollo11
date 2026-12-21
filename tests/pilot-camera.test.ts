// E22 and E27. Lunar Surface Journal, "Mobility and Photography": at
// 110:24:35 the pilot takes the data camera from the equipment table, and
// with it in his right hand photographs undisturbed soil (AS11-40-5876,
// about 110:25:49), plants his right boot in it (110:26:05), photographs
// the print (5877, 5878), sets his boot just beyond it and photographs
// that (5879, 5880, about 110:27:02). At 110:52:16 he hands it back to the
// commander. There is one camera throughout.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {fieldClock} from '../src/flight/operations.ts'
import {bulkLegs,printPatch} from '../src/flight/errands.ts'
import {exchanges} from '../src/flight/inspection.ts'
import {DEG} from '../src/flight/math.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {cameraFrame,cameraGrip,leftGrip} from '../src/world/dataCamera.ts'
import {gripOn} from '../src/world/handLoad.ts'
import {handoverFrame} from '../src/world/pilotCamera.ts'
import {origin,place} from '../src/world/fieldKit.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const met=(h:number,m:number,s:number)=>h*3600+m*60+s
const dt=1/30
const aimed=15 // degrees: the lens on the soil it photographs
const late=60 // s on the mission clock either side of the record
const reachDone=.9999

test('the pilot takes the camera, photographs his bootprints with it in his right hand, and hands it back',()=>{
  const m=Mission.field('bulk','easy'),s=m.s,a=s.astronaut
  m.setAutoPlay(true)
  const counted=new Map<string,number>()
  const f=new Frame(new Map())
  f.draw=id=>{counted.set(String(id),(counted.get(String(id))??0)+1)}
  let prior:ReturnType<typeof V>|undefined,giver=false
  const swaps:number[]=[]
  const rigs:(Skeleton|undefined)[]=[undefined,undefined]
  const problems:string[]=[]
  let taken=Infinity,pristine=true,both=[0,0],pictures:{task:string,at:number,off:number}[]=[]
  let lastLeg=-1,lastT=0,mounted=0
  for(let i=0;i<40000&&a.done<job.inspection;i++){
    if(s.hold)m.proceed()
    m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
    if(a.work!==job.bulk&&a.work!==job.inspection||a.staging)continue
    counted.clear()
    const cdr=lead(s),lmp=assistant(s)
    equipment(s,f,cdr,lmp)
    // One camera: on the table, or with one of them.
    const n=(counted.get('filmBody')??0)+Number(!!cdr.pose.camera)+Number(!!lmp?.pose.camera)
    if(n!==1)problems.push(n+' cameras at '+a.workAt.toFixed(1))
    mounted=cdr.pose.camera?.mount??0
    if(!lmp)continue
    if(a.pilotCamera&&taken===Infinity)taken=fieldClock(s)
    if(fieldClock(s)<met(110,25,0)&&a.prints.some(p=>p.crew===1&&Math.hypot(p.x-printPatch.x,p.z-printPatch.z)<.25))pristine=false
    const e=a.errand,spot=e&&!e.spot?bulkLegs[e.leg]:undefined
    // The middle of each stop with pictures: where does the lens point?
    if(spot?.camera==='shoot'||spot?.camera==='boot'){
      const mid=spot.camera==='boot'?3:spot.stay/2
      if(e!.t>=mid&&!(e!.leg===lastLeg&&lastT>=mid)&&lmp.pose.camera){
        const rig=rigs[1]=solvePose(lmp.frame,lmp.pose,s.age,rigs[1],dt) as Skeleton
        const lens=cameraFrame(lmp.pose.camera,rig.chest,rig.limbs)
        const ahead=V(0,0,1).transformDirection(lens),eye=origin(lens)
        const target=place(s.descent,{x:printPatch.x+(spot.camera==='boot'?.22:0),z:printPatch.z})
        const off=Math.acos(Math.min(1,ahead.dot(target.sub(eye).normalize())))/DEG
        pictures.push({task:spot.camera,at:fieldClock(s),off})
        assert(lmp.pose.right&&(lmp.pose.reachRight??1)>=reachDone,'his right glove is not on the camera')
      }
    }
    // A count of one is not enough. Compare the rendered camera on
    // opposite sides of each change of hands, including the real gloves.
    const pass=a.work===job.inspection?exchanges.findIndex(x=>a.workAt>=x.take[0]&&a.workAt<x.take[1]):-1
    if(pass>=0){
      const actor=cdr.pose.camera?cdr:lmp
      const camera=actor.pose.camera
      assert(camera)
      const i=Number(actor===lmp)
      const rig=rigs[i]=solvePose(actor.frame,actor.pose,s.age,rigs[i],dt) as Skeleton
      const p=origin(cameraFrame(camera,rig.chest,rig.limbs))
      if(prior&&giver&&actor===cdr){
        assert(p.distanceTo(prior)<.005,'jump on pass '+pass+' at '+a.workAt)
        swaps.push(pass)
      }
      giver=actor===lmp
      prior=p
    }else prior=undefined
    if(a.work===job.inspection&&cdr.pose.left&&(cdr.pose.reachLeft??0)>.9&&lmp.pose.right&&(lmp.pose.reachRight??0)>.9){
      // Check both solved palms against the actual case and the trigger.
      // The centre of the handle lies 174 mm below the lens.
      const h=handoverFrame(s)
      const left=solvePose(cdr.frame,cdr.pose,s.age).limbs[1]
      const right=solvePose(lmp.frame,lmp.pose,s.age).limbs[0]
      if(gripOn(left,h,{point:V(...leftGrip),axis:V(0,1),radius:.036,half:.022})&&
        gripOn(right,h,{point:V(...cameraGrip),axis:V(0,1),radius:.022,half:.012}))
        both[Number(a.workAt>100)]++
    }
    lastLeg=e?.leg??-1;lastT=e?.t??0
  }
  assert.deepEqual(problems,[])
  assert.deepEqual(swaps,[0,1])
  assert(Math.abs(taken-met(110,25,0))<late,'took the camera at '+(taken-met(110,0,0)).toFixed(0)+' s after 110:00')
  assert(pristine,'the patch was trodden before the pictures')
  assert.deepEqual(pictures.map(p=>p.task),['shoot','shoot','boot'])
  for(const p of pictures)assert(p.off<aimed,p.task+': the lens is '+p.off.toFixed(1)+'° off the soil it photographs')
  assert(Math.abs(pictures[0].at-met(110,25,49))<late,'5876 at '+(pictures[0].at-met(110,0,0)).toFixed(0))
  assert(Math.abs(pictures[2].at-met(110,27,1))<late,'5879 at '+(pictures[2].at-met(110,0,0)).toFixed(0))
  // His right boot made a print on the patch.
  assert(a.prints.some(p=>p.crew===1&&Math.hypot(p.x-printPatch.x,p.z-printPatch.z)<.1),'no print on the patch')
  for(const frames of both)assert(frames>3,'the two gloves never held it together: '+both)
  // Back on the commander's chest for the instruments.
  assert(mounted>.99,'on the commander\'s chest at the end: '+mounted)
})
