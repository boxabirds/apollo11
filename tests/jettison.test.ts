import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Line3,type Matrix4} from 'three'
import access from '../src/data/egress.json' with {type:'json'}
import {Frame,V} from '../src/gpu/geometry.ts'
import {Mission} from '../src/flight/mission.ts'
import {initialClock} from '../src/flight/firstStep.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {lead,equipment} from '../src/world/moonwalk.ts'
import {solvePose} from '../src/world/body.ts'
import {pos} from '../src/world/fieldKit.ts'
import {surfaceFrame,hatchFrames} from '../src/world/lander.ts'
import {ingressHatch} from '../src/world/boarding.ts'
import {bagAt} from '../src/world/jettison.ts'
import glove from '../src/data/glove.json' with {type:'json'}

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
test('the pilot offers the rubbish bag inside Eagle, the commander takes it through the hatch and clears the rail',()=>{
  const {s}=Mission.start('eva','easy'),a=s.astronaut,d=s.descent
  const frame=surfaceFrame(d.x,d.floor,d.z),inv=frame.clone().invert()
  const f=new Frame(new Map())
  const file=gunzipSync(readFileSync('public/assets/models/jettBag.mesh'))
  const mesh=Array.from({length:file.readUInt32LE(4)},(_,i)=>V(...[0,4,8].map(n=>file.readFloatLE(16+24*i+n))))
  let picked=0,carried=0,offered=0,below=0,draws=0
  // Outer return and first upright on the right, as in models/landingGear.mjs.
  const rail=[V(.421,4.097,2.461),...access.handrail.slice(1).map(q=>V(...q))]
  const tubes=rail.slice(1).map((q,i)=>new Line3(rail[i],q))
  const near=V()
  let last,bag:Matrix4|undefined,previous:ReturnType<typeof solvePose>|undefined,priorHand
  f.draw=(id,m)=>{if(id==='jettBag'){draws++;bag=m}}
  for(let i=0;i<12*60;i++){
    f.clock=a.exitTime=s.age=i/60
    const t=a.exitTime,get=initialClock(t)-109*3600
    a.ladder=t/55
    const c=lead(s)
    draws=0
    const {inside}=equipment(s,f,c)
    assert.equal(draws,1,'one sack at '+t)
    assert(bag&&inside)
    const center=pos(bag,0,.225,0).applyMatrix4(inv)
    if(last)assert(center.distanceTo(last)*60<4.25,'bag jumped at '+t)
    last=center
    const door=hatchFrames(frame,ingressHatch(s)).door.clone().invert()
    const toCabin=inv.clone().multiply(bag),toDoor=door.multiply(bag)
    const p=V()
    for(const q of mesh){
      p.copy(q).applyMatrix4(toCabin)
      if(p.z>2.1&&p.z<3.02)for(const tube of tubes)
        assert(p.distanceTo(tube.closestPointToPoint(p,true,near))>.018,'right rail at '+t)
      if(p.z>2.066&&p.z<2.203)
        assert(p.y>=3.736&&p.y<=4.5488&&Math.abs(p.x)<=.4064,'hatch at '+[t,...p.toArray()])
      const r=p.copy(q).applyMatrix4(toDoor)
      assert(Math.abs(r.x)>=.437||Math.abs(r.y-4.1424)>=.437||r.z<=2.012||r.z>=2.137,'door at '+t)
    }
    previous=solvePose(c.frame,c.pose,t,previous,1/60)
    const moving=V(...glove.anchor).applyMatrix4(previous.limbs[0].glove)
    if(priorHand)assert(moving.distanceTo(priorHand)*60<3,'glove jumped at '+t)
    priorHand=moving
    const hand=(who:typeof c,i:number)=>V(...glove.anchor).applyMatrix4(solvePose(who.frame,who.pose,t).limbs[i].glove)
    if(get>=18*60+51&&get<=18*60+53){
      const support=pos(bag,0,.226,-.224)
      assert(hand(inside,1).distanceTo(support)<.001,'pilot grip at '+t)
      offered++
    }
    if(t<bagAt&&get>=18*60+53){
      const neck=pos(bag,0,.442,0)
      assert(hand(c,0).distanceTo(neck)<.001&&moving.distanceTo(neck)<.001,'commander grip at '+t)
      if(get<18*60+54)picked++
      if(center.x>.49)carried++
    }
    if(center.y<3.25)below++
  }
  assert(picked&&offered>12&&carried>5&&below>20)
})
