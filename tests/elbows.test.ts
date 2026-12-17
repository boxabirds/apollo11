// The owner, second playtest: "What's with the lifting with elbows high
// above head? No one lifts things like that." In the Apollo film and
// photographs a suited arm lifts and carries with the elbow low and close.
// Through the whole moonwalk on auto play, no elbow rises above its
// shoulder by more than a little, except to follow a hand that is itself
// above the shoulder (an overhead reach, up to 0.6 of its height).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {assistant,lead,equipment,seismicStation} from '../src/world/moonwalk.ts'
import {solvePose,type Skeleton} from '../src/world/body.ts'
import {origin} from '../src/world/fieldKit.ts'
import {V} from '../src/gpu/geometry.ts'
import glove from '../src/data/glove.json' with {type:'json'}
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const meshes=new Proxy(new Map(),{get:(t,k)=>k==='get'?(id:string)=>({id}):Reflect.get(t,k)})
const allowance=.08 // m
// The instruments once had two exceptions (19 and 26 cm on 17 December):
// the commander tossing the reflector's cover, and the pilot pulling the
// seismometer's straps out sideways at shoulder height. Both releases are
// now low and in front, so the instruments keep the same allowance.
test('no elbow rises above its shoulder in a lift, a carry or a reach, through the whole moonwalk',()=>{
  const m=Mission.field('contingency','easy'),s=m.s,a=s.astronaut,f=new Frame(meshes as never)
  m.setAutoPlay(true)
  const dt=1/20
  const rigs:(Skeleton|undefined)[]=[undefined,undefined]
  const hits=new Map<string,{n:number,max:number,from:number,to:number,held:number,at:number,hand:number}>()
  for(let i=0;i<200000&&s.phase==='eva'&&!(a.work===job.board&&!a.staging&&a.workAt>60);i++){
    if(s.hold)m.proceed()
    m.advance(dt,{x:0,y:0,z:0,jump:false,yaw:0})
    if(a.ladder<1)continue
    f.reset();f.clock=s.age
    const cdr=lead(s),lmp=assistant(s)
    equipment(s,f,cdr,lmp);if(lmp)seismicStation(s,f,lmp)
    for(const [w,actor] of [cdr,lmp].entries()){
      if(!actor){rigs[w]=undefined;continue}
      const rig=rigs[w]=solvePose(actor.frame,actor.pose,s.age,rigs[w],dt) as Skeleton
      for(const [j,l] of rig.limbs.entries()){
        const sh=origin(l.arm.upper),el=origin(l.arm.lower)
        const hand=V(...glove.anchor).applyMatrix4(l.glove).y-sh.y
        const over=el.y-sh.y-.6*Math.max(0,hand)
        if(over<=0)continue
        const target=j?actor.pose.left:actor.pose.right,held=target?(j?actor.pose.reachLeft:actor.pose.reachRight)??1:0
        const key=(w?'LMP':'CDR')+' '+(j?'L':'R')+' job '+a.work+(a.staging?'s':'')+' done '+a.done+(w&&a.done>=8?' foil':'')
        const h=hits.get(key)??{n:0,max:0,from:Infinity,to:-Infinity,held:0,at:0,hand:0}
        const t=a.work?a.workAt:a.done>=8&&w?a.foilTime:s.age
        h.n++;if(over>h.max){h.max=over;h.at=t;h.hand=V(...glove.anchor).applyMatrix4(l.glove).y-sh.y};h.held=Math.max(h.held,held)
        h.from=Math.min(h.from,t);h.to=Math.max(h.to,t)
        hits.set(key,h)
      }
    }
  }
  const over=[...hits].filter(([,h])=>h.max>allowance)
  assert.deepEqual(over.map(([k,h])=>k+': '+(h.max*100).toFixed(1)+' cm at '+h.at.toFixed(2)),[])
  assert(a.done>=11,'the walk did not reach the boxes')
})
