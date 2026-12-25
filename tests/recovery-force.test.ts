import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {recoveryState} from '../src/flight/flotation.ts'
import {collar,event,helicopters,nearby,topSpeed,recoveryDone,recoveryRate,recoveryTime,station,strokes,uprightAt} from '../src/flight/recoveryForce.ts'
import {afloat,arms,forceTime,grip,sightings,swimmers,washAt,washes} from '../src/world/recoveryForce.ts'
import {rotorLoop,rotorMix} from '../src/sound/rotorSound.ts'
import {engineMix} from '../src/sound/engineSound.ts'
import type {Matrix4} from 'three'
import {returnPose} from '../src/world/reentry.ts'
import {pacific} from '../src/flight/sea.ts'
import {M,V} from '../src/gpu/geometry.ts'

const number=(n:number)=>helicopters.find(h=>h.number===n)!
const range=(n:number,t:number)=>{const p=station(number(n),t)!;return Math.hypot(p.x,p.z)}

test('the helicopters agree with what the tapes say at each recorded time',()=>{
  // Swim 1 sees the capsule ahead at about a mile and a half, and reports from the hover in Stable II.
  assert(Math.abs(range(53,event.swim1Seen)-1.5*1609)<120)
  assert(range(53,event.swim1Hover)<100)
  assert.equal(station(number(53),event.swim1Hover+20)!.speed,0)
  // Air Boss counts three helicopters at 195:22:45.
  const count=(t:number)=>helicopters.filter(h=>station(h,t)&&range(h.number,t)<800).length
  assert.equal(count(250),3)
  assert.equal(count(event.swim2Station),4)
  // Swim 2 holds off until it is called, and is in position when it says so.
  assert(range(64,event.swim2Called)>200)
  assert(range(64,event.swim2Station)<35)
})

test('no helicopter jumps, collides or comes down into the sea',()=>{
  const last=new Map<number,{x:number,z:number,height:number}>()
  for(let t=-90;t<900;t+=.25){
    const here=helicopters.flatMap(h=>{const p=station(h,t);return p?[{n:h.number,...p}]:[]})
    for(const p of here){
      const q=last.get(p.n)
      if(q)assert(Math.hypot(p.x-q.x,p.z-q.z,p.height-q.height)/.25<75,p.n+' too fast at '+t)
      assert(p.height>=6.9)
      last.set(p.n,p)
      for(const o of here)if(o.n<p.n)assert(Math.hypot(p.x-o.x,p.z-o.z)>22,p.n+' and '+o.n+' at '+t)
    }
  }
})

test('the swimmers wait for a late player and never come early',()=>{
  const b=recoveryState()
  b.clock=900
  assert.equal(recoveryTime(b),uprightAt,'nobody jumps while the capsule is upside down')
  b.stableAt=200;b.stableTime=900
  assert.equal(recoveryTime(b),uprightAt)
  b.clock=930
  assert.equal(recoveryTime(b),uprightAt+30)
  b.stableTime=440;b.clock=445
  assert.equal(recoveryTime(b),445,'an early player keeps the recorded times')
})

test('three swimmers jump at the recorded times, reach the hull and stay out of it',()=>{
  const m=Mission.start('splash','easy'),s=m.s
  for(let i=0;i<60*60*3&&s.sea.stableAt<0;i++)m.step(1/60)
  const flat=()=>0
  const team=sightings(s,0,0).find(h=>h.number===64)
  const men=(t:number)=>swimmers(t,team,flat,0)
  assert.equal(men(event.firstSwimmer-1).length,0)
  assert.equal(men(event.firstSwimmer+2).length,1)
  assert.equal(men(event.thirdSwimmer+2).length,3)
  let before=men(event.thirdSwimmer+3)
  for(let t=event.thirdSwimmer+3;t<event.collarFull+20;t+=.25){
    const now=men(t)
    now.forEach((p,i)=>{
      assert(Math.hypot(p.at.x,p.at.z)>2.6,'swimmer inside the hull')
      assert(p.at.distanceTo(before[i].at)<1,'swimmer jumps at '+t)
    })
    before=now
  }
  assert(men(event.seaAnchor)[0].at.length()<3,'the first swimmer is at the hull for the sea anchor')
})

