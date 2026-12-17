import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {levelAt,alignTimeStep} from '../src/flight/science.ts'
import {setTerrain} from '../src/flight/terrain.ts'
import {firstTime,lastTime,landmarks,progressAt,timeAtProgress} from '../src/flight/missionTime.ts'
import {neutral} from '../src/flight/state.ts'
import {suitControls} from '../src/flight/suitControls.ts'
import {seaMix} from '../src/sound/recovery.ts'
import {axes} from '../src/ui/axes.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const dt=1/60,still={id:-1,x:0,z:0}

test('pressing jump again in the air does not start another jump',()=>{
  const m=Mission.field('cores','easy'),a=m.s.astronaut,before=a.jumps
  let airborne=false
  for(let i=0;i<60*4;i++){
    // Hammer the key all the way through the crouch and the flight.
    m.advance(dt,{...neutral(),jump:i<90&&i%4<2})
    if(a.h>0)airborne=true
  }
  assert(airborne)
  assert.equal(a.jumps,before+1)
  assert.equal(a.h,0)
  assert(a.jumpDelay<=0)
})
// The director's elastic return is tested in leash.test.ts and director.test.ts.
test('Shift with W still lets A and D turn, and alone it sidesteps',()=>{
  const lope=suitControls(new Set(['w','shift','a']),still,false)
  assert.notEqual(lope.turn,0);assert.equal(lope.x,0)
  const side=suitControls(new Set(['shift','a']),still,false)
  assert.equal(side.turn,0);assert.notEqual(side.x,0)
})
test('the sea is not heard under the parachutes',()=>{
  const s=new Mission('easy').s
  s.phase='mains';s.heat.nav.h=10
  assert.equal(seaMix(s).wash,0)
  s.phase='splash'
  assert(seaMix(s).wash>0)
})
test('the reflector stays in view for a moment once it is lined up',()=>{
  let t=levelAt,wall=0
  while(t<levelAt+1.3-1e-9){t=alignTimeStep(t,dt);wall+=dt}
  assert(wall>3.5,'it was shown for '+wall.toFixed(1)+' s')
  assert.equal(alignTimeStep(3,dt),3+dt)
})
test('the time scale never changes abruptly on the way around the Earth',()=>{
  const m=new Mission('easy');m.setAutoPlay(true)
  const rates:number[]=[],span=15
  let steepest=0
  for(let i=0;i<60*600&&m.s.phase!=='tli';i++){
    if(m.s.phase==='park'&&m.speedFactor)rates.push(m.speedFactor)
    m.advance(dt,neutral())
  }
  assert(Math.max(...rates)>100)
  for(let i=span;i<rates.length;i++)steepest=Math.max(steepest,Math.abs(Math.log2(rates[i]/rates[i-span]))/(span*dt))
  assert(steepest<4.5,steepest.toFixed(1)+' doublings per second')
})
test('the progress bar leaves room for the return to Earth',()=>{
  const at=(name:string)=>progressAt(landmarks.find(e=>e.name===name)!.time)
  assert.equal(progressAt(firstTime),0);assert.equal(progressAt(lastTime),1)
  assert(at('Service module separation')<.95,at('Service module separation').toFixed(3))
  assert(at('Entry interface')<.96)
  for(const t of [-9000,0,500,40000,274000,368000,395000,560000,702500])
    assert(Math.abs(timeAtProgress(progressAt(t))-t)<.01)
})
// The crew no longer steps in on a player who waits: see control.test.ts.
test('docking controls say which way they move the ship',()=>{
  const names=axes(Mission.start('dock','easy').s).map(([,name])=>name)
  assert(names.includes('Forward')&&names.includes('Back'))
  assert(!names.includes('Close'))
})

test('closing in to dock and coasting to Columbia never jump in speed',()=>{
  const m=new Mission('easy');m.setAutoPlay(true)
  const span=16,dt=1/60
  let worst=0,where='',rates:number[]=[],phase=''
  for(let i=0;i<60*60*60&&m.s.phase!=='link';i++){
    const p=m.s.phase
    if(p!==phase){rates=[];phase=p}
    if(m.speedFactor&&['transpose','rendezvous','dock'].includes(p)){
      rates.push(m.speedFactor)
      if(rates.length>span){
        const change=Math.abs(Math.log2(rates[rates.length-1]/rates[rates.length-1-span]))/(span*dt)
        if(change>worst){worst=change;where=p+' at '+m.s.age.toFixed(0)}
      }
    }else rates=[]
    m.advance(dt,neutral())
  }
  assert.equal(m.s.phase,'link')
  assert(worst<5.2,worst.toFixed(1)+' doublings per second in '+where)
})
test('a burn that the crew takes over is not rushed',()=>{
  const m=Mission.start('loi','easy');m.proceed()
  while(m.s.phase!=='capture'||m.s.target-m.s.time>9)m.advance(1/30,neutral())
  m.s.hands='crew'
  assert(m.speedFactor<=1.5,String(m.speedFactor))
})
