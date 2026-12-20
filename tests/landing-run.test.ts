import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mission} from '../src/flight/mission.ts'
import {migrateLunar} from '../src/flight/lunarSave.ts'
import {DPS,P64,P66,SURFACE_V,TAKEOVER,restYaw,verticalSpeedFor} from '../src/flight/eagle.ts'
import {localDatum} from '../src/flight/lunarGravity.ts'
import {commanderRun,computerAim,forwardSpeed,overfly,siteAhead,timeToContact} from '../src/flight/landingRun.ts'
import {firstBlock,rockField,stonesFrom,westCrater} from '../src/flight/rocks.ts'
import {neutral,type State} from '../src/flight/state.ts'
import {compass,footprint,ground,setTerrain} from '../src/flight/terrain.ts'
import {GET,LB} from '../src/flight/transfer.ts'
import {lmReadings,sightTarget} from '../src/world/lmCabin.ts'
import {job} from '../src/flight/fieldwork.ts'
import {brief} from '../src/ui/task.ts'
import {cabinSpeed,directHands,rateOfDescentHands} from './landing-pilots.ts'
setTerrain(readFileSync('public/assets/world/tranquility.bin').buffer as ArrayBuffer)

const foot=.3048
const near=(a:number,b:number,e:number,label='')=>assert(Math.abs(a-b)<=e,`${label} ${a} is not within ${e} of ${b}`)
const since=(s:State)=>s.time-GET.pdi
const approach=Mission.start('approach','easy').s
function fly(level:'easy'|'medium'|'hard',auto=false,from=approach){
  const m=new Mission(level)
  m.s=structuredClone(from);m.s.level=level
  if(auto)m.setAutoPlay(true)
  return m
}

// Surface Journal and Mission Report table 5-I, seconds from ignition at
// 102:33:05: height in feet, sink in ft/s and the forward speed in ft/s.
const calls:[number,number,number|null,number|null][]=[
  [606,600,19,null],[611,540,15,null],[621,400,9,58],[628,350,4,null],[630,330,3.5,null],[641,300,3.5,47],
  [647,270,1.5,null],[662,250,2.5,19],[671,220,3.5,13],[679,200,4.5,null],[686,160,6.5,null],[695,120,null,null],
  [700,100,3.5,9],[709,75,.5,6],[723,60,2.5,2],[732,40,2.5,null],[736,30,2.5,null],[740,20,.5,4]]

test('the approach pitches over at high gate and aims 1,100 ft short, among the boulders',()=>{
  const m=fly('easy'),s=m.s,d=s.descent
  near(since(s),P64,1e-6)
  // Mission Report §5.3: 7,129 ft and 125 ft/s at high gate.
  near(d.h/foot,7129,3);near(-s.orbit.u/foot,125,.2)
  near(d.tilt,55.5,.2,'pitch before the gate')
  near(overfly/foot,1100,1e-9)
  const aim=compass(computerAim.x,computerAim.z)
  near(-aim.west,335.3,.1);near(aim.north,0,1e-9)
  // The sight is on that point, not on where Eagle will land.
  assert.deepEqual(sightTarget(s),computerAim)
  const rows=new Map<number,{h:number,lpd:number,tilt:number,sink:number}>()
  let seen=0
  while(s.phase==='approach'&&!s.failure){
    m.step(1/60)
    const t=Math.round(since(s)*60)/60
    if(Number.isInteger(t))rows.set(t,{h:d.h/foot,lpd:lmReadings(s).lpd,tilt:d.tilt,sink:-s.orbit.u/foot})
    if(s.phase==='approach'){
      // The pitch-over brings the aim point onto the designator, and from
      // then on above the 65° that the window allows (TN D-6846).
      const lpd=lmReadings(s).lpd
      assert(lpd>25&&lpd<(since(s)<P64+4?72:65),'designator at '+since(s)+': '+lpd)
      seen++
    }
  }
  assert(seen>6000)
  // "The LM pitch has decreased rapidly from about 55 degrees to 45" and is
  // "about 20 degrees when Neil takes manual control" (Surface Journal).
  near(rows.get(513)!.tilt,45,.6)
  near(rows.get(607)!.tilt,17.3,.5)
  // Radar low scale, below 2,500 ft, at 102:42:19.
  near(rows.get(554)!.h,2500,160)
  // "47 degrees" near 102:42:35, "35 degrees. 750" and "700 feet ... 33 degrees".
  near(rows.get(566)!.lpd,47,2.5)
  const at=(feet:number)=>[...rows.values()].reduce((a,b)=>Math.abs(b.h-feet)<Math.abs(a.h-feet)?b:a)
  // Read to a degree, "as much as 2 seconds old" (Fjeld, Surface Journal).
  near(at(750).lpd,35,3,'designator at 750 ft');near(at(750).sink,23,1.5)
  near(at(700).lpd,33,3,'designator at 700 ft');near(at(700).sink,21,1.5)
  // Takeover, attitude hold at 102:43:13.
  assert.equal(s.phase,'final');assert(s.hold)
  near(since(s),TAKEOVER,1e-6)
  near(d.h/foot,575,12);near(-s.orbit.u/foot,18,.3)
  near(cabinSpeed(s).forward/foot,65,.5)
  const here=compass(d.x,d.z)
  near(-here.west,920,2);near(here.north,0,.5)
  // In Easy the commander takes over by himself. Above it the player does.
  assert.equal(brief(m,['Take over','']),undefined)
  assert.match(brief(fly('medium',false,s),['Take over',''])!.goal,/level off and fly on past them/)
})

