import {solvePose} from '../src/world/body.ts'
import {windPhoto} from '../src/flight/windTimes.ts'
import {meetingEnd,walkOut} from '../src/flight/firstMinutes.ts'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {Ray,type Matrix4,type Vector3} from 'three'
import {job,tasks} from '../src/flight/fieldwork.ts'
import {cdrStation,tableYaw} from '../src/flight/mesa.ts'
import {walkOffset} from '../src/world/chase.ts'
import {capturePose} from '../src/world/cameraPath.ts'
import {tvSeconds} from '../src/flight/tvDeploy.ts'
import {Mission} from '../src/flight/mission.ts'
import {DEG} from '../src/flight/math.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {fieldCamera,SurveyLens} from '../src/world/fieldCamera.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {lowerStage,surfaceFrame} from '../src/world/lander.ts'
import {equipment,lead,assistant} from '../src/world/moonwalk.ts'
import {World} from '../src/world/world.ts'
import {SightMesh} from './sight-line.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
test('the panorama to collector to flag move decelerates at the pin and never threads the lens through the bracket',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),lens=new SurveyLens()
  const w:World=Object.assign(Object.create(World.prototype),{lens,mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0})
  const obstacles=['stair','strut','strutPair','truss','flagBracket','flagPin','flagWrap','piston','shoe','flagSpring']
  const suit=['helmet','lifeSupport','torso'].map(name=>SightMesh.read(name))
  const shapes=new Map(obstacles.map(id=>[id,SightMesh.read(id)]))
  const meshes:[SightMesh,Matrix4][]=[]
  f.draw=(id,frame)=>{
    const shape=typeof id==='string'&&shapes.get(id)
    if(shape)meshes.push([shape,frame])
  }
  const craft=surfaceFrame(s.descent.x,s.descent.floor,s.descent.z)
  const last=new Map<number,Vector3>()
  let angles=0,rays=0,peak=0,time=0
  // Allow for the descent photos, jumps, plaque and the television walk.
  for(let i=0;i<8000+(tvSeconds+walkOut+meetingEnd)*60;i++){
    if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/60)
    if(a.work!==job.station||a.staging||a.workAt<18&&!a.windAt)continue
    const t=a.workAt
    if(t>58.25)break
    f.reset();f.clock=s.age;f.mode=3;meshes.length=0
    const actor=lead(s),pilot=assistant(s)
    if(t>54.52)lowerStage(f,craft,2,0,true,s.descent.impact)
    const field=equipment(s,f,actor,pilot)
    const watch=a.windAt&&a.windAt>59&&a.windAt<80?solvePose(actor.frame,actor.pose,s.age):undefined
    for(const aspect of [390/844,1472/848,844/390]){
      const view={at:origin(actor.frame),eye:origin(actor.frame).add(V(-2,1,4)),fov:55}
      lens.work.track(s,0)
      fieldCamera(f,s,view,aspect,actor,field,lens)
      w.aspect=aspect;w.look(f,view.at,view.eye,view.fov);w.frameCamera(f,s)
      const eye=f.cam.eye,look=f.cam.target,axis=look.clone().sub(eye)
      const previous=last.get(aspect)
      if(previous){
        angles++
        const speed=axis.angleTo(previous)*60/DEG
        if(speed>peak){peak=speed;time=t}
      }
      last.set(aspect,axis)
      if(t>8.58&&t<11.6&&a.windAt){
        // Both lifting loops must stay in the picture.
        for(const glove of [pilot!.pose.left!,pilot!.pose.right!]){
          const h=glove.clone().applyMatrix4(f.cam.vp)
          assert(Math.abs(h.x)<.94&&Math.abs(h.y)<.8&&h.z>0&&h.z<1,'glove '+h.toArray()+' at '+t+' aspect '+aspect)
        }
      }
      if(watch){
        const u=a.windAt!
        const suitFrame=[watch.helmet,watch.chest,watch.chest]
        assert(eye.distanceTo(origin(watch.chest))>.91,'crossed camera track at '+u)
        for(const [i,mesh] of suit.entries())for(const target of [pos(pilot!.frame,0,1.27,0),origin(field.wind.head)]){
          const hidden=mesh.obstruction(suitFrame[i],eye,target)
          assert(!hidden,hidden+' at '+u+' aspect '+aspect)
        }
      }
      if(windPhoto(a)){
        // See the photographer as well as the collector during both shots.
        for(const subject of [pos(actor.frame,0,1.52,0),pos(pilot!.frame,0,1.27,0),origin(field.wind.head)]){
          const h=subject.applyMatrix4(f.cam.vp)
          assert(Math.abs(h.x)<.95&&Math.abs(h.y)<.8&&h.z>0&&h.z<1,'picture '+h.toArray()+' at '+t+' aspect '+aspect)
        }
      }
      if(t<=54.52)continue
      assert(meshes.some(([mesh])=>mesh.name==='flagBracket'))
      rays++
      // The staff itself is the focus. A centre ray should never
      // be intercepted by the wrap, mounting bracket or ladder ahead.
      const ahead=Math.min(.88,axis.length()-.082)
      for(const [shape,frame] of meshes){
        const inv=frame.clone().invert()
        const ray=new Ray(eye.clone().applyMatrix4(inv),axis.clone().transformDirection(inv))
        const hit=shape.firstHit(ray)
        if(hit)assert(ray.origin.distanceTo(hit)>ahead,shape.name+' at '+t+' aspect '+aspect)
      }
    }
  }
  assert(rays>660&&angles>7100)
  assert(peak<104,'peak camera turn '+peak+'°/s at '+time)
})

test('the director keeps its turn as the sampling bag rises opposite the walking camera',()=>{
  const s=new Mission('easy').s,a=s.astronaut
  s.phase='eva';s.age=1800
  Object.assign(a,cdrStation,{heading:tableYaw,ladder:1,pilotAt:15,done:job.coreB,work:job.tools,staging:false})
  const f=new Frame(new Map()),lens=new SurveyLens()
  const w:World=Object.assign(Object.create(World.prototype),{lens,mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0})
  f.draw=()=>{}
  const radius=Math.hypot(walkOffset.x,walkOffset.z)
  const last=new Map<string,ReturnType<typeof capturePose>>()
  for(let i=0;i/30<tasks[job.tools-1].seconds;i++){
    f.reset();f.clock=a.workAt=i/30
    const actor=lead(s),field=equipment(s,f,actor)
    const center=origin(actor.frame).add(V(0,1.03,0))
    for(const aspect of [390/844,16/9])for(let j=-180;j<180;j+=5){
      const offset=V(radius*Math.sin(j*DEG),walkOffset.y,radius*Math.cos(j*DEG))
      const shot={at:center.clone(),eye:offset.add(center),fov:47}
      fieldCamera(f,s,shot,aspect,actor,field,lens)
      w.aspect=aspect;w.look(f,shot.at,shot.eye,shot.fov)
      const id=j+'/'+aspect,pose=capturePose(f.cam),previous=last.get(id)
      if(previous)assert(previous.rotation.angleTo(pose.rotation)<12*DEG,[aspect,j,a.workAt].join(' '))
      last.set(id,pose)
    }
  }
})
