import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Ray,type Vector3} from 'three'
import glove from '../src/data/glove.json' with {type:'json'}
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {DEG} from '../src/flight/math.ts'
import {job,strokesAt,pullAt} from '../src/flight/fieldwork.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment} from '../src/world/moonwalk.ts'
import {fieldCamera,SurveyLens} from '../src/world/fieldCamera.ts'
import {World} from '../src/world/world.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {jointAngles} from '../src/world/handPose.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {tubeTop} from '../src/world/driveTube.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const dt=1/60
const anchor=(arm:Skeleton['limbs'][number])=>V(...glove.anchor).applyMatrix4(arm.glove)
const realistic=(angle:number,limit:number,part:string,t:number)=>
  assert(Math.abs(angle)<limit*DEG,part+' '+angle/DEG+'° at '+t)

test('both core walks carry the hammer with a relaxed wrist and leave the working end in view',()=>{
  const m=Mission.field('cores','easy'),s=m.s,a=s.astronaut
  const lens=new SurveyLens()
  const w:World=Object.assign(Object.create(World.prototype),{lens,mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0})
  const f=new Frame(new Map()),cam=f.cam,counts=[0,0]
  let last:Skeleton|undefined,rays=0
  for(let i=0;i<15000&&a.done<job.coreB;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(dt)
    if(a.work<job.coreA||a.staging||a.workAt>23.4){last=undefined;continue}
    const t=a.workAt
    f.reset();f.clock=s.age
    const cdr=lead(s),lmp=assistant(s)!
    const field=equipment(s,f,cdr,lmp),{tube,head}=field.core
    const rig:Skeleton=solvePose(lmp.frame,lmp.pose,s.age,last,dt)
    last=rig
    if(t>2.32&&t<6.29||t>18.88&&t<23.35){
      const right=rig.limbs[0],angles=jointAngles(rig.chest,right)
      realistic(angles.roll,45,'forearm',t)
      realistic(angles.flexion,26,'wrist',t)
      realistic(angles.radial,27,'deviation',t)
      realistic(angles.outward,53,'abduction',t)
      assert(anchor(right).distanceTo(lmp.pose.right!)<.0001)
      assert(anchor(rig.limbs[1]).distanceTo(lmp.pose.left!)<.0001)
      if(t>18.88)assert(origin(tube!).y>lmp.pose.left!.y+.18,'open bit must remain raised')
      counts[a.work-job.coreA]++
    }
    const strike=t>=strokesAt&&t<=pullAt,extract=t>=pullAt+.95&&t<20.26
    if(!strike&&!extract)continue
    const targets=strike?[pos(tube!,0,tubeTop,0),origin(head!)]:[origin(tube!)]
    for(const aspect of [1472/848,390/844,844/390]){
      w.aspect=aspect
      const view={at:origin(cdr.frame),eye:origin(cdr.frame).add(V(-2,1,4)),fov:55}
      lens.work.track(s,0)
      fieldCamera(f,s,view,aspect,cdr,field,lens)
      w.look(f,view.at,view.eye,view.fov);w.frameCamera(f,s)
      for(const target of targets){
        const point=cam.ndc(target)
        assert(Math.abs(point.x)<.71&&point.y>-.49&&point.y<.79,'outside action area at '+t+' '+point.toArray())
        const dir=target.clone().sub(cam.eye),length=dir.length()
        const ray=new Ray(cam.eye,dir.normalize())
        function clear(from:Vector3,to:Vector3,radius:number){
          const at=V(),d2=ray.distanceSqToSegment(from,to,at)
          assert(at.distanceTo(cam.eye)>=length||d2>radius*radius,'obstruction at '+t)
        }
        // 300 mm wide foil plus the staff and reel, then the pilot's
        // two upper arms, sleeves, gloves and visor in the actual pose.
        clear(origin(field.wind.reel),origin(field.wind.foot),.19)
        clear(origin(rig.helmet),pos(rig.helmet,0,0,.04),.165)
        for(const arm of rig.limbs){
          const elbow=origin(arm.arm.lower),wrist=origin(arm.wrist)
          clear(arm.shoulder,elbow,.099)
          clear(elbow,wrist,.081)
          clear(wrist,anchor(arm),.064)
        }
        rays++
      }
    }
  }
  assert(counts.every(n=>n>430)&&rays>6000)
})

test('loaded and empty sampling tools follow both gloves on the outbound and return walks',()=>{
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut,f=new Frame(new Map())
  const counts=[0,0]
  let last:Skeleton|undefined
  for(let i=0;i<12000&&a.done<job.seal;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(dt)
    if(a.work===job.seal&&!a.staging)break
    f.reset();f.clock=s.age
    const actor=lead(s)
    equipment(s,f,actor,assistant(s))
    const rig:Skeleton=solvePose(actor.frame,actor.pose,s.age,last,dt)
    last=rig
    if(!a.move||a.done<job.tools||a.work&&!a.staging)continue
    for(const [j,arm] of rig.limbs.entries()){
      const angles=jointAngles(rig.chest,arm),pose=actor.pose
      realistic(angles.elevation,69,'shoulder elevation',s.age)
      realistic(angles.flexion,30,'wrist flexion',s.age)
      const goal=j?pose.left:pose.right,axis=j?pose.leftAxis:pose.rightAxis
      assert(goal&&axis)
      assert(anchor(arm).distanceTo(goal)<.0001)
      const dot=V(1).transformDirection(arm.glove).dot(axis)
      assert((j?Math.abs(dot):dot)>Math.cos(2*DEG))
    }
    counts[a.done-job.tools]++
  }
  assert(counts.every(n=>n>100))
})
