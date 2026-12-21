import {bagTime} from '../src/flight/windTimes.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {V,Frame} from '../src/gpu/geometry.ts'
import {fieldCamera,SurveyLens} from '../src/world/fieldCamera.ts'
import {World} from '../src/world/world.ts'
import {origin} from '../src/world/fieldKit.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {sightLine} from './sight-line.ts'
import {FreeArm} from './sight-arm.ts'
import type {Skeleton} from '../src/world/body.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

test('the pilot’s sleeves and pack stay clear of the table loops, weigh bag grip and retaining straps',()=>{
  const m=Mission.field('station','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),lens=new SurveyLens()
  const w:World=Object.assign(Object.create(World.prototype),{lens,mode:0,yaw:0,pitch:0,zoom:1,panX:0,panY:0})
  const clear=new Map(['helmet','torso','lifeSupport','rcu'].map(name=>[name,sightLine(name)]))
  const left=new FreeArm(1),right=new FreeArm(-1)
  let prior:Skeleton|undefined
  const errors=new Map<string,string>()
  let checks=0
  for(let i=0;i<60*440;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    if(!a.windAt||a.workAt<8.1||i%2)continue
    const t=a.workAt,b=bagTime(a,t)
    if(t>20.5)break
    f.reset();f.clock=s.age
    const actor=lead(s),pilot=assistant(s)!
    const field=equipment(s,f,actor,pilot)
    const rig:Skeleton=solvePose(pilot.frame,pilot.pose,s.age,prior,1/30)
    prior=rig
    left.update(rig,1/30);right.update(rig,1/30)
    const targets:[string,Vector3,FreeArm][]=[]
    if(t>8.58&&t<11.6)targets.push(['left tape',pilot.pose.left!,right],['right tape',pilot.pose.right!,left])
    if(b>6.8&&b<11.48)targets.push(['hook',pilot.pose.right!,left])
    for(const start of [12.984,14.577])if(t>start&&t<start+.47)targets.push(['strap '+start,pilot.pose.left!,right])
    if(t>16.38&&t<20.5){
      targets.push(['top grip',pilot.pose.left!,right])
      if(t>18.38)targets.push(['foot grip',pilot.pose.right!,left])
    }
    if(!targets.length)continue
    for(const aspect of [390/844,1472/848,844/390]){
      const view={at:origin(actor.frame),eye:origin(actor.frame).add(V(-2,1,4)),fov:55}
      lens.work.track(s,0)
      fieldCamera(f,s,view,aspect,actor,field,lens)
      w.aspect=aspect;w.look(f,view.at,view.eye,view.fov);w.frameCamera(f,s)
      for(const [name,target,other] of targets){
        const point=f.cam.ndc(target),eye=f.cam.eye
        const fail=(why:string)=>{
          const key=name+' '+why
          if(!errors.has(key))errors.set(key,'at '+a.windAt!.toFixed(2)+' aspect '+aspect.toFixed(2)+' ndc '+point.toArray().map(x=>x.toFixed(2)))
        }
        if(Math.abs(point.x)>.94||Math.abs(point.y)>.8||point.z<=0||point.z>=1)fail('out of shot')
        for(const [id,ray] of clear)if(ray(id==='helmet'?rig.helmet:rig.chest,eye,target))fail(id)
        for(const arm of [left,right])if(arm.sleeve.obstruction(arm.upper,eye,target))fail(arm===left?'left sleeve':'right sleeve')
        if(other.glove.obstruction(other.world,eye,target))fail('other glove')
        checks++
      }
    }
  }
  assert(checks>1000)
  assert.equal(errors.size,0,JSON.stringify(Object.fromEntries(errors)))
})
