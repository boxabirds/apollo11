import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Quaternion,Vector3} from 'three'
import {play,device} from './cameraTrace.ts'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {ground} from '../src/flight/terrain.ts'
import {job} from '../src/flight/fieldwork.ts'
import {kitGate,tableEnd} from '../src/flight/flagProgram.ts'
import {hull} from '../src/world/flagCarrier.ts'
import {World} from '../src/world/world.ts'

// The live engine decides how the case of the flag kit falls once he lets go of it.
const down=.01 // m: this near the soil it has landed
const flat=.33 // m: the highest corner of a case that lies on its side, with its pin rings
const settling=3 // s
const lensRoom=.5 // m
const touching=.002 // m
const calm=3 // rad/s: faster than this it was thrown out of his glove, not tossed
const lead=4 // s of the job before the kit
const soilShape=7 // Rapier's height field

type Body={handle:number,angvel():{x:number,y:number,z:number},isFixed():boolean,translation():{x:number,y:number,z:number},rotation():{x:number,y:number,z:number,w:number}}
type Shape={handle:number,shapeType():number,parent():Body|null}
type Engine={bootColliders:Set<number>,barriers:Map<string,{body:Body}>,items:Map<string,{live:boolean,body:Body,colliders:Shape[]}>,
  world:{contactPairsWith(a:Shape,see:(b:Shape)=>void):void,
    contactPair(a:Shape,b:Shape,see:(m:{numContacts():number,contactDist(i:number):number})=>void):void}}

const start=Mission.field
Mission.field=(...where)=>{
  const m=start.apply(Mission,where),a=()=>m.s.astronaut
  m.setAutoPlay(true)
  while(!(a().work===job.station&&!a().staging&&a().workAt>kitGate-lead))m.advance(1/60,neutral())
  return m
}
for(const hz of [12,30])for(const trueClock of [false,true])
test(`the case he tosses aside soon lies flat, clear of both men and of the lens, ${hz} pictures a second${trueClock?' on one clock':''}`,async()=>{
  const live=new World(device)
  await live.loose.prepare()
  let free=0,spin=0,landed=0,lying=0,high=0,nearest=Infinity
  const met=new Set<string>(),at=new Matrix4(),turn=new Quaternion(),p=new Vector3()
  for(const s of play({start:'eva',at:'station',hz,trueClock,live,seconds:120,until:s=>s.astronaut.work===job.station&&s.astronaut.workAt>tableEnd-.1})){
    const engine=live.loose.world as unknown as Engine,item=engine.items.get('flagCase')
    if(!item?.live)continue
    if(!free){
      const w=item.body.angvel()
      free=s.wall;spin=Math.hypot(w.x,w.y,w.z)
    }
    const {x,y,z}=item.body.translation(),q=item.body.rotation()
    at.makeRotationFromQuaternion(turn.set(q.x,q.y,q.z,q.w)).setPosition(x,y,z)
    let low=Infinity
    high=-Infinity
    for(const corner of hull){
      p.copy(corner).applyMatrix4(at)
      const above=p.y-ground(p.x,p.z)
      low=Math.min(low,above);high=Math.max(high,above)
    }
    if(low<down)landed||=s.wall
    if(landed&&high<flat)lying||=s.wall
    // The case is long and narrow: from the lens to the nearest point of its box.
    p.copy(s.eye).applyMatrix4(at.clone().invert())
    const inside=p.clone().clamp(new Vector3(-.091,0,-.044),new Vector3(.091,1.285,.079))
    nearest=Math.min(nearest,p.distanceTo(inside))
    if(landed)for(const part of item.colliders)engine.world.contactPairsWith(part,other=>{
      if(other.shapeType()===soilShape||other.parent()?.isFixed())return
      engine.world.contactPair(part,other,m=>{
        for(let i=0;i<m.numContacts();i++)if(m.contactDist(i)<touching){
          const owner=[...engine.barriers].find(([,b])=>b.body.handle===other.parent()?.handle)?.[0]
          met.add(engine.bootColliders.has(other.handle)?'a boot':owner??'something loose')
        }
      })
    })
  }
  assert(free&&landed,'it falls to the ground')
  assert(spin<calm,`it leaves his hand turning at ${spin.toFixed(1)} rad/s`)
  assert(lying&&lying-landed<settling,lying?`flat ${(lying-landed).toFixed(1)} s after it landed`:'it never lies flat')
  assert(high<flat,'and it stays down, not '+high.toFixed(2)+' m high')
  assert.deepEqual([...met],[],'nothing touches it on the ground')
  assert(nearest>lensRoom,`${nearest.toFixed(2)} m from the lens`)
})
