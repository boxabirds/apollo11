import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {transferView} from '../src/world/celestial.ts'
import {coastRoll} from '../src/world/coastAttitude.ts'
import {transit} from '../src/flight/journey.ts'
import {shadowStart,shadowEnd,shadowRate,shadowSeconds} from '../src/flight/pace.ts'
import {greenwich} from '../src/flight/transferFrame.ts'

const hours=(h:number,m=0,s=0)=>3600*h+60*m+s
function crossing(){
  const m=Mission.start('outward','easy')
  m.proceed();m.step(14)
  return m
}
const frame=new Frame(new Map())
const shadowOf=(m:Mission)=>{frame.reset();transferView(frame,m.s);return frame.params[139]}

test('the exposure opens only inside the Moon’s shadow, when the crew saw the corona',()=>{
  const m=crossing(),s=m.s
  const at=(t:number)=>{while(s.time<t)m.step(Math.min(60,t-s.time));return shadowOf(m)}
  assert.equal(at(hours(60)),0)
  assert.equal(frame.params[138],1,'sunlight hides the stars')
  // The Sun goes behind the limb at about 071:05. Armstrong at 071:59:20 sees the sky full of stars.
  const edge=at(hours(71,12)),stars=at(hours(71,59,20))
  assert(edge>0&&edge<1,'the eye is still adapting: '+edge)
  assert(stars>.95,'stars at 071:59: '+stars)
  assert(frame.params[138]<.05)
  // Armstrong at 073:17:24 still sees the whole circumference in shadow and earthlight.
  assert(at(hours(73,17,24))>.95)
  assert.equal(frame.light,0)
  assert.equal(at(hours(74,10)),0,'back in sunlight')
})

test('the corona leans along the ecliptic, where the Sun is',()=>{
  // The pole in sky.wgsl, in the axes of fixedSky: equinox, north, 90 degrees east of the equinox.
  const pole=V(0,.917413,-.397936)
  const m=crossing(),s=m.s
  while(s.time<shadowStart)m.step(Math.min(60,shadowStart-s.time))
  shadowOf(m)
  const b=frame.basis!,v=frame.sun
  const e=[0,3,6].map(i=>v.x*b[i]+v.y*b[i+1]+v.z*b[i+2])
  const a=greenwich(s.time)
  const fixed=V(Math.cos(a)*e[0]-Math.sin(a)*e[1],e[2],Math.sin(a)*e[0]+Math.cos(a)*e[1])
  assert(Math.abs(fixed.dot(pole))<.002,'Sun off the ecliptic by '+fixed.dot(pole))
})

test('the automatic crossing slows down in the shadow, with the ship’s roll stopped',()=>{
  const m=crossing(),s=m.s
  assert(m.travelling)
  let seen=0
  for(let i=0;i<60*60&&s.phase==='outward';i++){
    if(s.time>=shadowStart&&s.time<shadowEnd){
      seen++
      assert(Math.abs(transit(s).rate-shadowRate)<.01)
      assert.equal(transit(s).arrive,1,'the camera is back at the ship')
      assert(shadowOf(m)>.95)
    }
    if(s.time>=shadowStart-60)assert.equal(coastRoll(s,s.time),coastRoll(s,shadowEnd))
    m.advance(1/60,neutral())
  }
  assert(Math.abs(seen-60*shadowSeconds)<=1,'frames in the shadow: '+seen)
  assert.equal(s.phase,'loi')
})
