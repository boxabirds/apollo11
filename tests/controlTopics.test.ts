import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Frame,M,X,Y,Z,type Mesh} from '../src/gpu/geometry.ts'
import type {Hit} from '../src/gpu/picker.ts'
import type {CrewMember} from '../src/world/astronaut.ts'
import {Mission} from '../src/flight/mission.ts'
import {drawCabin} from '../src/world/cabin.ts'
import {lmReadings,lmView} from '../src/world/lmCabin.ts'
import {GET} from '../src/flight/transfer.ts'
import {controlTopic,controls} from '../src/learn/controls.ts'
import {library} from '../src/learn/library.ts'
import * as cm from '../models/console.mjs'
import lm from '../models/lm-layout.json'

const knobs=['guard','toggle','selector']
const ids=['instrumentPanel','consoleLM','lmFront','cabinHull','cabinLM','flightBall',
  ...knobs,'meterNeedle','warningLight','lpd','lmPointer','lmTape','lmStick','lmGimbal','lmLever','lmThrottle','lmCuff','lmThrottleGlove','lmStickGlove','lmContact','dskyDigit',
  'cmToggle','cmCentre','cmCover','cmStripedCover','cmKnob','cmNeedle','cmPointer','lens']
const hit=(id:string,index:number,local:Hit['local']=[0,0,0]):Hit=>({
  id,index,local,kind:0,position:[0,0,0],variant:0,u:.5,v:.5
})

test('the separate lunar grips, pressure gloves and wrist disconnects all identify their controllers',()=>{
  const f=new Frame(new Map())
  for(const id of ['lmStick','lmGimbal','lmLever','lmThrottle','lmCuff','lmThrottleGlove','lmStickGlove']){
    assert.equal(controlTopic(hit(id,0),f),'lm-stick')
  }
})

