import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {walkOut} from '../src/flight/firstMinutes.ts'
import {job,ladderTime} from '../src/flight/fieldwork.ts'
import {offAt} from '../src/flight/firstStep.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import type {Matrix4} from 'three'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
type Rig=ReturnType<typeof solvePose>
const point=(m:Matrix4)=>V().setFromMatrixPosition(m)

function check(tag:string,before:Rig,after:Rig,limitMM:number){
  const link=(part:string,a:Matrix4,b:Matrix4)=>{
    const mm=1000*point(a).distanceTo(point(b))
    assert(mm<limitMM,[tag,part,mm,'mm'].join(' '))
  }
  link('chest',before.chest,after.chest)
  link('pelvis',before.pelvis,after.pelvis)
  for(const [i,arm] of after.limbs.entries()){
    const was=before.limbs[i]
    link('sole',was.sole,arm.sole)
    link('knee',was.leg.lower,arm.leg.lower)
    link('wrist',was.glove,arm.glove)
  }
}

test('both ladder exits keep the loaded stance through the return to free motion',()=>{
  for(const hz of [30,60,120]){
    const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,dt=1/hz
    const last:(Rig|undefined)[]=[]
    let changes=0
    // The pilot now waits until the commander reaches the photography station.
    for(let n=0;n<(180+walkOut+12)*hz;n++){
      if(s.hold||n%Math.round(hz/2)===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
      const before=[a.exitTime>=offAt,a.pilotAt>=0&&s.age>=a.pilotAt+ladderTime]
      m.step(dt)
      const remaining=[offAt-a.exitTime,a.pilotAt+ladderTime-s.age]
      for(const j of [0,1]){
        if(before[j]||j&&a.pilotAt<0||remaining[j]>.34)continue
        const actor=j?assistant(s):lead(s)
        assert(actor)
        const was=last[j]
        last[j]=solvePose(actor.frame,actor.pose,s.age,was,dt)
        if(remaining[j]<=0){
          assert(was)
          check(['egress',j,hz].join(' '),was,last[j]!,hz===30?5:2)
          changes++
        }
      }
      if(changes===2)break
    }
    assert.equal(changes,2)
  }
})

test('the pilot finishes delivering the reel before turning for the ladder',()=>{
  const m=Mission.field('basalt','easy'),s=m.s,a=s.astronaut
  const f=new Frame(new Map()),last:(Rig|undefined)[]=[]
  const changes=new Set<string>()
  for(let n=0;n<240*60;n++){
    if(s.hold||n%30===0&&!a.work&&!a.move)m.act()
    const done=a.done,work=a.staging?0:a.work
    m.step(1/60)
    if(a.done<job.tools)continue
    const pilot=assistant(s),actor=lead(s)
    assert(pilot)
    f.clock=s.age
    equipment(s,f,actor,pilot)
    for(const [j,q] of [actor,pilot].entries()){
      const was=last[j]
      const rig=last[j]=solvePose(q.frame,q.pose,s.age,was,1/60)
      if(!was)continue
      if(a.done!==done&&(a.done===job.basalt||a.done===job.seal)){
        check('put down '+a.done,was,rig,7)
        changes.add('end'+a.done)
      }
      if(a.work!==work&&!a.staging&&(a.work===job.seal||a.work===job.board)){
        check('pick up '+a.work,was,rig,12)
        changes.add('start'+a.work)
      }
    }
    if(a.work===job.board&&!a.staging)break
  }
  assert.equal(changes.size,4)
})
