import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import type {Matrix4} from 'three'
import {MOON} from '../src/flight/dynamics.ts'
import {angle,DEG} from '../src/flight/math.ts'
import {Mission} from '../src/flight/mission.ts'
import {descentSunrise,firstLight,ridgeSunrise} from '../src/flight/pace.ts'
import {FlightArchive} from '../src/flight/seek.ts'
import {solarFraction,solarRadius} from '../src/flight/solar.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {Frame,V} from '../src/gpu/geometry.ts'
import {lunarView} from '../src/world/celestial.ts'
import {installHorizon,LunarHorizon} from '../src/world/lunarHorizon.ts'
import {decodeMap,globalField} from '../src/world/moon-height.ts'
import {World} from '../src/world/world.ts'
import {sightLine} from './sight-line.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const near=(value:number,target:number,epsilon:number)=>
  assert(Math.abs(value-target)<=epsilon,value+' vs '+target+' ± '+epsilon)
const source=gunzipSync(readFileSync('public/assets/world/lola.bin'))
function load(small:boolean){
  const width=globalField.w/(small?2:1)
  const raw=new Uint16Array(width*width/2)
  decodeMap(source,globalField,raw,small)
  installHorizon(raw,width,width/2)
}
function world(){
  return Object.assign(Object.create(World.prototype),{
    mode:0,zoom:1,yaw:0,pitch:0,panX:0,panY:0,shake:false
  }) as World
}
const f=new Frame(new Map())
const seed=Mission.start('low','easy').s
const boost=Mission.start('tli','easy').s
function copy(lunar:boolean){
  const m=new Mission('easy')
  m.s=structuredClone(lunar?seed:boost)
  return m
}

test('solar slices agree with closed-form eclipse area across three spherical elevations and the map seam',()=>{
  const r=MOON.radius+105e3
  for(const width of [5760,2880]){
    // The constructor only reads the central band of this constant field.
    const map=new LunarHorizon(new Uint16Array(width*160),width,160)
    for(const h of [-4096,0,4096]){
      map.heights.fill(h)
      const ratio=(MOON.radius+h)/r
      const dip=Math.acos(ratio)
      for(let i=-110;i<=110;i+=2){
        const el=-dip+i*solarRadius/100
        const sun=V(Math.cos(el),Math.sin(el),0)
        const measured=map.visible(-Math.PI+dip,0,r,sun,solarRadius)
        near(measured,solarFraction(ratio,-sun.y),.008)
      }
    }
    // Out-of-band paths fall back to the mean sphere.
    const dip=Math.acos(MOON.radius/r)
    const sun=V(Math.cos(dip),-Math.sin(dip),0)
    near(map.visible(0,10*DEG,r,sun,solarRadius),solarFraction(MOON.radius/r,-sun.y),1e-8)
  }
})

test('LOLA ridge delays half illumination and the display cue stays stable on seek and lower detail',()=>{
  const archive=new FlightArchive()
  const steps=archive.seek(ridgeSunrise,'easy','us')
  let result=steps.next()
  while(!result.done)result=steps.next()
  const event=result.value
  assert.equal(event.phase,'low')
  assert.equal(event.time,ridgeSunrise)
  const played=Mission.start('doi','easy')
  while(played.s.phase==='doi'&&!played.s.failure)played.step(1/60)
  assert.equal(played.s.phase,'low')
  played.step(ridgeSunrise-played.s.time)
  for(const small of [false,true]){
    load(small)
    const m=copy(true)
    m.step(descentSunrise-m.s.time)
    lunarView(f,m.s,false)
    assert.equal(f.light,0)
    let prior=0,half=0
    for(let i=0;i<245;i++){
      lunarView(f,m.s,false)
      assert(f.light>=prior-.00001&&f.light-prior<.015)
      prior=f.light
      if(!half&&f.light>=.5)half=m.s.time
      m.step(.1)
    }
    assert.equal(prior,1)
    near(half,ridgeSunrise,.45)
    const direct=copy(true)
    direct.step(ridgeSunrise-direct.s.time)
    lunarView(f,direct.s,false)
    const nominal=f.light
    near(nominal,.5,.05)
    for(const state of [played.s,event,JSON.parse(JSON.stringify(direct.s))]){
      lunarView(f,state,false)
      near(f.light,nominal,.001)
      assert.equal(f.params[163],9)
      const center=Math.asin(f.params[168])
      near(Math.asin(f.sun.y),center,.001)
    }
  }
})

