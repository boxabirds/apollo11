import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as desk from '../models/console.mjs'
import {Mission} from '../src/flight/mission.ts'
import {engineLevels,launchLamps,ballAngles,panelReadings} from '../src/world/cabin.ts'
import {RELEASE,OECO1,CECO1,CECO2,SEP1,RING,SEP2,SECO} from '../src/flight/launchPropulsion.ts'
import {coastOrientation,coastRoll,portAxes,rollTimes} from '../src/world/coastAttitude.ts'
import {M,X,Y,Z} from '../src/gpu/geometry.ts'
import {DEG,TAU,angle} from '../src/flight/math.ts'
import type {State} from '../src/flight/state.ts'

const inside=(x:number,y:number,ring:[number,number][])=>{
  let odd=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if(b>y!==d>y&&x<(c-a)*(y-b)/(d-b)+a)odd=!odd
  }
  return odd
}
test('every control of panels 1 to 3 sits on its own panel, and neighbours do not overlap',()=>{
  // The console was "almost 7 ft wide x 3 ft high" (CSM News Reference, p. 83).
  const xs=desk.outlines.flat().map(p=>p[0]),ys=desk.outlines.flat().map(p=>p[1])
  assert(Math.abs(Math.max(...xs)-Math.min(...xs)-2120)<5)
  assert(Math.max(...ys)-Math.min(...ys)>850&&Math.max(...ys)-Math.min(...ys)<915)
  for(const v of desk.switches)assert(inside(v.x,v.y,desk.outlines[v.panel-1]),v.above+' '+v.below)
  const all=[...desk.dials.map(v=>({...v,w:2*v.r,h:2*v.r})),...desk.knobs.map(v=>({...v,w:2*v.r,h:2*v.r})),...desk.tapes,...desk.lamps,
    ...desk.switches.map(v=>({...v,w:20,h:20})),{...desk.dsky,w:176,h:205}]
  for(const a of all)assert(desk.outlines.some(ring=>inside(a.x,a.y,ring)))
  for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){
    const a=all[i],b=all[j],gap=Math.max(Math.abs(a.x-b.x)-(a.w+b.w)/2,Math.abs(a.y-b.y)-(a.h+b.h)/2)
    assert(gap>-2,JSON.stringify([a,b]))
  }
})
test('the panel carries the handbook’s labels in the handbook’s places',()=>{
  const find=(above:string,below:string)=>desk.switches.find(v=>v.above===above&&v.below===below)!
  assert.equal(find('EDS\nAUTO','OFF').panel,2)
  assert.equal(find('SPS THRUST\nDIRECT ON','NORMAL').panel,1)
  assert.equal(find('FC REACS\nVALVES\nNORM','LATCH').panel,3)
  // The S-band squelch switch came with CSM 108 (note 2 on the drawing). Columbia was CSM 107.
  assert(!desk.switches.some(v=>/SQUELCH/.test(v.above)))
  // Engines as seen from the couch: 4 and 1 above, 5 in the middle, 3 and 2 below.
  const [one,two,three,four,five]=[1,2,3,4,5].map(i=>desk.lamps.find(v=>v.id==='engine'+i)!)
  assert(four.x<five.x&&five.x<one.x&&three.x<five.x&&five.x<two.x)
  assert(four.y>five.y&&five.y>three.y&&one.y>five.y&&five.y>two.y)
})
const at=(time:number,phase:State['phase'])=>({...new Mission('easy').s,time,phase})
const engines=(time:number,phase:State['phase'])=>[...launchLamps(at(time,phase))].filter(v=>v.startsWith('engine')).map(v=>+v.slice(-1)).sort()
test('the five engine lamps follow the thrust of each engine',()=>{
  assert.deepEqual(engines(-7000,'ready'),[])
  assert.deepEqual(engines(-251,'ready'),[])
  assert.deepEqual(engines(-249,'ready'),[1,2,3,4,5])
  // The centre engine leads the start, and opposite pairs follow.
  const order:number[]=[]
  for(let t=-5;t<0;t+=.01)for(const i of [1,2,3,4,5])if(!order.includes(i)&&!engines(t,'count').includes(i))order.push(i)
  assert.deepEqual(order,[5,3,1,4,2])
  assert.deepEqual(engines(RELEASE+.1,'sic'),[])
  assert.deepEqual(engines(100,'sic'),[])
  assert.deepEqual(engines(CECO1+1,'sic'),[5])
  assert.deepEqual(engines(OECO1+.6,'sic'),[1,2,3,4,5])
  assert.deepEqual(engines(SEP1+1,'sii'),[1,2,3,4,5])
  for(const t of [175,300,450])assert.deepEqual(engines(t,'sii'),[],String(t))
  // The late mixture change lowers thrust but is a normal setting.
  for(const t of [CECO2+1,500,540])assert.deepEqual(engines(t,'sii'),[5],String(t))
  assert.deepEqual(engines(SEP2+1,'sivb'),[1])
  assert.deepEqual(engines(600,'sivb'),[])
  assert.deepEqual(engines(SECO+60,'park'),[])
  assert.deepEqual(engines(9850,'tli'),[1])
  assert.deepEqual(engines(10000,'tli'),[])
  for(const t of [1,100,300,600])for(const level of engineLevels(t))assert(level>=0&&level<1.4)
})
test('LIFT OFF and S-II SEP light for their own intervals, and no fault lamp lights',()=>{
  const lit=(t:number,p:State['phase'],id:string)=>launchLamps(at(t,p)).has(id)
  assert(!lit(0,'count','LIFT OFF')&&lit(1,'sic','LIFT OFF')&&!lit(OECO1,'sic','LIFT OFF'))
  assert(!lit(SEP1-.1,'sic','S-II SEP')&&lit(SEP1,'sii','S-II SEP')&&!lit(RING,'sii','S-II SEP'))
  for(let t=-300;t<700;t+=7)for(const id of ['LV RATE','LV GUID','NO AUTO ABORT','ABORT'])assert(!lit(t,t<0?'count':'sii',id))
})
test('the commander’s MASTER ALARM stays dark in the climb, while panel 3 shows it',()=>{
  const {s}=Mission.start('sic','easy')
  s.power.stacks[0]=false
  const climb=panelReadings(s).lamps
  assert(climb.has('FC 1')&&climb.has('alarm3')&&!climb.has('alarm'))
  const coast=Mission.start('park','easy').s
  coast.power.stacks[0]=false
  assert(panelReadings(coast).lamps.has('alarm'))
})
test('ball angles recover pitch, yaw and roll from an attitude matrix',()=>{
  for(const [p,y,r] of [[90,0,261],[10,20,-30],[-140,-60,170],[0,0,0]]){
    const platform=M().makeRotationX(.4).multiply(Z(1.1))
    const body=platform.clone().multiply(Y(p*DEG)).multiply(Z(y*DEG)).multiply(X(r*DEG))
    const q=ballAngles(body,platform)
    for(const [got,want] of [[q.pitch,p],[q.yaw,y],[q.roll,r]])assert(Math.abs(angle(got-want*DEG))<1e-9)
  }
})
test('in both crossings the balls turn with the spacecraft, one roll in about twenty minutes',()=>{
  for(const [phase,quiet] of [['outward',60000],['inward',600000]] as const){
    const s=Mission.start(phase,'easy').s
    s.time=quiet;s.age=quiet-(phase==='outward'?16000:490000)
    const r=rollTimes(phase==='outward',s.time-s.age)
    assert(s.time>r.first&&s.time<r.last)
    const a=panelReadings(s).ball,before=coastRoll(s,s.time)
    s.time+=300;s.age+=300
    const b=panelReadings(s).ball,turned=coastRoll(s,s.time)-before
    assert(Math.abs(turned)>TAU/5)
    assert(Math.abs(Math.abs(angle(b.roll-a.roll))-Math.abs(angle(turned)))<.002,phase)
    // The long axis stands on the ecliptic plane: pitch 90°, yaw 0° (Flight Journal, 032:25:48).
    for(const q of [a,b])assert(Math.abs(q.pitch/DEG-90)<.01&&Math.abs(q.yaw)<.0002,phase)
    const nose=coastOrientation(s,s.time).elements.slice(8,11),pole=portAxes(s).elements.slice(8,11)
    assert(nose.reduce((n,v,i)=>n+v*pole[i],0)>.99999)
  }
})