test('West Crater and its blocks are there to be seen and to be hit',()=>{
  // A bowl 29 m deep, 540 m east and 105 m south of Eagle in the survey.
  const centre=compass(westCrater.x,westCrater.z)
  near(-centre.west,540,1);near(centre.north,-105,1)
  assert(ground(westCrater.x,westCrater.z)< -25)
  const blocks=rockField().filter(b=>b.id>=firstBlock)
  assert(blocks.length>2000)
  const from=(b:{x:number,z:number})=>Math.hypot(b.x-westCrater.x,b.z-westCrater.z)
  // "About one or two crater diameters around it": none past four radii.
  assert(blocks.every(b=>from(b)<4*westCrater.rim+1))
  const tall=blocks.map(b=>b.top-b.bed).sort((a,b)=>a-b)
  // "Up to 2 to 3 meters in size."
  assert(blocks.some(b=>2*b.radius>2.5)&&blocks.every(b=>2*b.radius<4))
  assert(tall[tall.length>>1]>.2&&tall.at(-1)!>1.2&&tall.at(-1)!<2.5)
  // Around the computer's aim point, and none near Eagle.
  const around=blocks.filter(b=>Math.hypot(b.x-computerAim.x,b.z-computerAim.z)<40)
  assert(around.length>8,'blocks near the aim point '+around.length)
  assert(blocks.every(b=>Math.hypot(b.x,b.z)>200))
  // The same stones are drawn. Far ones under a pixel are left out.
  const seen=stonesFrom(computerAim.x,computerAim.z)
  assert(around.every(b=>seen.includes(b)))
  assert(stonesFrom(0,0).length<rockField().length&&stonesFrom(0,0).length<3200)
  // Coming down on one ends the landing. Hover a few metres over a tall
  // block on level ground and let the rate of descent carry Eagle down.
  const m=fly('medium'),s=m.s,d=s.descent
  while(s.phase==='approach')m.step(1/60)
  m.act()
  const level=(b:{x:number,z:number})=>[-4,0,4].every(u=>[-4,0,4].every(v=>footprint(b.x+u,b.z+v).slope<.09&&footprint(b.x+u,b.z+v).roughness<.4))
  const block=blocks.filter(b=>b.top-b.bed>1&&from(b)>1.6*westCrater.rim&&level(b))[0]
  assert(block)
  for(const [dx,blocked] of [[2,true],[14,false]] as const){
    const hover=fly('medium',false,s),q=hover.s,e=q.descent
    Object.assign(e,{x:block.x+dx,z:block.z,vx:0,dz:0,speedX:0,speedZ:0,tilt:0,roll:0,tiltTarget:0,rollTarget:0,rod:-.6,yaw:restYaw})
    Object.assign(q.orbit,{r:localDatum+ground(e.x,e.z)+(e.x*e.x+e.z*e.z)/(2*localDatum)+6,u:-.6,v:SURFACE_V})
    for(let i=0;i<60*60&&q.phase==='final'&&!q.failure;i++)hover.step(1/60)
    assert.equal(q.failure,blocked?'Eagle came down on a boulder':'',dx+' m from the block')
    if(!blocked)assert.equal(q.phase,'landed')
  }
})

