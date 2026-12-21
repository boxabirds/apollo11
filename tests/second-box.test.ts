import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Matrix4} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/jobs.ts'
import {runStart,runEnd} from '../src/flight/crater.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {pos,origin} from '../src/world/fieldKit.ts'
import {assistant,equipment,lead} from '../src/world/moonwalk.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

test('the pilot opens box 1004 and takes the first tube while the commander is away at Little West',()=>{
  const m=Mission.field('crater','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),draws=new Map<string,Matrix4[]>()
  f.draw=(name,frame)=>{
    if(typeof name!=='string')return
    const list=draws.get(name)??[]
    list.push(frame)
    draws.set(name,list)
  }
  let released=0,locked=0,joining=0
  let raised=0,unlocked=0,held=0,angle=0,last=0,started=false
  const take=(n:string,i=0)=>draws.get(n)![i]
  for(let i=0;i<60*260;i++){
    if(s.hold||!a.move&&!a.work&&i%30===0)m.act()
    m.step(1/60)
    const working=a.work===job.coreA&&!a.staging
    if(working&&a.workAt>4.4){started=true;break}
    if(i%3)continue
    f.clock=s.age
    const c=lead(s),p=assistant(s)!
    draws.clear()
    equipment(s,f,c,p)
    const lid=take('rockLid'),base=take('rockBox')
    const tilt=V(0,0,1).transformDirection(base).angleTo(V(0,0,1).transformDirection(lid))
    assert(tilt>=angle-1e-6&&tilt-angle<.097)
    const workingAlone=!a.work&&s.time>=runStart-30&&s.time<runEnd&&Math.hypot(a.partnerX-a.x,a.partnerZ-a.z)>10
    const present=(j:number)=>{
      for(const [i,target] of [p.pose.right,p.pose.left].entries()){
        if(!target||target.distanceTo(pos(take('mesaLoop',2*i+j),0,0,-.079))>.001)return false
      }
      return true
    }
    if(workingAlone){
      assert.equal(draws.get('extension')?.length,1)
      const shaft=take('extension')
      const gap=origin(shaft).distanceTo(pos(take('coreTube'),0,.366,0))
      if(gap>.07)released++
      if(gap>.002&&gap<.07){
        assert(p.pose.left&&p.pose.reachLeft===1,'extension moving without a grip')
        joining++
      }
      if(gap<1e-6&&released)locked++
      if(present(0))unlocked++
    }
    if(tilt>angle+.0001){
      assert(workingAlone,'second lid moved after reunion at '+s.time)
      assert(present(1),'pilot must hold both lid tabs at '+s.time)
      raised++
    }
    angle=tilt
    assert.equal(draws.get('hammer')?.length,1)
    assert.equal(draws.get('coreTube')?.length,2)
    const tube=origin(take('coreTube')).distanceTo(origin(base))
    if(last)assert(Math.abs(tube-last)<.17,'tool jumped at '+s.time)
    last=tube
    if(workingAlone&&angle>1.47&&p.pose.reachRight===1&&p.pose.reachLeft===1&&p.pose.shaftLeft&&p.pose.shaftRight)held++
  }
  assert(started)
  assert(released>10&&joining>6&&locked>8,[released,joining,locked].join(','))
  assert(angle>1.47&&raised>10&&unlocked>6&&held>10,[angle,raised,unlocked,held].join(' '))
})
