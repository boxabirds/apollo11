// Run with node --import tsx scripts/check-pocket.mjs
// Exercise the real left glove on all the approach, hold and release frames.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {ready} from '../src/world/looseWorld.ts'
import {sampleWork} from '../src/world/sampleWork.ts'
import {hoseGap} from '../src/world/suitContact.ts'
import {makeWalk} from '../tests/evaHands.ts'
import {pocketDimensions as p,pocketX} from '../src/data/pocket.ts'
import {scoopTime,job,samplerTime} from '../src/flight/fieldwork.ts'
import {geometry,skin,boxMargin} from './contact-mesh.mjs'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)

await ready()
const start=Mission.field('contingency','easy'),dt=1/60
const work=V()
// One millimetre of compliance at the flexible webbing is permitted.
// Test both sides of the walls. A fingertip dipping below the rim is fine
// only if it stays entirely within the aperture or entirely outside it.
function inspect(every){
  const m=new Mission('easy','us')
  m.s=structuredClone(start.s)
  const s=m.s,a=s.astronaut
  const walk=makeWalk()
  let seconds=0,frames=0,vertices=0,worst=0,clearance=Infinity
  let shut=false
  let at
  m.act()
  for(let i=0;i<4800&&a.done<job.contingency;i++){
    if(s.hold)m.act()
    m.step(dt)
    if(a.staging||i%every||a.done>=job.contingency)continue
    const t=scoopTime(a.workAt)
    const {f,field,bench,hands,space}=walk(s)
    const {bay,load,flap}=sampleWork(bench,s,f,field.early,hands,space)
    const rig=hands[0],inv=rig.chest.clone().invert()
    for(const [name,pose] of [['flap',bay.flap],['pocketLip',bay.apron]]){
      const at=inv.clone().multiply(pose)
      for(const {p} of geometry(name))clearance=Math.min(clearance,hoseGap(work.copy(p).applyMatrix4(at)))
    }
    if(load.seat&&flap.pull.q===0)shut=true
    if(t>4.15&&t<23)continue
    seconds=a.workAt;frames++
    const limb=rig.limbs[1]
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
  console.log({hz:60/every,frames,vertices,depthMM:-1000*worst,at,hoseGapMM:1000*clearance})
  assert.ok(shut,'flap did not fasten over a seated load')
  assert.ok(clearance>0,'flap, loop or hem entered a suit hose')
  return worst>=-.001
}
const trials=(process.argv.slice(2).length?process.argv.slice(2).map(Number):[1]).map(inspect)
assert.ok(trials.every(Boolean),'glove crossed a pocket boundary')