for(const [name,auto] of [['assisted in Easy',false],['on Auto play',true]] as const)for(const hz of [30,60,120]){
  test(`${name} at ${hz} Hz the commander flies on past West Crater as recorded`,()=>{
    const m=fly('easy',auto),s=m.s,d=s.descent
    const step=()=>auto?m.advance(1/hz,neutral()):m.step(1/hz)
    type Row={t:number,h:number,sink:number,forward:number,right:number,tilt:number}
    const flown:Row[]=[]
    const note=()=>{const v=cabinSpeed(s);flown.push({t:since(s),h:d.h/foot,sink:-s.orbit.u/foot,forward:v.forward/foot,right:v.right/foot,tilt:d.tilt})}
    // Auto play may take several steps of the flight in one frame.
    const rows={get:(t:number)=>{const r=flown.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);assert(Math.abs(r.t-t)<1.2,'no sample near '+t);return r}}
    while(s.phase==='approach'){step();if(since(s)>600)note()}
    if(s.hold)m.act()
    assert(!s.hold&&!d.manual&&!d.pilot)
    let last={forward:0,right:0,sink:0,tilt:0,roll:0},steepest=0,crossed=Infinity,program=0,over=0
    while(s.phase==='final'&&!s.failure){
      const v=cabinSpeed(s),before=since(s)
      last={forward:v.forward/foot,right:v.right/foot,sink:-s.orbit.u/foot,tilt:d.tilt,roll:d.roll}
      step()
      note()
      if(since(s)>635&&since(s)<655)steepest=Math.max(steepest,d.tilt)
      if(d.h<30.48&&crossed===Infinity)crossed=since(s)
      if(since(s)<P66-1)program=Math.max(program,lmReadings(s).program)
      // Past the bowl on its north side, over the thick of the blocks.
      const fromCrater=Math.hypot(d.x-westCrater.x,d.z-westCrater.z)
      if(fromCrater<1.5*westCrater.rim){over+=since(s)-before;assert(fromCrater>westCrater.rim,'over the bowl itself')}
    }
    assert.equal(s.failure,'');assert.equal(s.phase,'landed')
    assert.equal(program,64)
    assert(over>5,'seconds beside the crater '+over)
    // "Approximately zero pitch is actually about 6 degrees", held to about
    // 102:43:40, then "toward 16 degrees" (Surface Journal on fig. 5-6).
    for(const t of [618,622,626,630])near(rows.get(t).tilt,6,1.6,'pitch at '+t)
    near(steepest,16,1.2,'steepest pitch')
    for(const [t,h,sink,forward] of calls){
      const r=rows.get(t)
      near(r.h,h,36,'height at '+t)
      if(forward!=null)near(r.forward,forward,4,'forward at '+t)
      // Readings a few seconds apart disagree with each other by this much.
      if(sink!=null)near(r.sink,sink,2.6,'sink at '+t)
    }
    // The tape says "100 feet, three and a half down, 9 forward" as the
    // display passes 100 ft.
    near(rows.get(crossed).sink,3.5,.6,'sink at 100 ft')
    near(rows.get(crossed).forward,9,1,'forward at 100 ft')
    // "4 forward. Drifting to the right a little."
    assert(rows.get(740).right>.5&&rows.get(740).right<1.5)
    // Mission Report §5.4: 102:45:39.9, "negligible forward velocity,
    // approximately 2.1 ft/sec to the crew's left and 1.7 ft/sec vertically".
    near(s.stats.touchdown-GET.pdi,754.9,.6,'touchdown')
    near(last.sink,1.7,.12);near(-last.right,2.1,.25);near(last.forward,0,.4)
    near(s.stats.landingH/foot,2.1,.3)
    assert(Math.abs(last.tilt)<3&&last.roll<0&&last.roll>-4,'attitude at contact '+[last.tilt,last.roll])
    near(Math.hypot(d.x,d.z),0,.6,'metres from the mark')
    near(siteAhead(s),0,.6)
    assert.equal(d.yaw,restYaw)
    // §9.13.1: 770 lb left of 18,184 lb loaded. The gauge counts 335 lb less.
    near(s.stats.fuel/LB+335,770,30,'propellant left, lb')
    near(s.telemetry.mass/LB,16153.2,30,'gross mass, lb')
    assert(d.slope<6)
  })
}