const placed=()=>M(7.6,-.042,21).multiply(X(.251)).multiply(Z(-1.17)).multiply(Y(Math.PI*.8))
test('Eagle’s topics agree between engraved legends, moving switch instances and paired instruments',()=>{
  const f=new Frame(new Map(ids.map(id=>[id,{} as Mesh])))
  const crew=[0,1].map(()=>({render(){}})) as unknown as CrewMember[]
  const s=Mission.start('approach','easy').s
  const at=(index:number,p?:Hit['local'])=>controlTopic(hit(f.names[index],index,p),f)
  f.reset()
  lmView(f,s,placed(),crew,1.7,0,.1,1,false)
  const panel=f.names.indexOf('consoleLM')
  const labels=lm.switches.flatMap(([x,y,step,row,type])=>{
    const names=String(row).split('|')
    const id=type==='knob'?'selector':type==='switch'?'toggle':String(type)
    return names.map((label,i)=>({label,id,x:Number(x)+(i+.5-names.length/2)*Number(step),y:Number(y)}))
  }).sort((a,b)=>a.id.localeCompare(b.id))
  let knob=0,lamp=0,needle=0
  const expected:Record<string,string>={'AC 1':'inverter','VHF B':'vhf','S-BAND':'s-band','THR CONT':'lm-stick',
    'BAT 3':'lm-power','X-POINTER':'lm-pointer',AGS:'ags',RADAR:'lm-radar'}
  for(let j=0;j<f.count;j++){
    const id=f.names[j],k=at(j)
    assert(k&&k in controls,'Missing '+id)
    if(knobs.includes(id)){
      const label=labels[knob++]
      assert.equal(id,label.id)
      assert.notEqual(k,'lm-console',label.label)
      if(expected[label.label])assert.equal(k,expected[label.label],label.label)
      assert.equal(at(panel,[label.x/1000,(label.y+24)/1000,lm.faceZ]),k,'label '+label.label)
    }
    if(id==='warningLight'){
      const [x,y,row]=lm.alerts[Math.floor(lamp/6)],i=lamp++%6
      assert.equal(at(panel,[(Number(x)+(i-2.5)*47)/1e3,(Number(y)+3)/1e3,lm.faceZ]),k,'lamp '+String(row).split('|')[i])
    }
    if(id==='meterNeedle'){assert.equal(k,'thrust-control');needle++}
  }
  assert.deepEqual([knob,lamp,needle],[labels.length,24,1])
  assert.equal(at(panel,[0,-.45,-.55]),'dsky')
  assert.equal(at(panel,[0,.068,-.379]),'sextant')
  assert.equal(controlTopic(hit('toggle',f.count),f),undefined)
  assert.equal(controlTopic(hit('toggle',-1),f),undefined)
})
// Switches with no name on the handbook drawing, and the clocks that no article covers.
const general='cm-console'
test('Columbia’s levers, legends, lamps and dials all lead to the same article from either side',()=>{
  const f=new Frame(new Map(ids.map(id=>[id,{} as Mesh])))
  const {s}=Mission.start('tli','easy')
  s.power.stacks[1]=false
  f.reset()
  drawCabin(f,s,placed())
  const at=(index:number,p?:Hit['local'])=>controlTopic(hit(f.names[index],index,p),f)
  const panel=f.names.indexOf('instrumentPanel')
  const mm=(x:number,y:number):Hit['local']=>[x/1000,y/1000,0]
  const fittings=['cmToggle','cmCentre','cmCover','cmStripedCover']
  const drawn:string[]=[]
  for(let j=panel;j<f.count;j++){
    const id=f.names[j],k=at(j)
    if(fittings.includes(id))drawn.push(k!)
    if([...fittings,'cmKnob','cmNeedle','cmPointer','lens','dskyDigit','flightBall'].includes(id))assert(k&&k in library,'Missing '+id)
  }
  const named=cm.switches.filter(v=>v.state!=='L')
  assert.deepEqual(drawn.sort(),named.map(v=>v.topic).sort())
  for(const v of cm.switches){
    assert(v.topic in library,v.above+' '+v.topic)
    assert.equal(at(panel,mm(v.x,v.y)),v.topic,'lever '+v.above+'/'+v.below)
    if(v.above)assert.equal(at(panel,mm(v.x,v.top)),v.topic,'legend '+v.above)
  }
  for(const v of [...cm.lamps,...cm.dials,...cm.knobs,...cm.tapes,...cm.poles,...cm.wheels]){
    assert(v.topic in library,v.topic)
    assert.equal(at(panel,mm(v.x,v.y)),v.topic)
  }
  assert.equal(at(panel,mm(cm.dsky.x,cm.dsky.y)),'dsky')
  for(const ball of cm.fdai)assert.equal(at(panel,mm(ball.x,ball.y)),'fdai')
  assert(cm.switches.filter(v=>v.topic===general).every(v=>!v.above||/HOURS|MIN|SEC|MSN TIMER/.test(v.above)))
  assert.equal(controlTopic(hit('cmToggle',f.count),f),undefined)
})

test('Eagle lamps reproduce the five executive alarms and two short radar losses in table 5-I',()=>{
  const {s}=Mission.start('approach','easy')
  const check=(t:number)=>{
    s.time=GET.pdi+t
    s.phase=t<507?'brake':t<617?'approach':'final'
    return lmReadings(s).warning
  }
  for(const t of [317,357,553,578,593]){
    assert(!check(t-.01).has('PROG'))
    assert(check(t).has('MASTER'))
    assert(check(t+4.99).has('PROG'))
    assert(!check(t+5).has('MASTER'))
  }
  for(const key of ['ALT','VEL']){
    for(const t of [285.99,666,675.99,714,717.99])assert(check(t).has(key))
    for(const t of [286,665.99,676,713.99,718])assert(!check(t).has(key))
  }
})

test('every cockpit topic has offline imagery, a source, two reading levels and an explicit model boundary',()=>{
  for(const [key,page] of Object.entries(controls)){
    assert(page.plain.length>=2&&page.technical.length>=2&&page.model,key)
    assert(page.sources.length>0&&page.photo?.credit,key)
    const b=readFileSync('public/assets/learn/'+page.photo.file)
    assert(b.length<1e6,key)
    if(page.photo.file.endsWith('.png')){
      assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a',key)
      assert.equal(b.subarray(-12).toString('hex'),'0000000049454e44ae426082',key)
    }else{
      assert.equal(b.readUInt16BE(0),0xffd8,key)
      assert.equal(b.readUInt16BE(b.length-2),0xffd9,key)
    }
  }
})
