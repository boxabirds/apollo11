// One trace for chapter starts and uninterrupted flights. Playwright
// supplies this observer after Start. It neither drives nor pauses the game.
import assert from 'node:assert/strict'
import {fromEarth,earthPhotoAt} from '../src/flight/journey.ts'
import {shadowStart} from '../src/flight/pace.ts'

export const chartEnd=shadowStart-615
export async function recordDeparture(page){
  await page.evaluate(([start,end])=>{
    const trace=window.coastTrace={disc:[],cleared:null}
    function sample(){
      const s=flight.s
      if(s.time>end)return
      requestAnimationFrame(sample)
      // Exclude the optional photo viewer, which has an independent lens.
      if(s.phase!=='outward'||s.time<start||r.frame.mode===9)return
      // The camera behind the three panes shares the exterior pass.
      const f=r.frame.outside??r.frame,c=f.cam
      const t=Math.tan(c.fov*Math.PI/360),radius=f.params[202]
      const inside=(axis,k)=>Math.abs(axis.dot(f.earth))<=
        c.forward.dot(f.earth)*k+radius*Math.hypot(1,k)
      if(!inside(c.right,t*c.aspect)||!inside(c.up,t)){
        trace.cleared??=s.time
        return
      }
      // Also measure the projected long axis. The disc can stretch
      // at the edge even with a constant angular diameter.
      const angle=c.forward.angleTo(f.earth),half=Math.asin(radius)
      const lens=t*Math.min(c.aspect,1)
      const size=Math.tan(half)/lens
      const major=(Math.tan(angle+half)-Math.tan(angle-half))/(2*lens)
      trace.disc.push({time:s.time,size,major,atlas:f.params[201],angle,fov:c.fov,sky:f.mode})
    }
    requestAnimationFrame(sample)
  },[fromEarth.start,shadowStart])
}

export function checkDeparture(disc,cleared){
  const start=disc[0],last=disc.at(-1)
  assert(start.time<21000&&start.sky===1&&start.size>.22)
  assert(last.time>chartEnd&&last.sky===7&&last.size<.05)
  assert(cleared>last.time,'Earth left early or reappeared in the turn')
  for(const [i,r] of disc.entries()){
    assert.equal(r.atlas,11)
    assert(r.size>0&&r.major>0)
    if(i)for(const axis of ['size','major']){
      assert(r[axis]<=disc[i-1][axis]+1e-6,'Earth enlarged at '+JSON.stringify(disc.slice(i-1,i+1)))
    }
    if(r.time<earthPhotoAt+5)assert(r.angle<.0003,'Earth off centre at '+r.time)
  }
  const glass=disc.findLast(d=>d.sky===1),africa=disc.find(d=>d.time>=earthPhotoAt-10)
  const chart=disc.findLast(d=>d.time<=chartEnd)
  console.log(disc.length,'frames',start.major,glass.major,africa.major,chart.major,last.major,'last limb',last.time)
}
