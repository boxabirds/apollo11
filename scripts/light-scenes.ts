// What stands in each lit room, taken from the game's own drawing code, so that a couch
// moved there moves in the bake too.
import {Frame,M,child,type Mesh} from '../src/gpu/geometry.ts'
import {padModels,rest} from '../src/gpu/assemblies.ts'
import {Mission} from '../src/flight/mission.ts'
import {drawCabin} from '../src/world/cabin.ts'
import {lmView} from '../src/world/lmCabin.ts'
import {swingArm,armPivot,armLevel} from '../src/world/access.ts'
import {stack} from '../src/world/launcher.ts'
import {placed} from '../src/gpu/rooms.ts'
import type {CrewMember} from '../src/world/astronaut.ts'
import panel from '../models/lm-layout.json' with {type:'json'}

export type Part={name:string,matrix:number[]}
// Seen from the White Room: its own arm, and Columbia with the hatch open.
const outside=new Set(['whiteRoom','access','accessBay','command','hatchFrame','hatchDoor','unifiedHatch','openTower'])
const boardingTime=-9280 // s, the crew climbs in
const nobody=()=>Array.from({length:3},()=>({render(){},skeleton:undefined,neckRing:{reset(){}}})) as unknown as CrewMember[]
export function scenery(room:string):Part[]{
  const f=new Frame(new Map([...padModels,...rest].map(name=>[name,{} as Mesh])))
  let inverse=M()
  let use=(name:string)=>placed[room].includes(name)
  if(room==='columbia'){
    const s=Mission.start('orient','easy').s
    f.mode=6
    drawCabin(f,s,M(),nobody())
    use=name=>placed[room].includes(name)||name==='commandPanes'
  }else if(room==='eagle'){
    lmView(f,Mission.start('approach','easy').s,M(),nobody(),1.6,0,0,1,false)
    inverse=child(M(),0,panel.eye[1],panel.eye[2],0,Math.PI).invert()
    use=name=>placed[room].includes(name)||name==='lmPanes'
  }else{
    f.mode=5
    swingArm(f,M(),boardingTime)
    stack(f,M(),boardingTime,true)
    inverse=child(M(),armPivot,armLevel,0).invert()
    use=name=>outside.has(name)
  }
  const list:Part[]=[]
  for(const {start,count} of [...f.draws,...f.domes])for(let i=start;i<start+count;i++){
    if(!use(f.names[i]))continue
    const m=M().fromArray(f.instances,24*i)
    list.push({name:f.names[i],matrix:inverse.clone().multiply(m).toArray()})
  }
  return list
}