test('redesignation moves the target half a degree along the scale or two degrees across',()=>{
  // "Cross-range position is changed in 2° increments, and inplane
  // position is changed in 0.5° increments" (TN D-6846, p. 6).
  const m=fly('medium'),s=m.s,d=s.descent
  for(let i=0;i<60*40;i++)m.step(1/60)
  const before=lmReadings(s)
  m.step(1/60,{...neutral(),z:1})
  const long=lmReadings(s)
  // The ground under the new point is a few metres higher, which is the
  // rest of the change on the scale.
  near(before.lpd-long.lpd,.5,.06,'one click long')
  near(long.crossAngle,before.crossAngle,.05)
  // Holding the stick repeats twice a second, and letting go rearms it.
  for(let i=0;i<29;i++)m.step(1/60,{...neutral(),z:1})
  near(before.lpd-lmReadings(s).lpd,.5,.2,'still one click')
  m.step(1/60,{...neutral(),z:1})
  m.step(1/60,{...neutral(),z:1})
  near(before.lpd-lmReadings(s).lpd,1,.3,'two clicks')
  const other=fly('medium'),q=other.s
  for(let i=0;i<60*40;i++)other.step(1/60)
  const centred=lmReadings(q)
  other.step(1/60,{...neutral(),x:1})
  near(lmReadings(q).crossAngle-centred.crossAngle,2,.1,'one click right')
  // The game keeps the mark within 150 m of the computer's own target,
  // which is as far as the commander's run can still make up.
  for(let i=0;i<300;i++)other.step(1/60,{...neutral(),x:1})
  assert(Math.abs(q.descent.aimZ)<=150&&Math.abs(q.descent.aimX)<=150)
  assert(d.aimX>0&&d.aimZ>0)
  // The spot the commander then flies to moves with the mark.
  while(s.phase==='approach')m.step(1/60)
  assert.deepEqual(sightTarget(s),{x:d.aimX,z:d.aimZ})
})

test('the recorded rates and the run that follows them',()=>{
  // Feet and ft/s as called, 1.7 ft/s at contact.
  for(const [h,sink] of [[400,9],[300,3.5],[250,2.5],[160,6.5],[100,3.5],[75,.5],[40,2.5],[20,.5]])
    near(-verticalSpeedFor(h*foot)/foot,sink,1e-9)
  for(const [go,v] of [[2384,58],[1334,47],[641,19],[205,9],[81,2],[30,4]])near(forwardSpeed(go*foot)/foot,v,1e-9)
  // About fifteen seconds from "20 feet" to contact, and more from higher.
  assert(timeToContact(20*foot)>12&&timeToContact(20*foot)<21)
  assert(timeToContact(100*foot)>timeToContact(60*foot)&&timeToContact(0)===0)
  // On the ground track far out: west in the site frame is 13.3° right of x.
  const far=commanderRun({x:-600,z:-140,h:120},{x:0,z:0})
  near(far.vz/far.vx,Math.tan(restYaw*Math.PI/180),.15)
  assert(far.vx>10)
  // At the end: stopped over the mark, sliding left at 2.1 ft/s.
  const end=commanderRun({x:0,z:0,h:0},{x:0,z:0})
  near(end.vx,0,.02);near(end.vz/foot,-2.1,.05)
})

for(const level of ['medium','hard'] as const){
  test(`a landing by hand in ${level==='medium'?'Medium':'Hard'} reaches the Apollo 11 site with fuel to spare`,()=>{
    const m=fly(level),s=m.s,d=s.descent
    while(s.phase==='approach')m.step(1/60)
    assert(s.hold)
    m.act()
    assert.equal(d.manual,level==='hard')
    const before=compass(d.x,d.z)
    for(let i=0;i<60*400&&s.phase==='final'&&!s.failure;i++)m.step(1/60,level==='hard'?directHands(s):rateOfDescentHands(s))
    assert.equal(s.failure,'');assert.equal(s.phase,'landed')
    assert(-before.west>900)
    near(Math.hypot(d.x,d.z),0,8,'metres from the mark')
    assert(s.stats.fuel>120,'usable propellant left '+s.stats.fuel)
    assert(-s.stats.landingV<1.2&&s.stats.landingH<1)
  })
}

