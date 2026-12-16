import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import { EARTH,MOON, atmosphere,circle,coast,elements,padOrbit,speed } from '../src/flight/dynamics.ts'
import { setTerrain,ground,footprint,fromCompass,measured } from '../src/flight/terrain.ts'
import { Mission } from '../src/flight/mission.ts'
import { GET } from '../src/flight/transfer.ts'
import { ascent,SEP1,SEP2,stack,SECO } from '../src/flight/saturn.ts'
import { initShield,entryOrbit,entryStep } from '../src/flight/entry.ts'
import { reactants,tickPower } from '../src/flight/power.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)
const near=(x:number,y:number,tol:number)=>assert(Math.abs(x-y)<=tol,x+' outside '+y+' ± '+tol)
test('atmospheric layers and terrain',()=>{
  near(atmosphere(0).rho,1.225,.001)
  near(atmosphere(11000).p,22699,20)
  assert(atmosphere(50000).rho<.0011)
  near(ground(0,0),0,.05)
  assert(footprint(0,0).slope<.2)
  // The same two points of the survey, west of the site. They are now
  // given by compass from Eagle's own place in it, and heights are from
  // the ground under Eagle, 0.6 m lower than the mound's flank was. Read
  // the survey itself, so that invented pits cannot move the numbers.
  const west=(w:number,n:number)=>{const p=fromCompass(w,n);near(ground(p.x,p.z),measured(p.x,p.z),.15);return measured(p.x,p.z)}
  near(west(353.88,12.27),1.121,.01)
  near(west(503.88,12.27),6.943,.01)
})
test('AS-506 first motion, max q, cutoff and parking orbit',()=>{
  const s=padOrbit()
  let peak=0,tPeak=0,sonic=0,t=0
  for(const [time,alt,v,tol] of [[66.3,7800,600,130],[83,13600,804,125],[161.63,66100,2764,150],[548.22,187300,6919,150],[699.54,191100,7793.1,60]]){
    while(t<time-1e-8){
      const dt=Math.min(.1,time-t)
      const e=ascent(s,t,dt)
      t+=dt
      if(e.q>peak){peak=e.q;tPeak=t}
      if(!sonic&&e.mach>=1)sonic=t
    }
    near(s.r-EARTH.radius,alt,tol)
    near(speed(s),v,3)
  }
  near(sonic,66.3,.25);near(peak,35200,650);near(tPeak,83,.5)
  assert(elements(EARTH,s).ecc<.0004)
  near(stack(SEP1-.001,0).mass-stack(SEP1,0).mass,164995,1)
  near(stack(SEP2-.001,0).mass-stack(SEP2,0).mass,47121,1)
  near(stack(SECO,0).mass,135102,1)
})
test('long Kepler coast conserves energy and angular momentum',()=>{
  const p=circle(MOON,113e3);p.u=-14;p.v+=23
  const old=elements(MOON,p), L=p.r*p.v
  coast(p,MOON,64566.34)
  near(elements(MOON,p).c3,old.c3,.00001);near(p.r*p.v,L,.0001)
})
test('all chapters to Pacific, including fuel, EVA and entry',()=>{
  const s=Mission.start('complete','easy','gb').s
  assert.equal(s.failure,'')
  assert(s.astronaut.flag&&s.flag==='gb')
  assert(s.stats.walked>=6 && s.stats.dockRate<.25)
  near(s.stats.touchdown,GET.touchdown,8)
  assert(s.stats.fuel>0&&s.stats.fuel<550)
  // Eagle touched down drifting 2.1 ft/s to the crew's left (report §5.4).
  assert(s.stats.range<4 && Math.abs(s.stats.landingV)<1 && s.stats.landingH<.75)
  near(s.stats.g,6.55,.38);near(s.stats.waterAt,GET.splash,15)
  assert(s.sea.inverted&&s.sea.stableAt>0)
  near(s.time-s.stats.waterAt,460,31)
  assert(s.heat.ablated>0&&s.heat.ablated<.02)
  assert(s.heat.layers.at(-1)!<320)
  near(s.stats.splash,9,.5)
  near(s.power.energy,393,3)
  near(s.power.hydrogen,8.71,.5)
  near(s.power.oxygen,118.39,4)
})
test('a missed separation fails and can be retried from a healthy checkpoint',()=>{
  const m=Mission.start('sic','hard')
  while(!m.s.failure&&m.s.phase==='sic')m.step(.1)
  assert.match(m.s.failure,/sequencer/)
  m.retry()
  assert(!m.s.failure&&m.s.time===0)
  m.expedite();m.act();m.expedite()
  assert.equal(m.s.phase,'sii')
})
test('manual thrust loss has real consequences',()=>{
  const m=Mission.start('final','hard')
  m.act()
  for(let i=0;i<3000&&!m.s.failure;i++)m.step(.025,{x:0,y:-1,z:0,yaw:0,jump:false})
  assert(m.s.failure)
})
test('blind entry at full lift-down exceeds 12 g',()=>{
  const sh=initShield(),o=entryOrbit()
  for(let j=0;j<2000;j++)entryStep(o,sh,.05,180)
  assert(sh.peakG>12)
})
test('fuel cell reaction conserves mass and disconnected stacks collapse bus',()=>{
  const w=reactants()
  const fuel=w.hydrogen+w.oxygen
  tickPower(w,0,3600)
  near(w.water+w.hydrogen+w.oxygen+3600*.000054,fuel,1e-6)
  w.stacks.fill(false)
  tickPower(w,3600,3612)
  assert(w.main===0&&w.overload>10)
})
