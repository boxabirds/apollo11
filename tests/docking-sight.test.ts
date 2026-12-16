import assert from 'node:assert/strict'
import {test} from 'node:test'
import {sightLine} from './sight-line.ts'
import geometry from '../src/data/spacecraft.json'
import {captureTime} from '../src/flight/docking.ts'
import {Mission} from '../src/flight/mission.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {ships} from '../src/world/vehicles.ts'
import {World} from '../src/world/world.ts'

test('Eagle and Columbia have unobstructed collars through approach, yaw, hard dock, hold and pullback',()=>{
  const clearLM=sightLine('upper'),clearCM=sightLine('command')
  const w=Object.create(World.prototype) as World
  Object.assign(w,{mode:0,lens:{work:{amount:0,grip:0,panX:0,panY:0},panX:0,panY:0},hardDockAt:-1e4,shake:false})
  const f=new Frame(new Map())
  f.draw=()=>{}
  const m=Mission.start('dock','easy')
  m.proceed()
  const states=[]
  for(const t of [21,55,63,74,85,97,108,116,118,118.92,119.3,120.4,121.9,122.5,124.1,125,126.7,118.5+captureTime('dock')+.2]){
    while(m.s.age<t&&m.s.phase==='dock')m.step(1/60)
    states.push(structuredClone(m.s))
  }
  assert.equal(m.s.phase,'link')
  assert(!m.s.running)
  for(const mode of [0,1])for(const start of [{yaw:0,pitch:0,panX:0,panY:0,zoom:1},{yaw:2.2,pitch:-1.25,panX:.36,panY:-.38,zoom:.46}]){
    Object.assign(w,start,{mode,approachOrigin:undefined,dockingGuard:0,hardDockAt:-1e4})
    let u=0
    const run=(s:typeof m.s,seconds:number,aspect:number)=>{
      f.reset();f.clock=seconds
      w.draw(f,s,aspect,s.age)
      w.frameCamera(f,s)
      if(s.phase==='dock'&&s.docking.range>6)return
      const {lm,cm}=ships(s)
      const where=[s.phase,s.docking.range,s.docking.contactAge,mode,aspect,seconds].join(' ')
      const eye=f.cam.eye
      for(const [pose,lip] of [[lm,geometry.landerRing],[cm,geometry.commandRing]] as const){
        const near=eye.clone().applyMatrix4(pose.clone().invert())
        const az=Math.atan2(near.x,near.z)
        for(const a of [-.54,0,.54]){
          const point=V(.57*Math.sin(az+a),lip-.066,.57*Math.cos(az+a)).applyMatrix4(pose)
          const projected=f.cam.ndc(point)
          assert(Math.abs(projected.x)<.96&&Math.abs(projected.y)<.88&&projected.z>0,where+' clipped '+projected.toArray())
          const obstruction=clearLM(lm,eye,point)||clearCM(cm,eye,point)
          assert(!obstruction,where+' '+obstruction)
        }
      }
    }
    for(const s of states){
      u+=.3
      for(const aspect of [1.75,.46,2.17])run(s,u,aspect)
    }
    // Leave the crew waiting for a minute and rotate the phone.
    u+=60
    run(m.s,u,.46)
    run(m.s,u,1.8)
    const old=f.cam.eye.clone()
    w.strafe(130,-90,760)
    run(m.s,u,1.8)
    assert(f.cam.eye.distanceTo(old)>.015,'shift drag should still move the lens')
    for(const side of [-1,1]){
      // Looking away is the player's own choice. The camera must follow it
      // all the way, with no limit to keep the rings in view.
      const bearing=()=>Math.atan2(f.cam.eye.x-f.cam.target.x,f.cam.eye.z-f.cam.target.z)
      const look=(yaw:number)=>{
        Object.assign(w,{yaw,pitch:0,panX:0,panY:0,zoom:1})
        f.reset();f.clock=u;w.draw(f,m.s,1.8,m.s.age);w.frameCamera(f,m.s)
        return bearing()
      }
      const turned=look(side*1.5)-look(0)
      assert(Math.abs(Math.abs(Math.atan2(Math.sin(turned),Math.cos(turned)))-1.5)<.02,'turned '+turned)
    }
    w.panX=w.panY=w.yaw=w.pitch=0;w.zoom=1
    for(let k=0;k<=28;k++)run({...m.s,running:true,age:k*.25},u+k*.25,k%2?.46:1.75)
  }
})

