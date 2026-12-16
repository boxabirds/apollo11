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
import cm from '../models/console-layout.json'
import lm from '../models/lm-layout.json'

const knobs=['guard','toggle','selector']
const ids=['instrumentPanel','consoleLM','lmFront','cabinHull','cabinLM','flightBall',
  ...knobs,'meterNeedle','warningLight','lpd','lmPointer','lmTape','lmStick','lmGimbal','lmLever','lmThrottle','lmCuff','lmThrottleGlove','lmStickGlove','lmContact','dskyDigit']
const hit=(id:string,index:number,local:Hit['local']=[0,0,0]):Hit=>({
  id,index,local,kind:0,position:[0,0,0],variant:0,u:.5,v:.5
})

test('the separate lunar grips, pressure gloves and wrist disconnects all identify their controllers',()=>{
  const f=new Frame(new Map())
  for(const id of ['lmStick','lmGimbal','lmLever','lmThrottle','lmCuff','lmThrottleGlove','lmStickGlove']){
    assert.equal(controlTopic(hit(id,0),f),'lm-stick')
  }
})

test('cockpit topics agree between engraved legends, moving switch instances and paired instruments',()=>{
  const f=new Frame(new Map(ids.map(id=>[id,{} as Mesh])))
  const crew=[0,1].map(()=>({render(){}})) as unknown as CrewMember[]
  const s=Mission.start('approach','easy').s
  const m=M(7.6,-.042,21).multiply(X(.251)).multiply(Z(-1.17)).multiply(Y(Math.PI*.8))
  const at=(index:number,p?:Hit['local'])=>controlTopic(hit(f.names[index],index,p),f)
  for(const lunar of [false,true]){
    f.reset()
    if(lunar)lmView(f,s,m,crew,1.7,0,.1,1,false)
    else drawCabin(f,s,m)
    const panel=f.names.indexOf(lunar?'consoleLM':'instrumentPanel')
    const labels=(lunar?lm:cm).switches.flatMap(([x,y,step,row,type])=>{
      const names=String(row).split('|')
      const id=type==='knob'?'selector':type==='switch'?'toggle':String(type)
      return names.map((label,i)=>({label,id,x:Number(x)+(i+.5-names.length/2)*Number(step),y:Number(y)}))
    }).sort((a,b)=>a.id.localeCompare(b.id))
    const lamps=lunar?lm.alerts:cm.annunciators
    let knob=0,lamp=0,needle=0
    const expected:Record<string,string>={
      'FC 1':'fuel-cell','MAIN A':'dc-bus','AC 1':'inverter','BAT A':'battery','VHF B':'vhf',
      'S-BAND':'s-band','EDS':'launch-controls','THR CONT':'lm-stick',
      'BAT 3':'lm-power','X-POINTER':'lm-pointer','SXT':'sextant','AGS':'ags','RADAR':'lm-radar'
    }
    for(let j=0;j<f.count;j++){
      const id=f.names[j],k=at(j)
      assert(k&&k in controls,'Missing '+id)
      if(knobs.includes(id)){
        const label=labels[knob++]
        assert.equal(id,label.id)
        assert(!['lm-console','cm-console'].includes(k),label.label)
        if(expected[label.label])assert.equal(k,expected[label.label],label.label)
        const p:Hit['local']=[label.x/1000,(label.y+(lunar?24:30))/1000,lunar?lm.faceZ:0]
        assert.equal(at(panel,p),k,'label '+label.label)
      }
      if(id==='warningLight'&&!lunar&&lamp>=lamps.length*6){
        // After the annunciator rows come the two master alarm lamps, one on each side panel.
        assert(lamp-lamps.length*6<2,'unexpected extra lamp')
        lamp++
      }else if(id==='warningLight'){
        const [x,y,row]=lamps[Math.floor(lamp/6)],i=lamp%6
        const p:Hit['local']=[(Number(x)+(i-2.5)*(lunar?47:63))/1e3,(Number(y)+(lunar?3:21))/1e3,lunar?lm.faceZ:0]
        assert.equal(at(panel,p),k,'lamp '+String(row).split('|')[i])
        lamp++
      }
      if(id==='meterNeedle'){
        assert.equal(k,lunar?'thrust-control':['sps-controls','scs','rcs-controls','cabin-pressure',
          'cryogenics','cryogenics','dc-bus','dc-bus'][Math.floor(needle/2)])
        needle++
      }
    }
    assert.equal(knob,labels.length)
    assert.equal(lamp,lunar?24:26) // the command module adds two master alarm lamps
    assert.equal(needle,lunar?1:16)
    assert.equal(at(panel,lunar?[0,-.45,-.55]:[-.337,.092,0]),'dsky')
    if(lunar)assert.equal(at(panel,[0,.068,-.379]),'sextant')
    assert.equal(controlTopic(hit('toggle',f.count),f),undefined)
    assert.equal(controlTopic(hit('toggle',-1),f),undefined)
  }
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
