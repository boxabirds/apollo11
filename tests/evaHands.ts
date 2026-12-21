import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {equipment,lead,poseSurface,seismicStation} from '../src/world/moonwalk.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {Bench,beginWork} from '../src/world/handling.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import type {State} from '../src/flight/state.ts'

/** Exercise live hands (including pressure suit, gloves and aim smoothing)
 * in the same order as a frame in World. Only pose the interval of interest. */
export function makeWalk(){
  setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
  const f=new Frame({get:(id:string)=>({id})} as never)
  const models=[new CrewMember(null as never),new CrewMember(null as never)]
  const bench=new Bench(),space=new HandSpace()
  return (s:State)=>{
    f.reset()
    f.clock=s.age
    f.tracks={marks:[],x:s.descent.x,z:s.descent.z}
    const actor=lead(s)
    beginWork(s,bench,space,actor,models.map(m=>m.skeleton))
    const field=equipment(s,f,actor,undefined,undefined,undefined,undefined,undefined,true)
    seismicStation(s,f,field.buddy)
    const crew=[actor,field.buddy]
    const rig=poseSurface(f,models,actor,field.buddy)
    const hands=[rig.first!.skeleton,rig.second?.skeleton]
    space.begin(s.age,hands,crew.map(c=>c?.pose),rigidContact)
    return {f,s,bench,space,field,crew,hands}
  }
}

export async function walkUntil(until:number,check:(s:State)=>void,hz=30){
  await ready()
  const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut
  for(let i=0;i<hz*until&&s.phase==='eva';i++){
    if(s.hold||!(i%Math.round(hz/2))&&a.ladder>=1&&!a.move&&!a.work)m.act()
    m.step(1/hz)
    if(s.phase==='eva')check(s)
  }
}