test('letting go in Medium holds the speed, as attitude hold did, and doing nothing ends badly',()=>{
  const m=fly('medium'),s=m.s,d=s.descent
  while(s.phase==='approach')m.step(1/60)
  m.act()
  const start=cabinSpeed(s).forward
  // Hold the sink rate only. The cabin levels off and keeps its speed.
  for(let i=0;i<60*12;i++)m.step(1/60,{...neutral(),y:d.rod<-1.2?1:0})
  near(cabinSpeed(s).forward,start,.4)
  near(d.tilt,0,1.5)
  // Back slows it at the stick's rate and the new speed holds.
  for(let i=0;i<60*8;i++)m.step(1/60,{...neutral(),z:-1})
  for(let i=0;i<60*8;i++)m.step(1/60)
  near(cabinSpeed(s).forward,start-6,.5)
  // With no hand on the controls Eagle flies into the ground at speed.
  const idle=fly('medium'),q=idle.s
  while(q.phase==='approach')idle.step(1/60)
  idle.act()
  for(let i=0;i<60*120&&q.phase==='final'&&!q.failure;i++)idle.step(1/60)
  assert.match(q.failure,/sideways drift|vertical speed/)
})

test('a safe landing short of the site still has its whole moonwalk',()=>{
  const m=fly('medium'),s=m.s,d=s.descent,a=s.astronaut
  while(s.phase==='approach')m.step(1/60)
  m.act()
  // Level ground some 120 m east of the Apollo 11 spot, beyond Little West crater.
  const spot={x:-118,z:-22}
  for(let i=0;i<60*400&&s.phase==='final'&&!s.failure;i++)m.step(1/60,rateOfDescentHands(s,spot))
  assert.equal(s.failure,'');assert.equal(s.phase,'landed')
  near(Math.hypot(d.x-spot.x,d.z-spot.z),0,8)
  assert(siteAhead(s)>100)
  assert.equal(d.yaw,restYaw)
  m.setAutoPlay(true)
  const done=new Set<number>()
  let last=s.time
  const phase=()=>s.phase as string
  for(let i=0;i<60*3600*3&&phase()!=='rise'&&!s.failure;i++){
    m.advance(1/60,neutral())
    assert(s.time>=last-1e-9);last=s.time
    if(a.work)done.add(a.work)
  }
  assert.equal(s.failure,'')
  assert.equal(phase(),'rise')
  for(const id of [job.contingency,job.station,job.flag,job.bulk,job.inspection,job.fetch,job.reflector,job.coreA,job.coreB,job.tools,job.basalt,job.seal,job.board])
    assert(done.has(id),'activity '+id)
  assert(a.flag&&a.seismic&&a.laser&&a.core&&a.sampleMass>15)
})

test('a save from the last seconds of the old approach resumes at takeover',()=>{
  const m=fly('easy'),s=m.s
  while(since(s)<TAKEOVER-4)m.step(1/60)
  // As saved before the frame was turned: compass metres, the old table.
  const old=structuredClone(s),d=old.descent
  Reflect.deleteProperty(d,'siteFrame');Reflect.deleteProperty(d,'yaw')
  Reflect.deleteProperty(d,'speedX');Reflect.deleteProperty(d,'speedZ')
  const at=compass(d.x,d.z)
  d.x=at.west;d.z=at.north
  d.braking={pitch:[89.68,89.1,84.49,78.28,71.08,66.84,57.26,48.27,42.77,26.01,11.16],power:[.6036,.601,.594,.528,.372,.318]}
  old.time=GET.pdi+613;old.target=GET.pdi+617;old.level='medium';old.flag='nz'
  migrateLunar(old,Mission.start)
  assert.equal(old.phase,'final');assert(old.hold)
  near(old.time-GET.pdi,TAKEOVER,1e-6)
  assert.equal(old.level,'medium');assert.equal(old.flag,'nz')
  assert.equal(old.descent.siteFrame,1)
  const again=structuredClone(old)
  migrateLunar(old,Mission.start)
  assert.deepEqual(old,again)
  const resumed=new Mission('medium')
  resumed.s=old
  resumed.act()
  for(let i=0;i<60*400&&old.phase==='final'&&!old.failure;i++)resumed.step(1/60,rateOfDescentHands(old))
  assert.equal(old.failure,'');assert.equal(old.phase,'landed')
  assert(DPS.fuel>0)
})
