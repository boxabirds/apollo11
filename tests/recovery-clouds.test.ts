import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {cloudBanks} from '../src/flight/localWeather.ts'
import {earthAxes} from '../src/flight/geography.ts'
import {DEG} from '../src/flight/math.ts'
import {Mission} from '../src/flight/mission.ts'
import {lowCloudDrift,recoveryFrame,recoveryPlace,recoveryPoint,recoveryWidth} from '../src/flight/recoveryAir.ts'
import {seaHeading} from '../src/flight/sea.ts'
import {GET} from '../src/flight/transfer.ts'

const shader=(name:string)=>readFileSync(new URL('../src/gpu/'+name+'.wgsl',import.meta.url),'utf8')
const place=(lat:number,lon:number,time:number,hdg=seaHeading)=>
  recoveryPlace(lat,lon,time,earthAxes({lat,lon,hdg}),new Float32Array(8))
const marine=cloudBanks.find(b=>b.kind==='marine')!

test('the globe and the map of the recovery area share one place and one moving air',()=>{
  const globe=shader('globe')
  const [,speed,radius]=globe.match(/eq90\.w\*select\(([\d.]+)\/(\d+)\./)!
  assert.equal(+speed/+radius,lowCloudDrift)
  const site=globe.match(/recoverySite=vec3f\(([^)]+)\)/)![1].split(',').map(Number)
  site.forEach((v,i)=>assert.ok(Math.abs(v-recoveryFrame.centre[i])<2e-6,`${v} ${recoveryFrame.centre[i]}`))
  assert.equal(+shader('recoveryClouds').match(/bankDepth=([\d.]+);/)![1],marine.thickness)
})
test('the splash point is the middle of the map, with the scene along its axes',()=>{
  const p=place(recoveryPoint.lat,recoveryPoint.lon,GET.splash)
  assert.ok(Math.hypot(p[0],p[1])<1)
  for(const [i,v] of [[4,1],[5,0],[6,0],[7,1]])assert.ok(Math.abs(p[i]-v)<1e-4,`${i} ${p[i]}`)
  const ahead=place(recoveryPoint.lat+.001*Math.cos(seaHeading),recoveryPoint.lon+.001*Math.sin(seaHeading)/Math.cos(recoveryPoint.lat),GET.splash)
  assert.ok(Math.abs(ahead[0]-6371)<10&&Math.abs(ahead[1])<10)
})
test('cloud passes below at the true ground speed from 41 km to the water, without a jump',()=>{
  const m=Mission.start('entry','easy'),s=m.s
  m.setAutoPlay?.(true);s.running=true
  let last:number[]|undefined,far=0,steps=0
  for(let i=0;i<60*1300&&s.phase!=='splash';i++){
    m.step(1/60)
    const n=s.heat.nav
    if(s.heat.elapsed<250||n.h>41600)continue
    const p=place(n.lat,n.lon,s.time,s.heat.track)
    if(last){
      const speed=Math.hypot(p[0]-last[0],p[1]-last[1])*60
      assert.ok(Math.abs(speed-Math.hypot(n.n,n.e))<18,`${speed} against ${Math.hypot(n.n,n.e)} at ${n.h}`)
      steps++
    }
    last=[p[0],p[1]]
    far=Math.max(far,Math.abs(p[0]),Math.abs(p[1]))
  }
  assert.ok(steps>10000)
  // The view reaches 100 km and more beyond the capsule at the top of the fade.
  assert.ok(far<recoveryWidth/2-90000,`${far}`)
  assert.ok(Math.hypot(...last!)<15000)
  assert.ok(Math.abs(recoveryPoint.lat/DEG-13.3)<1e-9)
})