test('the collar is half way round, on, and full when the radio says so',()=>{
  assert.equal(collar(event.thirdSwimmer).wrapped,0)
  assert.equal(collar(event.collarHalf).wrapped,.5)
  assert.deepEqual(collar(event.collarOn),{wrapped:1,air:0})
  assert.equal(collar(event.collarFull).air,1)
})

test('the assisted ending shows the whole rescue in about three quarters of a minute, and a chosen 1× does not hurry',()=>{
  const m=Mission.start('splash','easy'),s=m.s
  m.autoPlay=true
  let wall=0
  while(s.phase==='splash'&&wall<400){
    const before=s.time
    m.advance(1/60,neutral())
    if(s.sea.stableAt<0)continue
    assert(s.time-before<.6,'the clock never skips')
    wall+=1/60
  }
  assert.equal(s.phase,'complete')
  assert(recoveryDone(s.sea))
  assert.equal(s.sea.inverted,true,'the crew let it roll over, as on the flight')
  // The helicopters come and go no faster than they can fly.
  assert(wall>15&&wall<48,'seconds after Stable I: '+wall.toFixed(1))
  const b=recoveryState()
  b.stableAt=1;b.stableTime=uprightAt;b.clock=event.firstSwimmer+2
  assert.equal(recoveryRate(b),1,'real time as the first swimmer jumps')
})

test('no helicopter near Columbia seems to fly faster than a Sea King can, however fast the clock runs',()=>{
  const slack=1.05,pictures=15 // the clock moves in whole steps: judge a quarter of a second
  for(const [level,crew] of [['easy',true],['easy',false],['medium',true]] as const){
    const m=Mission.start('mains',level),s=m.s,seen=new Set<number>()
    m.autoPlay=crew
    for(let i=0;i<4*400&&s.phase!=='complete';i++){
      const from=forceTime(s)
      if(!crew&&s.hold)m.act()
      for(let n=0;n<pictures;n++)m.advance(1/60,neutral())
      const t=forceTime(s),wall=pictures/60
      for(const h of helicopters){
        const a=station(h,from),b=station(h,t)
        if(!a||!b||Math.hypot(b.x,b.z)>nearby)continue
        const flown=Math.hypot(b.x-a.x,b.z-a.z)
        if(!flown)continue
        seen.add(h.number)
        assert(flown/wall<topSpeed*slack,level+': '+h.number+' at '+(flown/wall).toFixed(0)+' m/s, '+t.toFixed(1)+' s')
      }
    }
    if(crew)assert.equal(seen.size,4)
  }
})

test('rotor wash beats the sea under a low hover only',()=>{
  assert.equal(washAt(7),1)
  assert.equal(washAt(60),0)
  const m=Mission.start('splash','easy')
  const data=washes(sightings(m.s,0,0))
  assert.equal(data.length,16)
})

test('rotor sound fades, dulls and lags with distance when the sound is realistic',()=>{
  const out={inside:false,realistic:true}
  const near=rotorMix(30,out),far=rotorMix(1500,out)
  assert(near.gain>8*far.gain&&near.cutoff>4*far.cutoff)
  assert(Math.abs(far.delay-1500/340)<1e-9)
  // The same rule as the engines: without the setting nothing is late or dull.
  const plain=rotorMix(1500,{inside:false,realistic:false})
  assert.equal(plain.delay,engineMix({stage:1,power:1,pressure:0},{inside:false,distance:1500,realistic:false}).delay)
  assert.equal(plain.cutoff,rotorMix(30,out).cutoff>5000?plain.cutoff:near.cutoff)
  assert(plain.gain>far.gain)
  const cabin=rotorMix(30,{inside:true,realistic:true})
  assert(cabin.gain<.3*near.gain&&cabin.cutoff<250)
})

