import {readFileSync} from 'node:fs'
import {setTerrain} from '../src/flight/terrain.ts'
import {Mission} from '../src/flight/mission.ts'
import {inventory,areaPerKg,parcels} from '../src/flight/regolith.ts'
import assert from 'node:assert/strict'
setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const m=Mission.start('eva','easy'),s=m.s,a=s.astronaut,dt=1/60
let peak=0,flights=0,flaws=0,start=performance.now(),cost=[]
let n=0,copied=0,maxRetained=0
for(let i=0;i<110000&&s.phase==='eva';i++){
  if(s.hold||i%30===0&&a.ladder>=1&&!a.move&&!a.work)m.act()
  const t=performance.now()
  m.step(dt)
  cost.push(performance.now()-t)
  if(!a.soil)continue
  const d=a.soil,b=inventory(d)
  peak=Math.max(peak,b.air);flights=Math.max(flights,d.active.length)
  flaws=Math.max(flaws,Math.abs(b.error))
  maxRetained=Math.max(maxRetained,a.prints.length)
  if(d.events>n){
    n=d.events
    if(n%100===0){
      const restored=JSON.parse(JSON.stringify(d))
      assert.deepEqual(inventory(restored),b)
      copied++
    }
  }
}
const d=a.soil
console.log({areaPerKg,parcels,peak,flights,flaws,time:performance.now()-start,events:d.events,maxRetained,copied})
console.log({...inventory(d),emitted:d.emitted,transferred:d.transferred})
for(const id of ['boot','leg','glove','tools','pads'])console.log(id+' mg',d[id].map(x=>+(x*1e6).toFixed(2)))
cost.sort((a,b)=>a-b)
console.log([.5,.95,.999,1].map(x=>cost[Math.round((cost.length-1)*x)]))
assert.equal(s.phase,'return')
assert(flaws<1e-9)
assert.equal(d.active.length,0)
assert(d.events>1000&&maxRetained===d.events&&copied>=10)
assert(peak>0&&flights*parcels<=4096)
assert(d.boot.every(m=>m>0)&&d.leg.every(m=>m>0)&&d.glove.every(m=>m>0)&&d.tools.every(m=>m>0))
assert.equal(d.cores,3)
