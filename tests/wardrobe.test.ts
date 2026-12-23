import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray,Vector3} from 'three'
import './cameraTrace.ts'
import {inPicture,partsOf,type Part} from './faceView.ts'
import {SightMesh} from './sight-line.ts'
import {Frame,M} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {columbiaClothes} from '../src/flight/clothing.ts'
import {CrewMember} from '../src/world/astronaut.ts'
import {cabinView,wardrobe} from '../src/world/cabin.ts'
import {bagAt} from '../src/world/wardrobe.ts'
import {lmView} from '../src/world/lmCabin.ts'
import type {State} from '../src/flight/state.ts'

// Columbia's cabin drawn at the seat's own camera, without a GPU.
class Any extends Map{get(){return {} as never}}
const device={createBuffer:({size}:GPUBufferDescriptor)=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){}})} as unknown as GPUDevice
const crew=(['commander','lander','pilot'] as const).map(name=>new CrewMember(device,undefined as never,name))
const at=(h:number,m:number)=>h*3600+m*60,roles=[0,1,2] as const,hz=30
let clock=10
function picture(s:State,yaw=0,pitch=0){
  const f=new Frame(new Any() as never)
  f.clock=clock+=1/hz
  cabinView(f,s,crew,1.6,yaw,pitch,1,false)
  return f
}
// Every change of dress of the flight: phase, from, to, flight seconds a picture.
const changes=[
  ['park',at(0,13),at(0,17),2],['park',at(1,53),at(1,58),1],['outward',at(5,7),at(5,14),1.5],['outward',at(6,58),at(7,3),1],['outward',at(7,58),at(8,3),1],
  ['orbit',at(95,44),at(95,50),1],['orbit',at(96,12),at(96,24),2],['orbit',at(96,46),at(97,4),3],['orbit',at(97,18),at(97,24),1],['orbit',at(97,48),at(98,16),4],['orbit',at(99,13),at(99,17),1],
  ['link',at(128,18),at(128,24),1],['link',at(129,34),at(129,46),2],['tei',at(132,16),at(132,22),1]
] as const
const headwear=/^(head|carrier|pressureHelmet|padRing|collarCap|iva|hand)/
/** What of a man changes: by the names of his parts, without the detail that depends on distance and grip. */
const worn=(parts:Part[],owner:number)=>parts.filter(p=>p.owner===owner)

