import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {play} from './cameraTrace.ts'
import {FrontSide} from '../src/world/frontSide.ts'
import {eagleBetween} from '../src/world/crewCamera.ts'
import {Chase,walkOffset} from '../src/world/chase.ts'
import {angle} from '../src/flight/math.ts'
import type {State} from '../src/flight/state.ts'

const dt=1/60,far={x:500,z:0},eagle={x:0,z:0}
const off=(yaw:number,facing:number)=>Math.cos(yaw-facing)
test('the lens walks round to the front of a man at a stroll, and a short turn on the spot does not send it',()=>{
  const front=new FrontSide(),man={at:new Vector3(),facing:0},own=Math.PI
  let last=front.turn('walk',own,man.at,5,[man],far,0,true),speed=0
  assert.equal(last,0,'it sets out from where it stands')
  for(let t=dt;t<8;t+=dt){
    const now:number=front.turn('walk',own,man.at,5,[man],far,t,true),v:number=(now-last)/dt
    assert(Math.abs(v)<.65&&Math.abs(v-speed)<.06,'no jerk at '+t.toFixed(2))
    last=now;speed=v
  }
  assert(off(own+last,man.facing)>.3,'his front shows: '+off(own+last,man.facing))
  man.facing=Math.PI
  for(let t=8;t<8.6;t+=dt)front.turn('walk',own,man.at,5,[man],far,t,true)
  man.facing=0
  let most=0
  for(let t=8.6;t<14;t+=dt)most=Math.max(most,Math.abs(front.turn('walk',own,man.at,5,[man],far,t,true)-last))
  assert(most<.35,'moved '+most)
})
test('beside Eagle the lens stays on the open side',()=>{
  for(let i=0;i<16;i++){
    const front=new FrontSide(),man={at:new Vector3(6,0,0),facing:i*Math.PI/8}
    const yaw=Math.PI/2+front.turn('walk',Math.PI/2,man.at,5,[man],eagle,0)
    assert(!eagleBetween(man.at,yaw,5,eagle),'facing '+i)
  }
})
test('on the walk back from the crater the front of the commander shows',()=>{
  // The lens once followed 50 s behind his back on this leg.
  const hz=6
  let backs=0,frames=0
  for(const s of play({start:'eva',hz,seconds:1340,until:s=>s.astronaut.work===8})){
    if(s.wall<1284||!s.label.startsWith('walk 7'))continue
    frames++
    if(Math.max(...s.facing.map((f,i)=>f.clone().setY(0).normalize().dot(s.eye.clone().sub(s.people[i]).setY(0).normalize())))<0)backs++
  }
  assert(frames>20*hz,'frames '+frames)
  assert(backs<frames*.3,(backs/hz).toFixed(1)+' s of '+(frames/hz).toFixed(0)+' s show only backs')
})
const bearingOf=(turn:number)=>turn+Math.atan2(walkOffset.x,walkOffset.z)
const walker=()=>({phase:'eva',descent:{x:0,z:0},astronaut:{ladder:1,work:0,move:true,x:20,z:0,dx:0,dz:0,heading:0}}) as unknown as State
test('behind a composed shot that has the whole picture, the walking shot comes within reach of it',()=>{
  const chase=new Chase(),s=walker()
  s.astronaut.move=false
  chase.follow(s,0)
  for(let i=0;i<16;i++){
    const shot=i*Math.PI/8
    chase.within(shot,s.descent)
    const swing=Math.abs(angle(bearingOf(chase.turn!)-shot))
    assert(swing<1.51||eagleBetween(new Vector3(20,0,0),shot,5,s.descent)||eagleBetween(new Vector3(20,0,0),shot+1.5,5,s.descent)||eagleBetween(new Vector3(20,0,0),shot-1.5,5,s.descent),'bearing '+i+': '+swing)
  }
})
test('as he arrives the lens ends its move: it neither stops dead nor sets out again',()=>{
  const chase=new Chase(),s=walker(),a=s.astronaut
  a.dx=1;chase.follow(s,0);a.heading=angle(bearingOf(chase.turn!)+Math.PI)
  let t=dt,last=chase.follow(s,t)!,speed=0
  for(;t<2;t+=dt){const now=chase.follow(s,t)!;speed=angle(now-last)/dt;last=now}
  assert(Math.abs(speed)>.2,'under way at '+speed)
  a.work=7;a.move=false;a.dx=0;a.heading+=2
  for(;t<9;t+=dt){
    const now=chase.follow(s,t)!,v=angle(now-last)/dt
    assert(Math.abs(v-speed)<.06,'no jerk at '+t.toFixed(2)+': '+speed+' to '+v)
    last=now;speed=v
  }
  assert(Math.abs(speed)<.01)
})