test('the disc clears actual stage, capsule and Eagle meshes, leaving drag and zoom intact',()=>{
  const frame=new Frame(new Map()),w=world()
  const poses:[string,Matrix4][]=[]
  frame.draw=(id,p)=>{if(typeof id==='string'&&id!=='lunarRelief')poses.push([id,p.clone()])}
  const shapes=new Map<string,ReturnType<typeof sightLine>>()
  for(const lunar of [false,true]){
    const m=copy(lunar),s=m.s,at=lunar?ridgeSunrise:firstLight
    while(s.time<at-1e-6)m.step(Math.min(at-s.time,lunar?50:1/60))
    const before=structuredClone(s)
    for(const aspect of [390/844,1,16/9,2.37]){
      w.yaw=w.pitch=0;w.zoom=1;w.mode=0
      frame.reset();poses.length=0;w.draw(frame,s,aspect,1/60)
      const {cam:c,sun}=frame
      const point=c.ndc(c.eye.clone().addScaledVector(sun,1e5))
      assert(point.x>.38&&point.x<.6&&point.y>.29&&point.y<.36)
      const distance=c.eye.distanceTo(c.target)
      const bearing=Math.atan2(c.forward.x,c.forward.z)
      const elevation=Math.asin(c.forward.y)
      assert(poses.length>8)
      for(const [id,p] of poses){
        if(!shapes.has(id))shapes.set(id,sightLine(id))
        for(const cut of [V(),c.right,c.up,c.right.clone().negate(),c.up.clone().negate()]){
          const goal=c.eye.clone().addScaledVector(sun,200).addScaledVector(cut,200*frame.params[131])
          assert.equal(shapes.get(id)!(p,c.eye,goal),'')
        }
      }
      w.yaw=.26;w.pitch=.17;w.zoom=.8
      frame.reset();w.draw(frame,s,aspect,1/60)
      near(angle(Math.atan2(c.forward.x,c.forward.z)-bearing),.26,1e-6)
      near(Math.asin(c.forward.y)-elevation,-.17,1e-6)
      near(c.eye.distanceTo(c.target),.8*distance,1e-5)
      w.yaw=w.pitch=0;w.zoom=1;w.mode=1
      frame.reset();w.draw(frame,s,aspect,1/60)
      assert(c.forward.angleTo(frame.sun)>.5)
    }
    assert.deepEqual(s,before)
  }
})

test('adaptive tracking rounds both sunrises without a view jump at 30 and 60 Hz',()=>{
  for(const lunar of [false,true])for(const [aspect,hz] of [[16/9,60],[390/844,30]]){
    const m=copy(lunar),s=m.s,phase=s.phase,w=world()
    let shown=0,partial=0
    const last=V()
    for(let i=0;i<hz*45&&s.phase===phase;i++){
      if(lunar&&s.time>ridgeSunrise+732)break
      m.advance(1/hz,neutral())
      if(phase!==s.phase)break
      f.reset();w.draw(f,s,aspect,1/hz)
      const c=f.cam,spot=c.ndc(c.eye.clone().addScaledVector(f.sun,1e5))
      if(f.light>0&&f.light<1)partial+=1/hz
      if(Math.abs(spot.x)<.9&&Math.abs(spot.y)<.8&&f.light>.5)shown+=1/hz
      if(i){
        const speed=c.forward.angleTo(last)/DEG*hz
        assert(speed<65,'turn '+speed+' deg/s at '+s.time)
      }
      last.copy(c.forward)
    }
    assert(!s.failure)
    assert(shown>2.4&&partial>1.32,'shown '+shown+' s, partial '+partial+' s')
  }
})
