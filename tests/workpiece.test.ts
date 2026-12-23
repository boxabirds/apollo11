import {test} from 'node:test'
import assert from 'node:assert/strict'
import {M,V,Z} from '../src/gpu/geometry.ts'
import {Workpiece,type Pickup} from '../src/world/workpiece.ts'
import {GripJoint} from '../src/world/gripJoint.ts'
import {HandSpace} from '../src/world/handSpace.ts'
import {block,pill} from '../src/world/contactGeometry.ts'
import {boxMass} from '../src/world/handLoad.ts'
import {MOON_G} from '../src/flight/dynamics.ts'
import {ready,rigidContact} from '../src/world/looseWorld.ts'
import glove from '../src/data/glove.json' with {type:'json'}

const shaft={name:'handle',mass:boxMass(.68,.06,.52,.06),parts:[pill(.012,.24)]}
const stand={key:'bay',at:M(0,1)}
const hand=(id:number,x:number,y:number,curl=1):Pickup=>{
  const k=id%2?1:-1
  const gloveAt=M(x,1+y).multiply(Z(-k*Math.PI/2)).multiply(M(...V(...glove.anchor).negate().toArray()))
  return {hand:{glove:gloveAt,wrist:gloveAt,k,curl,holding:true,radius:.012},id,point:V(0,y),axis:V(0,1),radius:.012,half:0}
}
const level=()=>0
const dt=1/60
const arm=(x:number)=>M(x,1)
const rack=()=>new Workpiece(shaft,stand.at,stand)

test('the cue cannot detach a tool or put it on a distant rack without the required grasp',()=>{
  const item=rack()
  const target={key:'case',at:arm(.55)}
  for(let i=0;i<45;i++){
    const x=.55*i/44
    const hands=[hand(0,x,.09),hand(1,x,-.09,.1)]
    item.advance(dt,{hands,aim:arm(x),minimum:2,ground:level,support:i>39?target:undefined})
    assert.equal(item.stand?.key,stand.key)
    assert(item.frame.equals(stand.at))
  }
  assert(!item.detached)
})

test('an overlapping handoff takes its load from the real palms, then a release keeps momentum',()=>{
  for(const hz of [15,30,60,120]){
    const item=rack()
    const held=(i:number)=>{
      const x=.38*i/hz
      return [hand(0,x,.085,i/hz<.56?1:0),hand(3,x,-.085,i/hz>.39?1:0)]
    }
    for(let i=0;i<=hz;i++){
      item.advance(1/hz,{hands:held(i),aim:arm(1.83),ground:level})
      assert(item.active.length>=1,'lost the grip')
      if(i/hz>.44&&i/hz<.53)assert.equal(item.active.length,2)
      assert(Math.abs(item.body.center.x-.38*i/hz)<.004)
      assert(Math.abs(item.body.center.y-1)<.004)
    }
    const pos=item.body.center.clone(),v=item.body.velocity.clone()
    assert(Math.abs(v.x-.38)<.015)
    item.advance(.23,{hands:[],aim:arm(4),ground:level})
    pos.addScaledVector(v,.23).y-=.5*MOON_G*.23**2
    assert(item.body.center.distanceTo(pos)<.0001)
    assert.equal(item.active.length,0)
    for(let i=0;i<=hz*3;i++)item.advance(1/hz,{hands:[],aim:arm(4),ground:level})
    assert(item.body.center.y>.01&&item.body.center.y<.26,'ground contact')
  }
})

test('a tool cannot be pulled through a camera with a closed hand',async()=>{
  await ready()
  for(const query of [rigidContact,undefined]){
    const item=rack(),area=new HandSpace()
    let strikes=0
    area.events=(a,b)=>{if(a==='handle'&&b.startsWith('camera'))strikes++}
    for(let i=0;i<=60;i++){
      const x=.5*i/60
      area.begin(dt*i,[],[],query)
      area.add({name:'camera',base:arm(.28),parts:[block(.055,.71,.3)]})
      item.advance(dt,{hands:[hand(0,x,0)],aim:arm(x),ground:level},area)
      assert(item.body.center.x<=.214,'passed through at '+i)
    }
    assert(strikes>0)
    assert(!item.active.length,'an overloaded grip must let go')
  }
})

test('a light tool can be put down only where the clip actually catches it',()=>{
  const body=rack(),support={key:'seat',at:arm(.41)}
  for(let i=0;i<=60;i++){
    const x=i*.41/60
    body.advance(dt,{hands:[hand(0,x,0)],aim:arm(x),ground:level,support:i>45?support:undefined})
    if(i<53)assert(!body.stand)
  }
  assert.equal(body.stand?.key,support.key)
  assert(body.frame.equals(support.at))
  body.advance(.05,{hands:[],aim:arm(.9),ground:level,support})
  assert(body.frame.equals(support.at)&&body.body.velocity.length()===0)
})

test('after a jump in time a closed hand keeps what it held, but never what it let go of or cannot reach',()=>{
  const at=arm(0),drive=(joint:GripJoint,x:number,curl=1,closed=true)=>{
    const h=hand(0,x,.05,curl)
    return !!joint.drive({...h.hand!,holding:closed},at,h,dt)
  }
  // The first picture, as the bench has it after a jump.
  const first=(x:number,curl=1,closed=true)=>{
    const joint=new GripJoint(0),h=hand(0,x,.05,curl)
    GripJoint.resuming=true
    try{joint.drive({...h.hand!,holding:closed},at,h,0)}finally{GripJoint.resuming=false}
    return joint
  }
  assert(first(0).holding)
  assert(!first(0,.3).holding,'an open hand took hold')
  assert(!first(0,1,false).holding,'a hand that holds nothing took hold')
  assert(!first(.06).holding,'took hold of a handle 6 cm away')
  // It opens in the next picture.
  assert(!drive(first(0),0,.3),'held by an open hand')
  assert(!drive(first(0),0,1,false),'held on after he let go')
  // The arm is moved clear: a hand's width is allowed, for a moment only.
  const moved=first(0)
  assert(drive(moved,.12),'lost in the first correction')
  assert(!drive(first(0),.2),'held from 20 cm away')
  let kept=0
  while(drive(moved,.12)&&kept<60)kept++
  assert(kept*dt<.35,'held for '+kept*dt+' s from 12 cm away')
  // Without a jump the same movement breaks the grip at once.
  const plain=new GripJoint(0)
  assert(drive(plain,0));assert(!drive(plain,.12))
})
