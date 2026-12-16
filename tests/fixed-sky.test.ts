import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {Mission} from '../src/flight/mission.ts'
import {EARTH} from '../src/flight/dynamics.ts'
import {DEG} from '../src/flight/math.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {greenwich} from '../src/flight/transferFrame.ts'
import {Frame} from '../src/gpu/geometry.ts'
import {lunarView} from '../src/world/celestial.ts'
import {lunarCamera} from '../src/world/navigation.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

test('the shader turns the Earth by the same law as the flight',()=>{
  const sky=readFileSync('src/gpu/sky.wgsl','utf8')
  const value=(name:string)=>Number(sky.match(new RegExp('const '+name+'=([-\\d.e]+);'))?.[1])
  assert(Math.abs(value('launchMeridian')*DEG-greenwich(0))<1e-9)
  assert.equal(value('earthSpin'),EARTH.omega)
})
test('the stars stay put on the orbit map while Columbia goes round the Moon',()=>{
  const m=Mission.start('orbit','easy'),s=m.s
  const first:Vector3[]=[]
  let turned=0,last=s.orbit.theta
  for(let k=0;k<=24;k++){
    const f=new Frame(new Map())
    f.cam.aspect=1.6
    lunarView(f,s,false)
    f.cam.eye.set(9,5,28);f.cam.target.set(0,0,0);f.cam.fov=47;f.cam.build(1.6)
    lunarCamera(f,s,1,{yaw:0,pitch:0,zoom:1,panX:0,panY:0})
    const b=f.basis!,g=greenwich(s.time)
    for(const [i,d] of [[1,0,0],[0,1,0],[0,0,1]].entries()){
      // A direction fixed in space, through the rotating Earth to the screen.
      const e=[Math.cos(g)*d[0]+Math.sin(g)*d[1],Math.cos(g)*d[1]-Math.sin(g)*d[0],d[2]]
      const v=new Vector3(...[0,1,2].map(j=>b[j]*e[0]+b[3+j]*e[1]+b[6+j]*e[2]) as [number,number,number])
      const c=f.cam,seen=new Vector3(new Vector3(...c.right).dot(v),new Vector3(...c.up).dot(v),new Vector3(...c.forward).dot(v))
      if(!k)first[i]=seen
      else assert(seen.angleTo(first[i])<.35*DEG,k+' axis '+i+' moved '+(seen.angleTo(first[i])/DEG).toFixed(2)+'°')
    }
    m.coastTo(s.time+600)
    turned+=s.orbit.theta-last;last=s.orbit.theta
  }
  assert(turned>360*DEG)
})
