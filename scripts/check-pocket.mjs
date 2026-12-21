// Run with node --import tsx scripts/check-pocket.mjs
// Exercise the real left glove on all the approach, hold and release frames.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lead,assistant,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {pocketDimensions as p,pocketX} from '../src/data/pocket.ts'
import {scoopTime,job,samplerTime} from '../src/flight/fieldwork.ts'
import {thighPocket} from '../src/world/thighPocket.ts'
import {skin,boxMargin} from './contact-mesh.mjs'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

const start=Mission.field('contingency','easy'),f=new Frame(new Map()),dt=1/60
const work=V()
// One millimetre of compliance at the flexible webbing is permitted.
// Test both sides of the walls. A fingertip dipping below the rim is fine
// only if it stays entirely within the aperture or entirely outside it.
function inspect(every){
  const m=new Mission('easy','us')
  m.s=structuredClone(start.s)
  const s=m.s,a=s.astronaut
  let last,seconds=0,frames=0,vertices=0,worst=0
  let at
  m.act()
  for(let i=0;i<4800&&a.done<job.contingency;i++){
    if(s.hold)m.act()
    m.step(dt)
    if(a.staging||i%every||a.done>=job.contingency)continue
    const t=scoopTime(a.workAt),actor=lead(s)
    f.reset();f.clock=s.age
    equipment(s,f,actor,assistant(s))
    const rig=solvePose(actor.frame,actor.pose,s.age,last,dt*every)
    last=rig
    if(t>4.15&&t<23)continue
    seconds=a.workAt;frames++
    const limb=rig.limbs[1]
    const bay=thighPocket(f,limb.leg.upper,t,false)
    const cap=bay.cover.clone().invert().multiply(bay.pocket)
    const lip=bay.apron.clone().invert().multiply(bay.pocket)
    skin(limb,bay.pocket.clone().invert(),(q,bone)=>{
      vertices++
      const side=pocketX(p.x,q.y,bay.settled)
      const x=(side+p.x)*bay.depth*.5
      const across=Math.abs(q.x+p.x-x)-x,z=Math.abs(q.z)-p.z
      const panel=Math.max(across-p.wall*bay.depth,z-p.wall,q.y-p.mouth,p.floor-q.y,Math.min(-across,-z))
      const top=boxMargin(work.copy(q).applyMatrix4(cap),p.cover*bay.reach/2,0,0,p.cover*bay.reach/2,.0045,.0995)
      const turn=boxMargin(work.copy(q).applyMatrix4(lip),0,-p.apron/2,0,.004,p.apron/2,.099)
      const g=Math.min(panel,top,turn)
      if(g<worst){
        worst=g
        at={part:g===panel?'wall':g===top?'flap':'lip',seconds,bone,position:q.toArray()}
      }
    })
  }
  assert.ok(seconds>samplerTime-.14&&a.done===1,'sample was not stowed')
  console.log({hz:60/every,frames,vertices,depthMM:-1000*worst,at})
  return worst>=-.001
}
const trials=(process.argv.slice(2).length?process.argv.slice(2).map(Number):[1,2,3,5]).map(inspect)
assert.ok(trials.every(Boolean),'glove crossed a pocket boundary')
