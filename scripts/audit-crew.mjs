// Sweep every shared section between the sampling table and the solar
// wind collector. Run with node --import tsx scripts/audit-crew.mjs.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {neutral} from '../src/flight/state.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {collectFoilTime,returnFoil,secondStaff,staffSite} from '../src/flight/operations.ts'
import {tableSpace} from '../src/flight/crewClearance.ts'
import {job,windSite} from '../src/flight/fieldwork.ts'

setTerrain(Uint8Array.from(readFileSync('public/assets/world/tranquility.bin')).buffer)
const mission=Mission.field('basalt','hard')
const start=structuredClone(mission.s)
for(const hz of [30,60,120])for(const assisted of [false,true]){
  let passed=0,holds=0,maxHold=0,gap=Infinity,speed=0,leader=Infinity,pilot=Infinity,pathError=0
  let slowest=0
  for(let id=0;id<32;id++){
    const s=mission.s=structuredClone(start),a=s.astronaut
    const target=id<14?returnFoil(1.86+.69*id):id<24?returnFoil(11.3+1.01*(id-14)):id<26?windSite:secondStaff
    const status=[hz,assisted,id].join(' ')
    let going=true,stalled=0
    function step(input=neutral()){
      const x=a.partnerX,z=a.partnerZ,t=a.foilTime
      mission.step(1/hz,input)
      if(t<collectFoilTime){
        const pose=returnFoil(a.foilTime)
        pathError=Math.max(pathError,Math.hypot(a.partnerX-pose.x,a.partnerZ-pose.z))
        if(a.foilTime===t)stalled++
      }
      speed=Math.max(speed,hz*Math.hypot(a.partnerX-x,a.partnerZ-z))
      gap=Math.min(gap,Math.hypot(a.x-a.partnerX,a.z-a.partnerZ))
      const site=staffSite(a)
      if(site){
        leader=Math.min(leader,Math.hypot(site.x-a.x,site.z-a.z))
        pilot=Math.min(pilot,Math.hypot(site.x-a.partnerX,site.z-a.partnerZ))
      }
    }
    // Walk, run, jump, stop at a point on the route or follow the pilot.
    for(let j=0;j<hz*(assisted?18:40);j++){
      const time=j/hz
      const p=id<28?target:{x:a.partnerX,z:a.partnerZ}
      const x=p.x-a.x,z=p.z-a.z
      if(id<28&&Math.hypot(x,z)<.3)going=false
      const leave=id>24?30:18
      if(time>=leave){
        going=false
        step({...neutral(),z:time>=leave+4?0:-1,yaw:-Math.PI/2})
      }else step({...neutral(),z:going?-1:0,run:id!==28&&id%5!==1,yaw:Math.atan2(-x,-z),
        jump:(id===31||id%4===2)&&j%Math.round(2.6*hz)===6})
    }
    // A manual sidestep or the route assist must let the transfer finish.
    if(!assisted)for(let j=0;j<32*hz&&a.foilTime<collectFoilTime;j++){
      step({...neutral(),z:j<6*hz?-1:0,yaw:-.11})
    }
    s.level='easy'
    let ticks=0
    while(ticks<90*hz&&(a.done===job.coreB||a.foilTime<collectFoilTime)){
      if(a.done===job.coreB&&(s.hold||!a.move&&!a.work&&ticks%Math.round(hz/2)===0))mission.act()
      step();ticks++
    }
    if(stalled)holds++
    maxHold=Math.max(maxHold,stalled/hz)
    slowest=Math.max(slowest,ticks/hz)
    assert.equal(a.done,job.tools,'unreached table '+status)
    assert.equal(a.foilTime,collectFoilTime,'pilot blocked '+status)
    assert.equal(s.failure,'',status)
    passed++
  }
  console.log(JSON.stringify({hz,assisted,passed,holds,maxHold,slowest,gap,leader,pilot,speed,pathError}))
  assert(holds>0&&pathError<1e-7&&speed<1.6)
  assert(gap>=tableSpace-1e-7&&leader>=.377-1e-7&&pilot>.449)
}