test('no man changes his helmet or suit in the picture, however the player looks round, and each helmet exists once',()=>{
  // A small generator of its own, so that every run looks the same way.
  let seed=11
  const random=()=>(seed=(seed*48271)%2147483647)/2147483647
  let seen=0,late=0,drawn=0
  for(const [phase,from,to,step] of changes){
    const s={...new Mission('easy').s,phase,time:from} as State
    let yaw=0,pitch=0,goal=[0,0],hold=0
    let was=roles.map(r=>({...wardrobe.men[r]})),first=true
    for(;s.time<to;s.time+=step){
      if(hold--<=0){goal=[2.4*(random()*1.4-1),.9*random()-.6];hold=Math.round((.3+2.5*random())*hz)}
      yaw+=(goal[0]-yaw)*.12;pitch+=(goal[1]-pitch)*.12
      const f=picture(s,yaw,pitch),now=roles.map(r=>({...wardrobe.men[r]}))
      if(now.some((m,r)=>m.clothing!==columbiaClothes(s.time,r as 0|1|2)))late++
      const moved=roles.filter(r=>now[r].clothing!==was[r].clothing||now[r].helmet!==was[r].helmet)
      // Counted in what was drawn: a helmet on a man's ring, or in his bag, or with him in Eagle.
      const names=f.names.slice(0,f.count),on=names.filter(n=>n==='pressureHelmet').length,bags=names.filter(n=>n==='helmetBag').length
      const mine=now.filter(m=>m.helmet==='head').length,eagle=now.filter(m=>m.helmet==='eagle').length
      const own=Number(!names.some((n,i)=>/^headCommander/.test(n))&&phase!=='link'&&f.count>0)
      assert(on+bags+eagle===3||on+bags+eagle===2&&mine-on===1&&own===1,`at ${s.time}: ${on} worn, ${bags} in bags, ${eagle} in Eagle`)
      assert.equal(names.filter(n=>n==='bubble').length,on,'a dome without its ring')
      drawn++
      if(!first&&moved.length){
        const parts=partsOf(f)
        for(const r of moved){
          seen++
          const whole=now[r].clothing==='coveralls'||was[r].clothing==='coveralls',changed=now[r].clothing!==was[r].clothing
          // The owners are counted in the order of drawing: find him by his head, or by having none.
          const heads=['headCommander','headLander','headPilot'],owners=[...new Set(parts.map(p=>p.owner).filter(o=>o!==undefined))]
          const me=owners.find(o=>worn(parts,o!).some(p=>p.name.startsWith(heads[r])))??owners.find(o=>!worn(parts,o!).some(p=>p.name.startsWith('head')))
          if(changed&&me!==undefined&&now[r].helmet!=='eagle')for(const p of worn(parts,me))
            if(whole||headwear.test(p.name))assert(!inPicture(p,f.cam),`${heads[r]} changes at ${s.time.toFixed(0)} with his ${p.name} in the picture`)
          if(now[r].helmet==='bag'||was[r].helmet==='bag'){
            const bag=SightMesh.read('helmetBag'),place=bagAt(M(),r),q=new Vector3()
            const half=Math.tan(f.cam.fov*Math.PI/360)
            assert(!bag.points.some(v=>{q.copy(v).applyMatrix4(place).sub(f.cam.eye);const z=q.dot(f.cam.forward);return z>0&&Math.abs(q.dot(f.cam.up))<z*half&&Math.abs(q.dot(f.cam.right))<z*half*f.cam.aspect}),`the bag of ${heads[r]} changes in the picture at ${s.time.toFixed(0)}`)
          }
        }
      }
      was=now;first=false
    }
  }
  assert(seen>12,'only '+seen+' changes in '+drawn+' pictures')
  assert(late>20,'no change ever waited: '+late)
})
test('a player who keeps looking at a man sees him as he is, and finds him changed when he looks back',()=>{
  const s={...new Mission('easy').s,phase:'park',time:at(0,14)} as State,look=(yaw:number,seconds:number)=>{for(let i=0;i<seconds*hz;i++)picture(s,yaw,-.1)}
  look(-1.2,2);s.time=at(0,16);look(-1.2,3)
  assert.equal(wardrobe.men[1].clothing,'sealed');assert.equal(wardrobe.men[1].helmet,'head')
  assert.equal(columbiaClothes(s.time,1),'open','the flight itself does not wait')
  look(.7,1);look(-1.2,.1)
  assert.equal(wardrobe.men[1].clothing,'open');assert.equal(wardrobe.men[1].helmet,'bag')
  // A new chapter or a jump puts everything in its place at once.
  picture({...s,time:at(0,5)} as State,-1.2,-.1)
  assert.deepEqual(wardrobe.men.map(m=>m.helmet),['head','head','head'])
})
test('the bags hang on the wall, clear of the cabin and of the men in their couches',()=>{
  const s={...new Mission('easy').s,phase:'park',time:at(1,0)} as State
  let f=picture(s)
  for(let i=0;i<20;i++)f=picture(s)
  const others=partsOf(f).filter(p=>p.name!=='helmetBag'),bag=SightMesh.read('helmetBag')
  assert(Math.min(...bag.points.map(p=>p.y))>-.002)
  for(const r of roles){
    const place=bagAt(M(),r),back=new Vector3(0,-1,0).transformDirection(place)
    const starts=[[0,0],[.08,0],[-.08,0],[0,.08],[0,-.08]].map(([x,z])=>new Vector3(x,.17,.019+z).applyMatrix4(place))
    // Something to hang on lies close behind the flat side.
    let wall=Infinity
    const through:Record<string,number>={}
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
    for(const {name,at:m,shape:{p,i}} of others){
      for(let k=0;k<i.length;k+=3){
        a.fromArray(p,3*i[k]).applyMatrix4(m);b.fromArray(p,3*i[k+1]).applyMatrix4(m);c.fromArray(p,3*i[k+2]).applyMatrix4(m)
        for(const start of starts){const h=new Ray(start,back).intersectTriangle(a,b,c,false,hit);if(h)wall=Math.min(wall,h.distanceTo(start)-.17)}
        for(const v of [a,b,c]){
          const q=v.clone().applyMatrix4(place.clone().invert())
          if(q.y>.012&&Math.hypot(q.x/.17,(q.y-.17)/.17,(q.z-.019)/.19)<1)through[name]=(through[name]??0)+1
        }
      }
    }
    assert(wall>-.03&&wall<.03,'bag '+r+' hangs '+(100*wall).toFixed(1)+' cm from a wall')
    assert.deepEqual(through,{},'bag '+r)
  }
})
test('in Eagle, before and after the moonwalk, each of the two men wears his helmet',()=>{
  // The visors that go over them outside are not drawn in the cabin: nothing there stands for the engine
  // cover, on which they lay (Lunar Surface Journal, 108:30:56).
  for(const [phase,time] of [['doi',at(101,40)],['pdi',at(102,35)],['landed',at(104,0)],['return',at(112,30)],['return',at(121,0)],['rendezvous',at(125,0)]] as const){
    const f=new Frame(new Any() as never);f.clock=clock+=1/hz
    lmView(f,{...Mission.start('final','easy').s,phase,time} as State,M(),crew,1.6,0,0,1,false)
    const names=f.names.slice(0,f.count)
    assert.equal(names.filter(n=>n==='pressureHelmet').length,2,phase+' at '+time)
    // The commander's own dome is not in his view.
    assert.equal(names.filter(n=>n==='bubble').length,1,phase+' at '+time)
    assert(!names.includes('helmetBag'))
  }
})