test('the rotor loop joins without a click and stays in range',()=>{
  let seed=7
  const loop=rotorLoop(24000,()=>(seed=(seed*16807)%2147483647)/2147483647)
  let peak=0,step=0
  for(let i=1;i<loop.length;i++){peak=Math.max(peak,Math.abs(loop[i]));step=Math.max(step,Math.abs(loop[i]-loop[i-1]))}
  assert(peak<=1)
  assert(Math.abs(loop[0]-loop[loop.length-1])<=step,'the ends meet')
  assert(loop.every(Number.isFinite))
})

test('side numbers are drawn from the recorded digits',()=>{
  assert.deepEqual(helicopters.map(h=>h.number).sort(),[53,64,66,70])
  for(const h of helicopters)assert.equal(new Set(strokes(h.number).map(s=>s.digit)).size,2)
})

test('hands reach the collar, lie on it and never go through the rubber',()=>{
  // Only a jump reads the helicopter, and these men are long in the water.
  const team={number:64,at:V(),heading:0,speed:0,height:12,pose:M()},cm=M()
  const ring=2.24,tube=.27,height=.31 // metres, collarPiece in models/seaKing.mjs
  let held=0
  // A calm sea with the waterline through the middle of the collar.
  for(let clock=0;clock<12;clock+=.5)for(const man of swimmers(event.collarFull+10,team,()=>height,clock))for(const arm of arms(man,cm,event.collarFull+10)){
    assert(arm.held,'the full collar is all round the hull')
    assert(arm.hand.distanceTo(arm.goal)<.02,`a hand is ${arm.hand.distanceTo(arm.goal)} m short`)
    const clear=(p:{x:number,y:number,z:number})=>Math.hypot(Math.hypot(p.x,p.z)-ring,p.y-height)-tube
    assert(clear(arm.hand)>.02,`a hand is ${clear(arm.hand)} m off the collar`)
    // The elbow is about 5 cm thick on each side of its middle.
    assert(clear(arm.elbow)>.045,`an elbow is ${clear(arm.elbow)} m off the collar`)
    held++
  }
  assert.equal(held,24*6)
})
test('nobody holds a part of the collar that is not there yet',()=>{
  const man={at:V(0,.3,-2.9),heading:0,tilt:0,stroke:0,roll:0,settled:1}
  assert.equal(grip(man,1,M(),event.thirdSwimmer),undefined)
  assert.equal(grip(man,1,M(),event.collarHalf),undefined)
  assert(grip({...man,at:V(0,.3,2.9)},1,M(),event.collarHalf))
})
test('the collar floats: no part of it is dragged under by the pitching hull',()=>{
  const m=Mission.start('splash','easy'),s=m.s,b=s.sea
  s.running=true
  while(b.clock<event.collarFull&&!s.failure)m.step(1/60)
  const ring=2.24,tube=.27,height=.31 // metres, collarPiece in models/seaKing.mjs
  const deepest=(ride:(cm:Matrix4,wave:(x:number,z:number)=>number)=>Matrix4)=>{
    let worst=0
    for(const {cm,wave} of seen)for(let k=0;k<24;k++){
      const a=k*Math.PI/12,p=V(Math.sin(a)*ring,height,Math.cos(a)*ring).applyMatrix4(ride(cm,wave))
      worst=Math.max(worst,wave(p.x,p.z)-p.y-tube)
    }
    return worst
  }
  const seen:{cm:Matrix4,wave:(x:number,z:number)=>number}[]=[]
  for(let i=0;i<60*30;i++){
    m.step(1/60)
    if(i%15)continue
    const {x,z,seconds}=b
    seen.push({cm:returnPose(s,0).cm,wave:(dx,dz)=>pacific().surface(x+dx,z+dz,seconds).h})
  }
  // Bolted to the hull it would go under. That is the fault this guards against.
  assert(deepest(cm=>cm)>.1,`fixed to the hull: ${deepest(cm=>cm)} m`)
  assert(deepest(afloat)<.05,`the top of the collar is ${deepest(afloat)} m under water`)
})
