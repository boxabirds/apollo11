import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {ground,setTerrain} from '../src/flight/terrain.ts'
import {job,cdrStation,coreTimeStep,pilotRoute,coreSites,tableYaw,strokesAt,pullAt} from '../src/flight/fieldwork.ts'
import {returnFoil,setupCrew} from '../src/flight/operations.ts'
import {V,Frame} from '../src/gpu/geometry.ts'
import {clearEagle,fieldCamera,SurveyLens} from '../src/world/fieldCamera.ts'
import {World} from '../src/world/world.ts'
import {origin,pos} from '../src/world/fieldKit.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {tubeTop} from '../src/world/driveTube.ts'
import {angle} from '../src/flight/math.ts'

setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
test('the pilot rounds the commander on the way out and back from the cores and wind collector',()=>{
  const dt=1/60
  function check(path:(t:number)=>{x:number,z:number,heading:number},start:number,end:number,step=(t:number)=>t+dt){
    let last=path(start)
    for(let t=start;t<end;t=step(t)){
      const p=path(t)
      const dist=Math.hypot(p.x-cdrStation.x,p.z-cdrStation.z)
      const speed=Math.hypot(p.x-last.x,p.z-last.z)/dt
      assert(dist>=.914,'crew separation '+dist+' at '+t)
      assert(speed<1.52,'speed '+speed+' at '+t)
      assert(Math.abs(angle(p.heading-last.heading))<.093,'turn at '+t)
      last=p
    }
  }
  for(const second of [false,true])check(t=>pilotRoute(second,t),0,34.41,t=>coreTimeStep(second,t,dt))
  check(t=>setupCrew(true,t),7.81,25.7)
  check(returnFoil,0,6.23)
})

test('both core holds frame the tool from the front, independently of walking camera, body heading, site and input',()=>{
  const s=Mission.field('cores','easy').s,a=s.astronaut,d=s.descent
  const world:World=Object.assign(Object.create(World.prototype),{lens:new SurveyLens(),mode:0})
  const f=new Frame(new Map()),cam=f.cam
  for(const id of [job.coreA,job.coreB]){
    a.done=id-1;a.work=id;a.staging=false
    for(const [x,z,heading,yaw,pitch,zoom,dx,dy] of [
      [0,0,tableYaw,4.2,-.18,1.7,0,0],
      [12,-2.1,1.76,-10.1,.16,3,.85,-.88],
      [-4.3,3.61,-.55,3.14,-.88,.4,-.96,.93]
    ]){
      d.x=x;d.z=z;d.floor=ground(x,z)
      a.x=cdrStation.x;a.z=cdrStation.z;a.heading=heading
      Object.assign(world,{yaw,pitch,zoom,panX:dx,panY:dy})
      const lens=world.lens,work=lens.work
      for(const t of [strokesAt,strokesAt+1.15,strokesAt+2.3,pullAt]){
        a.workAt=t
        const site=coreSites[id-job.coreA],p=pilotRoute(id===job.coreB,t)
        a.partnerX=p.x;a.partnerZ=p.z;a.partnerAngle=p.heading
        const commander=lead(s),pilot=assistant(s)
        assert(pilot)
        const field=equipment(s,f,commander,pilot)
        assert(field.core.tube&&field.core.head)
        const target=pos(field.core.tube,0,tubeTop,0)
        const low=V(x+site.x,ground(x+site.x,z+site.z)+.14,z+site.z)
        const centre=origin(pilot.frame)
        for(const aspect of [1472/848,892/412,412/892]){
          world.aspect=aspect
          const view={at:origin(commander.frame),eye:origin(commander.frame).add(V(-2,1,4)),fov:55}
          work.track(s,0)
          fieldCamera(f,s,view,aspect,commander,field,lens)
          assert.equal(world.orbitInput,work)
          for(const k of [0,-1,1]){
            const lens=world.orbitInput
            // Small adjustments keep the tool in the picture.
            lens.yaw=.41*k;lens.pitch=k>0?.29:.19*k;lens.zoom=k===0?1:k>0?.75:1.42
            lens.panX=.125*k;lens.panY=-.112*k
            world.look(f,view.at,view.eye,view.fov);world.frameCamera(f,s)
            const tool=cam.ndc(target),head=cam.ndc(origin(field.core.head))
            assert(Math.max(Math.abs(tool.x),Math.abs(tool.y),Math.abs(head.x),Math.abs(head.y))<.91)
            const toEye=cam.eye.clone().sub(low).setY(0).normalize()
            // Keep the line from the shaft to the lens entirely
            // outside a 40 cm exclusion cylinder around both legs.
            const near=low.clone().sub(centre).setY(0)
            near.addScaledVector(toEye,Math.max(0,-toEye.dot(near)))
            assert(near.length()>.4)
            if(k===0&&t===strokesAt)assert(Math.abs(cam.ndc(low).y)<.88)
          }
        }
      }
      work.reset()
      assert.equal(world.orbitInput,world)
      assert.deepEqual([world.yaw,world.pitch,world.zoom,world.panX,world.panY],[yaw,pitch,zoom,dx,dy])
    }
  }
})

test('the walking camera clears Eagle on both sides of the science bay while keeping the steering bearing',()=>{
  const lm={x:18.6,z:-11.63}
  const stage=V(lm.x,0,lm.z)
  const subject=V(-5.439,1.03,-2.584).add(stage)
  const original=V(4.59,1.23,2.48).add(subject)
  const eye=original.clone()
  clearEagle(eye,subject,lm,1)
  assert(eye.y>original.y&&eye.distanceTo(subject)>2.87)
  const scripted=original.clone()
  clearEagle(scripted,subject,lm,0)
  assert(scripted.equals(original))
  for(const distance of [3.48,4.65,5.44,6.02,9,14,21]){
    const axis=V(0,1,-distance).add(stage)
    for(const zoom of [.4,1,1.58,3]){
      let last=V()
      for(let i=0;i<=1800;i++){
        const yaw=i*Math.PI/900
        const pos=V(5.22*Math.sin(yaw),1.23,5.22*Math.cos(yaw)).multiplyScalar(zoom).add(axis)
        clearEagle(pos,axis,lm,1)
        if(i)assert(last.distanceTo(pos)<.19,'camera jump '+[distance,zoom,i,last.distanceTo(pos)])
        last=pos
        const u=pos.x-axis.x,v=pos.z-axis.z
        assert(Math.abs(angle(Math.atan2(u,v)-yaw))<1e-7)
        const t=Math.max(0,Math.min(distance*v/(u*u+v*v),1))
        assert(Math.hypot(t*u,t*v-distance)>3.05,'body occlusion '+[distance,zoom,i])
      }
    }
  }
})
